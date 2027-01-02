import { readdir, readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const dist = resolve(root, "apps/web/dist");
const nginx = await readFile(resolve(root, "deploy/nginx.conf"), "utf8");
// Comments are operational notes, not active configuration. Contract checks
// must never pass because a required directive only appears in a comment.
const effectiveNginx = nginx.replaceAll(/#[^\n]*/g, "");
const html = await readFile(resolve(dist, "index.html"), "utf8");
const manifest = JSON.parse(
  await readFile(resolve(dist, "octospace-build.json"), "utf8"),
);
const runtime = JSON.parse(
  await readFile(resolve(root, "packages/client/core-runtime.json"), "utf8"),
);

for (const required of [
  "Content-Security-Policy",
  "default-src 'none'",
  "connect-src 'self'",
  "media-src blob:;",
  'Referrer-Policy "no-referrer"',
  'X-Content-Type-Options "nosniff"',
  "Permissions-Policy",
  "log_format octospace_privacy",
  '"$request_method $uri"',
  'Cache-Control "public, max-age=31536000, immutable"',
  'Cache-Control "no-cache"',
  "THIRD_PARTY_NOTICES\\.md",
  "THIRD_PARTY_LICENSES\\.md",
  "DEPLOYMENT\\.md",
  "proxy_set_header Upgrade $http_upgrade",
  "try_files $uri $uri/ /index.html",
  "octopus-mark\\.svg",
  "octos-icon-(?:192|512)\\.png",
  "site\\.webmanifest",
  "server_tokens off",
  "client_max_body_size 1m",
  "gzip on",
  "types {",
]) {
  assert(
    effectiveNginx.includes(required),
    `nginx deployment contract is missing ${required}`,
  );
}

assert(
  !effectiveNginx.includes("include mime.types"),
  "nginx reference configuration must not depend on a relative mime.types file",
);

assert(
  !effectiveNginx.includes("'unsafe-inline'"),
  "nginx CSP must not permit inline styles or scripts",
);
const uploadLocation = effectiveNginx.match(
  /location\s*=\s*\/api\/upload\s*\{([^}]+)\}/,
)?.[1];
assert(uploadLocation, "authenticated uploads need an exact proxy location");
for (const required of [
  "client_max_body_size 51m;",
  "proxy_pass http://octos_appui;",
  "proxy_request_buffering off;",
  "proxy_buffering off;",
]) {
  assert(
    uploadLocation.includes(required),
    `upload proxy is missing ${required}`,
  );
}
for (const [route, limit] of [
  ["/api/audio/transcriptions", "26m"],
  ["/api/audio/voices/register", "16m"],
]) {
  const escaped = route.replaceAll("/", "\\/");
  const block = effectiveNginx.match(
    new RegExp(`location\\s*=\\s*${escaped}\\s*\\{([^}]+)\\}`),
  )?.[1];
  assert(block, `audio upload route ${route} needs an exact proxy location`);
  for (const required of [
    `client_max_body_size ${limit};`,
    "proxy_pass http://octos_appui;",
    "proxy_request_buffering off;",
    "proxy_buffering off;",
  ]) {
    assert(
      block.includes(required),
      `audio proxy ${route} is missing ${required}`,
    );
  }
}
const viewerListener = "listen 127.0.0.1:8081;";
const [application, viewer] = effectiveNginx.split(viewerListener);
assert(viewer, "public shares require a dedicated viewer listener");
assert(
  viewer.includes("client_max_body_size 1k;") &&
    viewer.includes('proxy_set_header Cookie "";') &&
    viewer.includes('proxy_set_header Authorization "";') &&
    viewer.includes("location / { return 404; }"),
  "the viewer must bound anonymous reads, strip credentials and deny other routes",
);
assert(
  effectiveNginx.includes(
    "limit_req_zone $binary_remote_addr zone=share_reads:1m rate=120r/m;",
  ) &&
    viewer.includes("set_real_ip_from 127.0.0.1;") &&
    viewer.includes("real_ip_header X-Real-IP;") &&
    viewer.includes("limit_req zone=share_reads burst=119 nodelay;") &&
    viewer.includes("limit_req_status 429;"),
  "the viewer must limit reads by a client address from its local edge",
);
const bodyLimits = [
  ...application.matchAll(/client_max_body_size\s+([^;]+);/g),
].map((match) => match[1].trim());
assert(
  JSON.stringify(bodyLimits) === JSON.stringify(["1m", "51m", "26m", "16m"]),
  "only the exact upload routes may override the general 1 MiB body limit",
);
assert(
  effectiveNginx.includes("img-src 'self' data: blob:"),
  "nginx CSP must block automatic cross-origin transcript images",
);

const logFormat = effectiveNginx.match(
  /log_format octospace_privacy ([\s\S]*?);/,
)?.[0];
assert(logFormat, "nginx privacy log format is missing");
for (const forbidden of [
  "$request_uri",
  "$args",
  "$query_string",
  "$request ",
]) {
  assert(
    !logFormat.includes(forbidden),
    `nginx privacy log exposes ${forbidden}`,
  );
}

// nginx stops inheriting server-level add_header directives inside any
// location that declares its own add_header (e.g. Cache-Control). A location
// that sets any header must therefore repeat the full security header set,
// or documents/assets silently ship without them while the server block
// still looks correct. Static text checks alone cannot catch that, so the
// contract below is structural: every header-declaring location block must
// carry every security header itself.
const securityHeaderNames = [
  "Content-Security-Policy",
  "Referrer-Policy",
  "X-Content-Type-Options",
  "X-Frame-Options",
  "Cross-Origin-Opener-Policy",
  "Cross-Origin-Resource-Policy",
  "Permissions-Policy",
];
for (const header of securityHeaderNames) {
  assert(
    effectiveNginx.includes(`add_header ${header} `),
    `nginx deployment contract is missing ${header}`,
  );
}
const locationBlocks = effectiveNginx.match(/location\s[^{]+\{[^{}]*\}/g) ?? [];
assert(
  locationBlocks.length > 0,
  "nginx reference configuration declares no location blocks",
);
for (const block of locationBlocks) {
  if (!block.includes("add_header")) continue;
  const label = block.match(/location\s+([^{]+?)\s*\{/)?.[1] ?? "unnamed";
  for (const header of securityHeaderNames) {
    assert(
      block.includes(`add_header ${header} `),
      `nginx location ${label} declares its own add_header but does not repeat ${header}; ` +
        "nginx stops inheriting server-level headers inside such locations",
    );
  }
}

// WebAssembly may compile only in the OCR and DeckCraft worker directories. Every
// other policy (documents, assets, the pdf.js worker) keeps script-src 'self'.
const policies = [
  ...effectiveNginx.matchAll(/add_header Content-Security-Policy "([^"]+)"/g),
].map((match) => match[1]);
const workerLocation = locationBlocks.find((block) =>
  block.startsWith(
    "location ~ ^/assets/(ocr|deck|grid|word|aec3)-[0-9a-f]+/ {",
  ),
);
assert(
  workerLocation,
  "nginx needs the OCR, DeckCraft, GridCraft, WordCraft, and AEC3 worker location",
);
const pagePolicy = policies[0];
assert(
  workerLocation.includes(
    `"${pagePolicy.replace("script-src 'self';", "script-src 'self' 'wasm-unsafe-eval';")}"`,
  ),
  "the worker location's policy must be the page policy plus 'wasm-unsafe-eval'",
);
assert(
  policies.filter((policy) => policy.includes("wasm-unsafe-eval")).length ===
    1 && !policies.some((policy) => policy.includes("'unsafe-eval'")),
  "only the worker location may allow WebAssembly, and no policy may allow eval",
);
assert(
  /gzip_types[^;]*application\/wasm;/.test(effectiveNginx),
  "nginx must compress the workers' WebAssembly",
);
const staticDirectories = (await readdir(resolve(dist, "assets"))).filter(
  (name) => /^(?:ocr|deck|grid|word|aec3|pdfjs|cmaps)-[0-9a-f]{8}$/.test(name),
);
for (const [group, files] of Object.entries({
  aec3: ["aec3-worklet.js", "sonora_wasm.wasm.gz", "NOTICE.txt"],
  pdfjs: ["jbig2_nowasm_fallback.js", "openjpeg_nowasm_fallback.js"],
  cmaps: ["UniGB-UCS2-H.bcmap", "Adobe-GB1-UCS2.bcmap", "LICENSE"],
  deck: [
    "worker.js",
    "deck.js",
    "deck_bg.wasm",
    "Inter-400.ttf",
    "NotoSansSC-Regular.ttf",
    "NOTICE.txt",
  ],
  grid: ["worker.js", "grid.js", "grid_bg.wasm", "NOTICE.txt"],
  word: ["worker.js", "word.js", "word_bg.wasm", "NOTICE.txt"],
  ocr: [
    "worker.min.js",
    "probe.js",
    "tesseract-core-simd-lstm.js",
    "tesseract-core-simd-lstm.wasm",
    "eng.traineddata.gz",
    "chi_sim.traineddata.gz",
  ],
})) {
  const directory = staticDirectories.find((name) =>
    name.startsWith(`${group}-`),
  );
  assert(directory, `built assets are missing the ${group} directory`);
  for (const file of files)
    assert(
      (await stat(resolve(dist, "assets", directory, file))).size > 0,
      `built ${group} asset ${file} is missing`,
    );
}

assert(manifest.schema_version === 2, "build manifest schema is invalid");
assert(
  manifest.supported_octos_contract?.protocol === "octos-ui/v1alpha1",
  "build manifest protocol is invalid",
);
assert(
  ["octos-ui/v1alpha1", "octos-ui/v2"].every((protocol) =>
    manifest.supported_octos_protocols?.some(
      (entry) => entry.protocol === protocol,
    ),
  ),
  "build must advertise both Octos 2.x and 3.0 protocols",
);
for (const key of ["repository", "tag", "version", "revision"]) {
  assert(
    manifest.verified_core_runtime?.[key] === runtime[key],
    `build manifest runtime ${key} is invalid`,
  );
}
for (const key of [
  "required_web_methods",
  "required_web_features",
  "required_solo_onboarding_methods",
  "forward_compatible_methods",
]) {
  assert(
    JSON.stringify(manifest.verified_core_runtime?.[key]) ===
      JSON.stringify(runtime[key]),
    `build manifest runtime ${key} is invalid`,
  );
}

const linkedResources = [
  ...html.matchAll(/<(?:script|link)[^>]+(?:src|href)="([^"]+)"/g),
].map((match) => match[1]);
const expectedBase =
  process.env.OCTOSPACE_BASE_PATH?.trim() ||
  process.env.OCTOSCODE_WEB_BASE_PATH?.trim() ||
  "/";
assert(
  expectedBase.startsWith("/") && expectedBase.endsWith("/"),
  "OCTOSPACE_BASE_PATH must be an absolute slash-terminated path",
);
const brandedResources = [
  "favicon.svg",
  "favicon-32.png",
  "favicon-16.png",
  "apple-touch-icon.png",
  "octopus-mark.svg",
  "site.webmanifest",
];
for (const resource of brandedResources) {
  const brandedPath = `${expectedBase}${resource}`;
  assert(
    linkedResources.includes(brandedPath),
    `built index is missing ${brandedPath}`,
  );
  assert(
    (await stat(resolve(dist, resource))).size > 0,
    `built branding resource ${resource} is empty`,
  );
}
const favicon = await readFile(resolve(dist, "favicon.svg"), "utf8");
assert(
  favicon.includes("<svg") &&
    !/<script|\son\w+=|(?:href|src)\s*=\s*["']https?:/i.test(favicon),
  "favicon must be a self-contained inert SVG",
);
const maskIcon = await readFile(resolve(dist, "octopus-mark.svg"), "utf8");
assert(
  maskIcon.includes('viewBox="0 0 16 16"') &&
    maskIcon.includes('fill="#000"') &&
    maskIcon.match(/<path\b/g)?.length === 1 &&
    !/<script|\son\w+=|(?:href|src)\s*=|fill\s*=\s*["'](?!#000["'])/i.test(
      maskIcon,
    ),
  "Safari mask icon must be a self-contained 16x16 black silhouette",
);
const webManifest = JSON.parse(
  await readFile(resolve(dist, "site.webmanifest"), "utf8"),
);
assert(
  webManifest.name === "OctoSpace" &&
    webManifest.short_name === "OctoSpace" &&
    webManifest.id === "." &&
    webManifest.start_url === "." &&
    webManifest.scope === "." &&
    webManifest.display === "standalone",
  "Web app manifest identity is invalid",
);
assert(
  webManifest.theme_color === "#243f30" &&
    webManifest.background_color === "#243f30",
  "Web app manifest colors are invalid",
);
assert(
  JSON.stringify(webManifest.icons) ===
    JSON.stringify([
      {
        src: "octos-icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any maskable",
      },
      {
        src: "octos-icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any maskable",
      },
    ]),
  "Web app manifest icons are invalid",
);
for (const icon of webManifest.icons) {
  assert(
    (await stat(resolve(dist, icon.src))).size > 0,
    `built launcher icon ${icon.src} is empty`,
  );
}
await assertPng("favicon-16.png", 16, 16, 6);
await assertPng("favicon-32.png", 32, 32, 6);
await assertPng("apple-touch-icon.png", 180, 180, 2);
await assertPng("octos-icon-192.png", 192, 192, 2);
await assertPng("octos-icon-512.png", 512, 512, 2);
const initialAssets = linkedResources.filter(
  (resource) => resource.endsWith(".js") || resource.endsWith(".css"),
);
assert(initialAssets.length >= 2, "built index has no initial JS/CSS assets");
const assetPrefix = `${expectedBase}assets/`;
let initialJavaScriptBytes = 0;
let initialCssBytes = 0;
for (const asset of initialAssets) {
  assert(
    asset.startsWith(assetPrefix),
    `unexpected initial asset path ${asset}`,
  );
  assert(
    /-[A-Za-z0-9_-]{8}\.(?:js|css)$/.test(asset),
    `asset is not content-hashed: ${asset}`,
  );
  const size = (await stat(resolve(dist, asset.slice(expectedBase.length))))
    .size;
  if (asset.endsWith(".js")) initialJavaScriptBytes += size;
  if (asset.endsWith(".css")) initialCssBytes += size;
}

const assetFiles = await readdir(resolve(dist, "assets"));
assert(
  assetFiles.every((name) => !name.endsWith(".map")),
  "production distribution must not publish source maps",
);

// Count the whole install, including lazy workers, OCR data and fonts.
const deckDirectory = resolve(
  dist,
  "assets",
  staticDirectories.find((name) => name.startsWith("deck-")),
);
const gridDirectory = resolve(
  dist,
  "assets",
  staticDirectories.find((name) => name.startsWith("grid-")),
);
const wordDirectory = resolve(
  dist,
  "assets",
  staticDirectories.find((name) => name.startsWith("word-")),
);
const assetsDirectory = resolve(dist, "assets");
let releaseBytes = 0;
let deckBytes = 0;
let gridBytes = 0;
let wordBytes = 0;
let mermaidBytes = 0;
for (const entry of await readdir(dist, {
  recursive: true,
  withFileTypes: true,
})) {
  if (!entry.isFile()) continue;
  const bytes = (await stat(resolve(entry.parentPath, entry.name))).size;
  releaseBytes += bytes;
  if (entry.parentPath === deckDirectory) deckBytes += bytes;
  if (entry.parentPath === gridDirectory) gridBytes += bytes;
  if (entry.parentPath === wordDirectory) wordBytes += bytes;
  if (
    entry.parentPath === assetsDirectory &&
    /^MermaidBlock-[A-Za-z0-9_-]{8}\.(?:js|css)$/.test(entry.name)
  ) {
    mermaidBytes += bytes;
  }
}

// Fixed caps give each measured production size 5% headroom (docs/testing.md).
assertSizeBudget("Initial JavaScript", initialJavaScriptBytes, 299_358);
assertSizeBudget("Initial CSS", initialCssBytes, 27_348);
assertSizeBudget(
  "Web excluding Craft workers and Mermaid",
  releaseBytes - deckBytes - gridBytes - wordBytes - mermaidBytes,
  17_344_257,
);
assertSizeBudget("DeckCraft worker and fonts", deckBytes, 8_876_531);
assertSizeBudget("GridCraft worker", gridBytes, 4_827_915);
assertSizeBudget("WordCraft worker", wordBytes, 22_023_585);
assertSizeBudget("Mermaid diagram renderer", mermaidBytes, 1_610_700);

process.stdout.write(
  `Verified deployment contract (${releaseBytes} B total, ${deckBytes} B DeckCraft, ${gridBytes} B GridCraft, ${wordBytes} B WordCraft, ${mermaidBytes} B Mermaid, ${initialJavaScriptBytes} B initial JS, ${initialCssBytes} B initial CSS).\n`,
);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertSizeBudget(label, bytes, limit) {
  assert(
    bytes <= limit,
    `${label} is ${bytes} bytes and exceeds its ${limit}-byte budget.`,
  );
}

async function assertPng(name, width, height, colorType) {
  const png = await readFile(resolve(dist, name));
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert(
    png.subarray(0, signature.length).equals(signature),
    `${name} is not a PNG`,
  );
  assert(
    png.subarray(12, 16).toString("ascii") === "IHDR" &&
      png.readUInt32BE(16) === width &&
      png.readUInt32BE(20) === height,
    `${name} dimensions are invalid`,
  );
  assert(png[24] === 8, `${name} must use 8-bit color`);
  assert(png[25] === colorType, `${name} PNG color type is invalid`);
}
