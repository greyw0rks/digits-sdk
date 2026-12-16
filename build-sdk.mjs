import { mkdir, writeFile } from "node:fs/promises";
import { build } from "vite";

const outputs = await build({
  configFile: false,
  publicDir: false,
  build: {
    lib: { entry: "sdk.ts", formats: ["es"], fileName: "digits-sdk" },
    write: false,
    rollupOptions: { output: { codeSplitting: false } },
    minify: true,
  },
});
const items = (Array.isArray(outputs) ? outputs : [outputs]).flatMap(
  (result) => result.output,
);
if (items.length !== 1 || items[0].type !== "chunk")
  throw Error("Expected a single, self-contained browser module.");
await mkdir("sdk-dist", { recursive: true });
await writeFile("sdk-dist/digits-sdk.js", items[0].code);
