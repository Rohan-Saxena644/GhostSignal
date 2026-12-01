import { readFile } from "node:fs/promises";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "ghostsignal-notices",
      apply: "build",
      async generateBundle() {
        const source = await readFile(new URL("./THIRD_PARTY_NOTICES.md", import.meta.url), "utf8");
        this.emitFile({ type: "asset", fileName: "THIRD_PARTY_NOTICES.md", source });
      },
    },
  ],
});
