import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import obfuscatorPlugin from "vite-plugin-javascript-obfuscator";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    viteSingleFile(),
    // Scrambles variable/function names and control flow in the production bundle.
    // This raises the cost of reading/copying the code - it does NOT make it unreadable
    // to someone determined (browser JS can always be de-minified and stepped through).
    // `npm i -D vite-plugin-javascript-obfuscator` to enable; safe to remove if it ever
    // breaks a build, the app just ships un-obfuscated (minified only) instead.
    obfuscatorPlugin({
      apply: "build",
      options: {
        compact: true,
        controlFlowFlattening: true,
        controlFlowFlatteningThreshold: 0.75,
        deadCodeInjection: true,
        deadCodeInjectionThreshold: 0.3,
        stringArray: true,
        stringArrayEncoding: ["base64"],
        stringArrayThreshold: 0.75,
        identifierNamesGenerator: "hexadecimal",
        renameGlobals: false,
        selfDefending: true,
        disableConsoleOutput: true,
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  build: {
    sourcemap: false, // never ship source maps - they hand over the original source 1:1
  },
});
