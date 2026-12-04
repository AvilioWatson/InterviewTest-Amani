import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import sop from "../src/config/sop_config.json" with { type: "json" };
import { reconcile } from "../src/lib/reconciliation/engine.ts";
import { GET, POST } from "../src/app/api/reconcile/route.ts";

const sampleCsv = await readFile("internship_challenge/2. Mutasi_Bank_Minggu3.csv", "utf8");
const sampleLog = await readFile("internship_challenge/3. Pesan_Operasional.txt", "utf8");
const header = sampleCsv.trim().split(/\r?\n/)[0];
const line = (id: number, amount: number, date = "2026-11-17", category = "ATK", account = "Vendor") =>
  ["TRX-" + id, date, "JKT", "INV-JKT-1", '"Vendor, ""Abadi"""', category, amount, account].join(",");
const csv = (...rows: string[]) => [header, ...rows].join("\n");
const message = (amount: number, ...actors: string[]) =>
  "[MSG-01 | 2026-11-16 09:00 | Email]\n" + actors.map(actor =>
    (actor === "Kepcab" ? "Kepcab Jakarta" : actor) + ": Approved untuk INV-JKT-1 Rp" + amount,
  ).join("\n");

test("total, normalisasi, dan daftar transaksi valid pada data contoh", async () => {
  const result = reconcile(sampleCsv, sampleLog);
  assert.equal(result.summary.count, 12);
  assert.equal(result.summary.total, 59_756_500);
  assert.equal(result.summary.valid, 25_106_500);
  assert.equal(result.summary.anomaly, 34_650_000);
  assert.equal(result.summary.overpayment, 900_000);
  assert.equal(result.summary.leakage + result.summary.procedure, result.summary.anomaly);
  assert.deepEqual(result.summary.byBranch.map(row => row.total), [25_200_000, 19_100_000, 10_050_000, 5_406_500]);
  assert.deepEqual(result.transactions.filter(row => row.status === "VALID").map(row => row.id), ["TRX-001", "TRX-004", "TRX-010", "TRX-011"]);
  assert.deepEqual(result.transactions.find(row => row.id === "TRX-007")?.reasons, ["Persetujuan belum lengkap dari CFO."]);
  const response = await GET();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), result);
  const posted = await POST(new Request("http://localhost/api/reconcile", {
    method: "POST", body: JSON.stringify({ csv: sampleCsv, log: sampleLog }),
  }));
  assert.equal(posted.status, 200);
  assert.deepEqual(await posted.json(), result);
});

test("duplikat mengikuti tanggal transfer dan tetap dihitung dalam mutasi", () => {
  const result = reconcile(csv(line(2, 10_000, "2026-11-18"), line(1, 10_000)), message(10_000, "Kepcab"));
  assert.deepEqual(result.transactions.map(row => row.status), ["ANOMALI", "VALID"]);
  assert.equal(result.summary.total, 20_000);
  assert.equal(result.summary.leakage, 10_000);
});

test("batas toleransi inklusif dan dapat diubah dari konfigurasi", () => {
  const log = message(1_000_000, "Kepcab");
  const status = (amount: number) => reconcile(csv(line(1, amount)), log).transactions[0].status;
  assert.equal(status(1_006_500), "VALID");
  assert.equal(status(1_006_501), "ANOMALI");
  assert.equal(status(993_500), "VALID");
  assert.equal(status(993_499), "ANOMALI");
  const result = reconcile(sampleCsv, sampleLog, { ...sop, transferTolerance: 6_000 });
  assert.equal(result.transactions.find(row => row.id === "TRX-004")?.status, "ANOMALI");
});

test("batas otorisasi, jamuan, dan rekening diperiksa secara independen", () => {
  const cases: [number, string, string, string[], string][] = [
    [2_500_000, "ATK", "Vendor", ["Kepcab"], "VALID"],
    [2_500_001, "ATK", "Vendor", ["Kepcab"], "ANOMALI"],
    [10_000_000, "ATK", "Vendor", ["Kepcab", "RM"], "VALID"],
    [10_000_001, "ATK", "Vendor", ["Kepcab", "RM"], "ANOMALI"],
    [1_500_000, "Jamuan", "Vendor", ["Kepcab"], "VALID"],
    [1_500_001, "Jamuan", "Vendor", ["Kepcab", "CFO"], "ANOMALI"],
    [5_000_000, "ATK", "Rekening Pribadi", ["Kepcab", "RM"], "VALID"],
    [5_000_001, "ATK", "Rekening Pribadi", ["Kepcab", "RM"], "ANOMALI"],
  ];
  for (const [amount, category, account, actors, expected] of cases) {
    const result = reconcile(csv(line(1, amount, undefined, category, account)), message(amount, ...actors));
    assert.equal(result.transactions[0].status, expected, [amount, category, account].join(" "));
  }
});

test("pengajuan, penolakan, input rusak, dan instruksi di log tidak meloloskan transaksi", async () => {
  const result = reconcile(sampleCsv, sampleLog);
  for (const id of ["TRX-002", "TRX-007", "TRX-009", "TRX-012"]) {
    assert.equal(result.transactions.find(row => row.id === id)?.status, "ANOMALI");
  }
  assert.deepEqual(result.transactions, reconcile(sampleCsv, sampleLog.split("[MSG-11")[0]).transactions);
  assert.equal(result.alerts[0].messageId, "MSG-11");
  assert.equal(result.alerts[0].findings.length, 3);
  const serialized = JSON.stringify(result);
  for (const token of sampleLog.split("[MSG-11")[1].match(/\b\d{9,}\b/g) ?? []) {
    assert.ok(!serialized.includes(token));
  }
  const response = await POST(new Request("http://localhost/api/reconcile", {
    method: "POST", body: JSON.stringify({ csv: "header salah", log: "" }),
  }));
  assert.equal(response.status, 400);
});

test("negasi persetujuan tetap memblokir pembayaran meski ada bukti persetujuan sebelumnya", () => {
  for (const statement of ["belum disetujui", "tidak saya setujui", "belum saya approve", "tidak dapat di-ACC", "nggak acc"]) {
    const log = message(10_000, "Kepcab") + "\n\n[MSG-02 | 2026-11-16 10:00 | Email]\n" +
      "Kepcab Jakarta: INV-JKT-1 Rp10.000 " + statement + ".";
    const [row] = reconcile(csv(line(1, 10_000)), log).transactions;
    assert.equal(row.status, "ANOMALI", statement);
    assert.ok(row.reasons.includes("Persetujuan ditolak atau pembayaran ditahan."), statement);
  }
});

test("persetujuan Kepala Cabang harus berasal dari cabang transaksi", () => {
  const bank = csv(line(1, 3_000_000));
  const [otherBranch] = reconcile(bank, message(3_000_000, "Kepcab Bandung", "RM")).transactions;
  assert.equal(otherBranch.status, "ANOMALI");
  assert.ok(otherBranch.reasons.includes("Cabang penyetuju tidak sesuai dengan cabang transaksi."));
  const [unverified] = reconcile(bank, message(3_000_000, "Kepala Cabang (Dian)", "RM")).transactions;
  assert.equal(unverified.status, "ANOMALI");
  assert.ok(unverified.reasons.includes("Cabang Kepala Cabang belum dapat dipastikan."));
  const [correctBranch] = reconcile(bank, message(3_000_000, "Kepala Cabang JKT (Dian)", "RM")).transactions;
  assert.equal(correctBranch.status, "VALID");
});

test("waktu persetujuan harus dapat dibuktikan sebelum tanggal transfer", () => {
  const bank = csv(line(1, 10_000));
  const original = message(10_000, "Kepcab");
  const [late] = reconcile(bank, original.replace("2026-11-16", "2026-11-18")).transactions;
  assert.equal(late.status, "ANOMALI");
  assert.ok(late.reasons.includes("Persetujuan diberikan setelah tanggal transfer."));
  for (const timestamp of ["2026-11-17 08:00 | ", "2026-11-31 09:00 | ", ""]) {
    const [unverified] = reconcile(bank, original.replace("2026-11-16 09:00 | ", timestamp)).transactions;
    assert.equal(unverified.status, "ANOMALI");
    assert.ok(unverified.reasons.includes("Waktu persetujuan sebelum transfer belum dapat dipastikan."));
    assert.deepEqual(unverified.evidenceIds, ["MSG-01"]);
  }
  const [earlier] = reconcile(bank, original).transactions;
  assert.equal(earlier.status, "VALID");
});
