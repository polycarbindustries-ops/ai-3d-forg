import { cp, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

function copyJungleLudoStaticFiles() {
  return {
    name: "copy-jungle-ludo-static-files",
    apply: "build",
    async closeBundle() {
      const outputRoot = resolve(projectRoot, "dist");
      const copies = [
        [resolve(projectRoot, "assets/jungle-ludo"), resolve(outputRoot, "assets/jungle-ludo")]
      ];
      for (const [source, destination] of copies) {
        await mkdir(resolve(destination, ".."), { recursive: true });
        await cp(source, destination, { recursive: true, force: true });
      }
    }
  };
}

export default defineConfig({
  base: "/ai-3d-forg/",
  plugins: [copyJungleLudoStaticFiles()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(projectRoot, "index.html"),
        jungleLudo: resolve(projectRoot, "jungle-ludo/index.html")
      }
    }
  }
});
