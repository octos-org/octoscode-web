import { readdir } from "node:fs/promises";
import { projectionFrames } from "../apps/web/src/test-fixtures/oup/project-events.ts";

const directory = new URL(
  "../apps/web/src/test-fixtures/oup/fixtures/",
  import.meta.url,
);
const scenarios = {};
for (const file of (await readdir(directory)).sort()) {
  if (!file.endsWith(".fixture.ts")) continue;
  const [fixture] = Object.values(await import(new URL(file, directory)));
  scenarios[fixture.name] = projectionFrames(fixture.events);
}
process.stdout.write(JSON.stringify(scenarios));
