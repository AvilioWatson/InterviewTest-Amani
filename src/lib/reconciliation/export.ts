import { mkdir, writeFile } from "node:fs/promises";
import { reconcileSample } from "./sample.ts";

const result = await reconcileSample();
await mkdir("output", { recursive: true });
await writeFile("output/reconciliation_result.json", JSON.stringify(result, null, 2) + "\n");
console.log("Hasil rekonsiliasi ditulis ke output/reconciliation_result.json");
