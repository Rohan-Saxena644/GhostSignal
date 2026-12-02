import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

const publicAssets = [
  "ghost.svg",
  "icon-192.png",
  "icon-512.png",
  "mic-capture.js",
  "manifest.webmanifest",
];

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "ghostsignal-offline",
      apply: "build",
      enforce: "post",
      generateBundle: {
        order: "post",
        async handler(_options, bundle) {
          if (!bundle["index.html"])
            this.error("Cannot precache GhostSignal without index.html.");
          const source = await readFile(
            new URL("./THIRD_PARTY_NOTICES.md", import.meta.url),
            "utf8",
          );
          this.emitFile({
            type: "asset",
            fileName: "THIRD_PARTY_NOTICES.md",
            source,
          });
          const files = [
            ...new Set([
              ...Object.keys(bundle),
              ...publicAssets,
              "THIRD_PARTY_NOTICES.md",
            ]),
          ].sort();
          const worker = await readFile(
            new URL("./build/offline-worker.js", import.meta.url),
            "utf8",
          );
          const hash = createHash("sha256").update(worker);
          for (const file of files) {
            const output = bundle[file];
            const contents = output
              ? output.type === "asset"
                ? output.source
                : output.code
              : file === "THIRD_PARTY_NOTICES.md"
                ? source
                : await readFile(new URL(`./public/${file}`, import.meta.url));
            hash.update(file).update("\0").update(contents).update("\0");
          }
          const revision = hash.digest("hex").slice(0, 20);
          this.emitFile({
            type: "asset",
            fileName: "sw.js",
            source: `const REVISION = ${JSON.stringify(revision)};\nconst PRECACHE = ${JSON.stringify(files)};\n${worker}`,
          });
        },
      },
    },
  ],
});
