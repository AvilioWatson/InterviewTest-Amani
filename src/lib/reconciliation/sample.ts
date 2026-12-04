import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { reconcile } from "./engine.ts";

export async function readChallengeSample(root = process.cwd()) {
  const folder = resolve(root, "internship_challenge");
  const files = await Promise.all([
    readFile(resolve(folder, "2. Mutasi_Bank_Minggu3.csv"), "utf8").catch(readMissingSample),
    readFile(resolve(folder, "3. Pesan_Operasional.txt"), "utf8").catch(readMissingSample),
  ]);
  const [csv, log] = files;
  return csv === null || log === null ? null : { csv, log };
}

function readMissingSample(error: NodeJS.ErrnoException) {
  if (error.code === "ENOENT") return null;
  throw error;
}

export async function reconcileSample(root = process.cwd(), includeSources = false) {
  const challenge = await readChallengeSample(root);
  if (challenge) return reconcile(challenge.csv, challenge.log, undefined, includeSources);
  const [csv, log] = await Promise.all([
    readFile(resolve(root, "data_sintetis/Mutasi_Bank_Sintetis_50.csv"), "utf8"),
    readFile(resolve(root, "data_sintetis/Pesan_Operasional_Sintetis_50.txt"), "utf8"),
  ]);
  return reconcile(csv, log, undefined, includeSources);
}
