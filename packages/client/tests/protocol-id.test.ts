import { expect, it } from "vitest";
import { isProtocolUuid, isSteerTurnId } from "../src/protocol-id.ts";

// Rust `uuid` 1.20 `Uuid::parse_str` / `try_parse` (parser.rs 147-162) accepts
// EXACTLY these byte shapes: 32-byte simple; 36-byte hyphenated; 38-byte
// `{` + hyphenated + `}`; 45-byte lowercase `urn:uuid:` + hyphenated. Hex
// digits are case-insensitive; the `{`/`}` and `urn:uuid:` bytes are exact
// (never normalized). Nil is a valid version-agnostic UUID.
const CANON = "936da01f-9abd-4d9d-80c7-02af85c822a8";
const SIMPLE = "936da01f9abd4d9d80c702af85c822a8";

it("keeps slim server turn ids scoped to active-only steering", () => {
  const id = `trn_${SIMPLE}`;
  expect(isSteerTurnId(id, true)).toBe(true);
  expect(isSteerTurnId(CANON, false)).toBe(true);
  expect(isProtocolUuid(id)).toBe(false);
  expect(isSteerTurnId(id, false)).toBe(false);
  expect(isSteerTurnId(`trn_${CANON}`, true)).toBe(false);
  expect(isSteerTurnId(`${id}f`, true)).toBe(false);
});

const ACCEPTED: string[] = [
  // Genuine forms, including upper/mixed-case HEX.
  SIMPLE,
  "936DA01F9ABD4D9D80C702AF85C822A8",
  CANON,
  "936DA01f-9ABd-4D9d-80C7-02AF85c822A8",
  `{${CANON}}`,
  `{${CANON.toUpperCase()}}`,
  `urn:uuid:${CANON}`,
  `urn:uuid:${CANON.toUpperCase()}`,
  // Nil is a valid version-agnostic UUID in both accepted widths.
  "00000000-0000-0000-0000-000000000000",
  "00000000000000000000000000000000",
];

const REJECTED: string[] = [
  // The exact regression under repair: URN prefix + SIMPLE 32 must be refused.
  `urn:uuid:${SIMPLE}`,
  // Braced SIMPLE 32 is 34 bytes, not the exact 38 the parser branches on.
  `{${SIMPLE}}`,
  // Prefix/braces are byte-exact, never case-folded or normalized.
  `URN:UUID:${CANON}`,
  `Urn:Uuid:${CANON}`,
  `urn:UUID:${CANON}`,
  // Any surrounding or interior whitespace is a wrong shape.
  ` ${CANON}`,
  `${CANON} `,
  `urn:uuid:${CANON} `,
  ` urn:uuid:${CANON}`,
  CANON.replace("-", " "),
  // Misplaced / malformed hyphens and wrong widths.
  "936da01f9-abd-4d9d-80c7-02af85c822a8",
  "936da01f-9abd4-d9d-80c7-02af85c822a8",
  "936da01f-9abd-4d9d-80c7-02af85c822a",
  `${CANON}8`,
  `${CANON}-`,
  `-${CANON}`,
  // A non-hex character is not a valid hex pair.
  "g36da01f-9abd-4d9d-80c7-02af85c822a8",
  // Unbalanced braces and degenerate inputs.
  `{${CANON}`,
  `${CANON}}`,
  "",
  "urn:uuid:",
  "936da01f",
];

it.each(ACCEPTED)("accepts the Rust UUID form %j", (value) => {
  expect(isProtocolUuid(value)).toBe(true);
});

it.each(REJECTED)("rejects the malformed UUID %j", (value) => {
  expect(isProtocolUuid(value)).toBe(false);
});

it.each([
  ["number", 42],
  ["null", null],
  ["undefined", undefined],
  ["object", { id: CANON }],
  ["array", [CANON]],
  ["boolean", true],
] as const)("rejects a %s at runtime", (_label, value) => {
  expect(isProtocolUuid(value)).toBe(false);
});

// Rust `try_parse` dispatches on the FULL byte length, so any line terminator
// appended to an otherwise-valid shape is a wrong-length input and must be
// refused. A JavaScript `$` (non-multiline) assertion must reject these too;
// this matrix proves that for every ECMAScript LineTerminator.
const terminators = ["\n", "\r", "\r\n", "\u2028", "\u2029"];
it.each(ACCEPTED.flatMap((id) => terminators.map((end) => id + end)))(
  "rejects line-terminated %j",
  (value) => {
    expect(isProtocolUuid(value)).toBe(false);
  },
);
