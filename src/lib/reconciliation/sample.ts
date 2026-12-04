import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { reconcile } from "./engine.ts";

export async function reconcileSample() {
  const folder = resolve(process.cwd(), "internship_challenge");
  const [csv, log] = await Promise.all([
    readFile(resolve(folder, "2. Mutasi_Bank_Minggu3.csv"), "utf8"),
    readFile(resolve(folder, "3. Pesan_Operasional.txt"), "utf8"),
  ]);
  return reconcile(csv, log);
}
