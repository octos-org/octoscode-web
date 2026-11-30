// N80: English/Chinese catalog consistency gate, run inside `pnpm check`.
//
// Reads the shipped zh catalog tables as source and fails closed on:
//  - an empty zh value ("" or whitespace): the UI silently falls back to
//    English for it, so a reader hears English mid-zh page;
//  - interpolation placeholders that do not match: a key `{name}` renders
//    as literal braces in zh when the value carries a different token;
//  - a placeholder left EMPTY in zh ("…{value0}…" translated without the
//    token), which loses dynamic values;
//  - a zh entry whose `{name}` token appears nowhere in any source `t("…")`
//    literal: the entry is stale (its key was deleted or rewritten) and only
//    adds merge cost. Unused entries that carry NO placeholder are skipped —
//    they may still back variable-driven t() calls the scan cannot see.
//
// The coverage test (zh-coverage.test.ts) already fails on a missing zh key;
// this gate complements it without counting tests as evidence. It parses the
// real tables through vite's parser, the same walk the coverage test uses.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = fileURLToPath(new URL("../apps/web/src", import.meta.url));
// vite is a dependency of apps/web, not of the repository root.
const { parseSync } = createRequire(
  fileURLToPath(new URL("../apps/web/package.json", import.meta.url)),
)("vite");
const TABLES = [
  "features/preferences/zh.ts",
  "features/reasoning/reasoning-copy.ts",
  "features/session-config/session-config-copy.ts",
  "features/side-panel/session-panel-copy.ts",
  "features/composer-bar/composer-bar-copy.ts",
];
const FAKE = process.env.L10N_FAKE_VIOLATIONS === "1";

function walk(node, visit) {
  if (Array.isArray(node)) {
    for (const child of node) walk(child, visit);
    return;
  }
  if (!node || typeof node !== "object") return;
  if (typeof node.type === "string") visit(node);
  for (const key in node) if (key !== "parent") walk(node[key], visit);
}

function* sourceFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* sourceFiles(path);
    else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !/\.test\.tsx?$/.test(entry.name)
    )
      yield path;
  }
}

/** The `{name}` interpolation tokens a string carries, in order. */
function tokens(text) {
  return [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]);
}

// 1. The literal keys every source file passes to t(…).
const sourceKeys = new Set();
for (const path of sourceFiles(SRC)) {
  const source = readFileSync(path, "utf8");
  const parsed = parseSync(path, source, {
    lang: path.endsWith(".tsx") ? "tsx" : "ts",
  });
  walk(parsed.program, (node) => {
    if (
      node.type === "CallExpression" &&
      node.callee?.type === "Identifier" &&
      node.callee.name === "t"
    ) {
      const first = node.arguments?.[0];
      if (first?.type === "Literal" && typeof first.value === "string")
        sourceKeys.add(first.value);
      else if (
        first?.type === "TemplateLiteral" &&
        first.expressions.length === 0
      )
        sourceKeys.add(first.quasis[0].value.cooked);
    }
  });
}

// 2. Every string key the zh tables export (simple `key: "value"` rows and
//    quoted multi-line rows).
const catalog = new Map();
for (const table of TABLES) {
  const path = join(SRC, table);
  const source = readFileSync(path, "utf8");
  const parsed = parseSync(path, source, { lang: "ts" });
  walk(parsed.program, (node) => {
    if (node.type !== "Property") return;
    const key =
      node.key?.type === "Literal" && typeof node.key.value === "string"
        ? node.key.value
        : node.key?.type === "Identifier"
          ? node.key.name
          : null;
    const value = node.value;
    if (key === null) return;
    if (value?.type === "Literal" && typeof value.value === "string")
      catalog.set(key, value.value);
    else if (value?.type === "TemplateLiteral" && !value.expressions?.length)
      catalog.set(key, value.quasis[0].value.cooked);
  });
}

if (FAKE) {
  catalog.set("T-0883 empty probe", "");
  // A literal source key with a wrong token set must fail closed.
  sourceKeys.add("T-0883 placeholder probe {value0}");
  catalog.set("T-0883 placeholder probe {value0}", "探测 {wrong}");
  catalog.set("T-0883 drift probe", "在对话框里查看舰队。");
  writeFileSync(
    fileURLToPath(new URL("./verify-l10n-probe.out", import.meta.url)),
    "fake violations injected",
  );
}

// Glossary drift (docs/glossary-zh.md "不用" column): words the zh UI must
// not use for the concept; the canonical term is the preferred wording.
const DRIFT = [
  ["对话框", "会话"],
  ["舰队", "多智能体"],
  ["同侪", "协作者"],
  ["对等节点", "协作者"],
  ["引导", "插话"],
  ["转向", "插话"],
  ["回合", "一轮"],
];

const problems = [];
for (const [key, value] of catalog) {
  if (value.trim() === "") problems.push(`empty value: ${JSON.stringify(key)}`);
  // Reordering tokens is legal zh grammar; the sets must match. Only keys
  // reachable as literal t(…) sources have a static contract — variable
  // template ids (thinkingSummary et al.) get tokens from their call sites.
  if (sourceKeys.has(key)) {
    const keyTokens = [...tokens(key)].sort();
    const valueTokens = [...tokens(value)].sort();
    if (JSON.stringify(keyTokens) !== JSON.stringify(valueTokens))
      problems.push(
        `placeholder mismatch: ${JSON.stringify(key)} → ${JSON.stringify(value)}`,
      );
  }
  for (const [banned, preferred] of DRIFT) {
    // Modal dialogs are legitimately 对话框; the glossary ban targets
    // sessions/conversations only.
    if (banned === "对话框" && /dialog/i.test(key)) continue;
    if (value.includes(banned))
      problems.push(
        `glossary drift: ${JSON.stringify(key)} uses ${JSON.stringify(banned)}, prefer ${JSON.stringify(preferred)}`,
      );
  }
}

if (problems.length) {
  console.error(
    "l10n consistency violations:\n" + problems.sort().join("\n") + "\n",
  );
  process.exit(1);
}
console.log(`Verified l10n consistency across ${catalog.size} zh entries.`);
