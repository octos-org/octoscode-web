import { defineConfig } from "vite";

// Build this entry on its own so a viewer-only host can deploy dist/share/
// without any application bundle, manifest, credentials, or service worker.
export default defineConfig({
  root: "share",
  publicDir: false,
  base: "./",
  build: { outDir: "../dist/share", emptyOutDir: true },
});
