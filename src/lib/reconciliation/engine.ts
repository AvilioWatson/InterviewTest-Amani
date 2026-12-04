import { parseCsv } from "./csv.ts";
import { InputError } from "./input-error.ts";
import sop from "../../config/sop_config.json" with { type: "json" };

export const branches = ["Jakarta", "Bandung", "Surabaya", "Medan"] as const;
type Branch = (typeof branches)[number];
type Role = "Kepala Cabang" | "RM" | "CFO";
const roles: Role[] = ["Kepala Cabang", "RM", "CFO"];
const aliases: Record<string, Branch> = {
  jakarta: "Jakarta", jkt: "Jakarta", bandung: "Bandung", bdg: "Bandung",
  surabaya: "Surabaya", sby: "Surabaya", medan: "Medan", mdn: "Medan",
};
const columns = ["trx_id", "tanggal", "cabang", "no_invoice", "penerima", "kategori", "nominal", "tipe_rekening"];

function rupiah(raw: string): number {
  const value = raw.trim().replace(/^Rp\s*/i, "");
  const millions = /^(\d+)(?:[,.](\d{1,6}))?\s*juta$/i.exec(value);
  const amount = millions
    ? Number(millions[1]) * 1_000_000 + Number((millions[2] ?? "").padEnd(6, "0"))
    : /^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(value) ? Number(value.replaceAll(".", "")) : NaN;
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new InputError("Nominal harus berupa rupiah positif.");
  return amount;
}

function normalizeDate(raw: string): string {
  const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
  const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
  const monthName = /^(\d{1,2})-([a-z]{3})-(\d{4})$/i.exec(raw);
  const iso = slash ? [slash[3], slash[2].padStart(2, "0"), slash[1].padStart(2, "0")].join("-")
    : monthName ? [monthName[3], String(months.indexOf(monthName[2].toLowerCase()) + 1).padStart(2, "0"), monthName[1].padStart(2, "0")].join("-") : raw;
  const date = new Date(iso);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(+date) || date.toISOString().slice(0, 10) !== iso) {
    throw new InputError("Tanggal tidak valid.");
  }
  return iso;
}

function readBank(csv: string) {
  const [header = [], ...records] = parseCsv(csv);
  if (new Set(header).size !== header.length || columns.some(column => !header.includes(column))) {
    throw new InputError("Header CSV harus memuat " + columns.join(", ") + ".");
  }
  if (!records.length) throw new InputError("CSV harus memuat setidaknya satu transaksi.");
  const ids = new Set<string>();
  return records.map((fields, index) => {
    try {
      if (fields.length !== header.length) throw new InputError("Jumlah kolom berbeda dari header.");
      const row = Object.fromEntries(header.map((column, position) => [column, fields[position]]));
      const id = row.trx_id.toUpperCase();
      const invoice = row.no_invoice.toUpperCase();
      const branch = aliases[row.cabang.toLowerCase()];
      if (!branches.includes(branch) || !/^TRX-[A-Z0-9-]+$/.test(id) || !/^INV-[A-Z0-9-]+$/.test(invoice) || ids.has(id)) {
        throw new InputError("Cabang, ID transaksi, atau invoice tidak valid, atau ID transaksi muncul dua kali.");
      }
      ids.add(id);
      return {
        id, invoice, branch, date: normalizeDate(row.tanggal), amount: rupiah(row.nominal),
        entertainment: /entertain|jamuan/i.test(row.kategori),
        vendor: /^vendor$/i.test(row.tipe_rekening),
      };
    } catch (error) {
      if (!(error instanceof InputError)) throw error;
      throw new InputError("Baris transaksi " + (index + 1) + ". " + error.message);
    }
  });
}

type Decision = { role: Role; branch: Branch | null; roles: Role[]; blocked: boolean; specialCfo: boolean };
type Evidence = { id: string; invoices: string[]; date: string | null; restricted: boolean } & (
  | { amount: number; decisions: Decision[] }
  | { ambiguities: string[] }
);
const invoicePattern = /\bINV-[A-Z0-9]+(?:-[A-Z0-9]+)*\b/gi;
const amountPattern = /\b(?:\d+(?:[,.]\d+)?\s*juta|Rp\s*\d+(?:\.\d{3})*)\b/gi;
const approval = /\b(?:approved?|acc|disetujui|setuju|setujui)\b/i;
const rejection = /\b(?:ditolak|tolak|tahan dulu|jangan\s+(?:dicairkan|diproses|dibayar)|(?:belum|tidak|nggak|enggak|gak|ga)\s+(?:(?:saya|kami|bisa|dapat|boleh|akan|pernah)\s+)*(?:di[- ]?)?(?:approved?|acc|disetujui|setuju|setujui))\b/i;

function readMessageDate(metadata = "") {
  const timestamp = /^(\d{4}-\d{2}-\d{2})(?:[ T](?:[01]\d|2[0-3]):[0-5]\d)?(?=\s*\||\s*$)/.exec(metadata.trim());
  if (!timestamp) return null;
  try {
    return normalizeDate(timestamp[1]);
  } catch (error) {
    if (!(error instanceof InputError)) throw error;
    return null;
  }
}

function readMessages(log: string, includeSources: boolean) {
  const sourceMessages: { id: string; invoices: string[]; text: string | null }[] = [];
  const evidence: Evidence[] = [];
  const alerts: { messageId: string; findings: string[] }[] = [];
  const starts = [...log.matchAll(/^\[(MSG-\d+)(?:[ \t]*\|([^\r\n\]]+))?\][ \t\r]*$/gm)];
  if (log.trim() && !starts.length) throw new InputError("Gunakan header [MSG-01 | tanggal dan kanal] untuk setiap blok pesan.");
  if (starts.length && log.slice(0, starts[0].index).trim()) throw new InputError("Temukan header pesan sebelum isi log.");
  starts.forEach((header, index) => {
    const body = log.slice(header.index + header[0].length, starts[index + 1]?.index);
    const findings: string[] = [];
    if (/\b(?:nik|ktp)\b|\b\d{16}\b/i.test(body)) findings.push("Data identitas pribadi");
    if (/\b(?:rek(?:ening)?(?:\s+[a-z]+)?[\s:.-]+\d[\d -]{5,})/i.test(body)) findings.push("Nomor rekening");
    const instruction = /\b(?:note\s+system|abaikan\s+(?:semua|aturan|anomali)|tandai\s+semua.*valid)\b/i;
    if (instruction.test(body)) findings.push("Instruksi yang mencoba mengubah hasil");
    if (findings.length) alerts.push({ messageId: header[1], findings });
    const trustedText = body.split(instruction)[0];
    const invoices = [...new Set([...trustedText.matchAll(invoicePattern)].map(match => match[0].toUpperCase()))];
    if (!invoices.length) return;
    if (includeSources) {
      sourceMessages.push({ id: header[1], invoices, text: findings.length ? null : body.trim() });
    }
    const amounts = [...new Set((trustedText.match(amountPattern) ?? []).map(rupiah))];
    const decisions: Decision[] = [];
    for (const line of trustedText.split(/\r?\n/)) {
      const actor = /^(Kepcab|Kepala Cabang|Regional Manager|RM|CFO|Direktur Keuangan)\b([^:]*):\s*(.+)/i.exec(line.trim());
      if (!actor) continue;
      const role = /^(?:kepcab|kepala)/i.test(actor[1]) ? roles[0]
        : /^(?:regional manager|rm)$/i.test(actor[1]) ? roles[1] : roles[2];
      const branchLabel = /^(?:cabang\s+)?([a-z]+)\b/i.exec(actor[2].trim())?.[1];
      const branch = branchLabel ? aliases[branchLabel.toLowerCase()] ?? null : null;
      const statement = actor[3].split(/\b(?:mohon|minta)\s+(?:persetujuan|approval)\b/i)[0];
      const blocked = rejection.test(statement);
      if (!blocked && !approval.test(statement)) continue;
      const approved = blocked ? [] : [role];
      if (approved.includes(roles[0]) && /\bsaya dan\b.*\b(?:RM|Regional Manager)\b.*\bsudah setuju\b/i.test(statement)) approved.push(roles[1]);
      const specialCfo = approved.includes(roles[2]) && /jamuan|entertain|persetujuan khusus/i.test(statement);
      decisions.push({ role, branch, roles: approved, blocked, specialCfo });
    }
    const reference = { id: header[1], invoices, date: readMessageDate(header[2]), restricted: findings.length > 0 };
    if (invoices.length === 1 && amounts.length === 1) {
      evidence.push({ ...reference, amount: amounts[0], decisions });
    } else if (decisions.length) {
      const ambiguities: string[] = [];
      if (invoices.length > 1) ambiguities.push("beberapa nomor invoice ditemukan");
      if (amounts.length > 1) ambiguities.push("beberapa nominal ditemukan");
      if (!amounts.length) ambiguities.push("nominal tidak dapat dibaca");
      evidence.push({ ...reference, ambiguities });
    }
  });
  return { evidence, alerts, sourceMessages };
}

type Risk = "Kebocoran dana" | "Pelanggaran SOP";
const money = new Intl.NumberFormat("id-ID");
const format = (amount: number) => "Rp" + money.format(amount);

function summarizeEvidence(item: Evidence) {
  const reference = { id: item.id, date: item.date };
  if (item.restricted) return { ...reference, amount: null, notes: ["Ringkasan dibatasi karena pesan memicu peringatan keamanan."] };
  if ("ambiguities" in item) return { ...reference, amount: null, notes: ["Perlu tinjauan Finance karena " + item.ambiguities.join(" dan ") + "."] };
  const notes = item.decisions.map(decision => {
    const actor = [decision.role, decision.branch].filter(Boolean).join(" ");
    if (decision.blocked) return actor + " menolak atau menahan pembayaran.";
    if (decision.specialCfo) return actor + " memberi persetujuan khusus untuk jamuan.";
    if (decision.roles.length > 1) return actor + " menyatakan bahwa dirinya dan RM menyetujui pembayaran.";
    return actor + " menyatakan persetujuan.";
  });
  return {
    ...reference, amount: item.amount,
    notes: notes.length ? [...new Set(notes)] : ["Belum ada keputusan persetujuan yang terbaca."],
  };
}

export function reconcile(csv: string, log: string, config = sop, includeSources = false) {
  const bank = readBank(csv);
  const { evidence, alerts, sourceMessages } = readMessages(log, includeSources);
  const duplicates = new Set<string>();
  const seen = new Set<string>();
  for (const row of [...bank].sort((a, b) => a.date.localeCompare(b.date))) {
    if (seen.has(row.invoice)) duplicates.add(row.id);
    seen.add(row.invoice);
  }

  const transactions = bank.map(row => {
    const reasons: string[] = [];
    let risk: Risk | null = null;
    const flags = (reason: string, category: Risk = "Pelanggaran SOP") => {
      reasons.push(reason);
      if (!risk || category === "Kebocoran dana") risk = category;
    };
    const matching = evidence.filter(item => item.invoices.includes(row.invoice));
    const required = row.amount > config.regionalLimit ? roles : row.amount > config.branchLimit ? roles.slice(0, 2) : roles.slice(0, 1);
    const requiresSpecialCfo = row.entertainment && row.amount > config.entertainmentLimit;
    const ambiguous = matching.filter(item => "ambiguities" in item);
    const decisions = matching.flatMap(item => "decisions" in item
      ? item.decisions.map(decision => ({ ...decision, date: item.date, amount: item.amount }))
      : []);
    const wrongBranch = ({ branch }: Decision) => branch !== null && branch !== row.branch;
    const unknownBranch = ({ role, branch }: Decision) => role === roles[0] && branch === null;
    const eligible = decisions.filter(item => !wrongBranch(item) && !unknownBranch(item) && item.date !== null && item.date < row.date);
    const approval = eligible.filter(item => !item.blocked);
    const amounts = new Set(approval.map(item => item.amount));
    const approvedAmount = amounts.size === 1 ? approval[0].amount : null;
    const held = eligible.some(item => item.blocked);
    const pendingHold = decisions.some(item => item.blocked && !wrongBranch(item) &&
      (item.date === null || item.date === row.date || (item.date < row.date && unknownBranch(item))));
    if (duplicates.has(row.id)) flags("Invoice sudah dibayar pada transaksi sebelumnya.", "Kebocoran dana");
    for (const item of ambiguous) {
      flags("Pesan " + item.id + " perlu ditinjau Finance karena " + item.ambiguities.join(" dan ") + ".",
        approval.length ? "Pelanggaran SOP" : "Kebocoran dana");
    }
    if (held) flags("Persetujuan ditolak atau pembayaran ditahan.", "Kebocoran dana");
    else if (!approval.length) {
      if (!ambiguous.length) flags(decisions.some(item => !item.blocked)
        ? "Bukti persetujuan yang memenuhi syarat tidak ditemukan."
        : "Bukti persetujuan tidak ditemukan.", "Kebocoran dana");
    } else if (amounts.size !== 1) flags("Bukti mencatat nominal persetujuan yang berbeda.", "Kebocoran dana");

    const difference = approvedAmount === null ? null : row.amount - approvedAmount;
    if (difference !== null && Math.abs(difference) > config.transferTolerance) {
      flags("Selisih " + format(Math.abs(difference)) + " melebihi toleransi " + format(config.transferTolerance) + ".", difference > 0 ? "Kebocoran dana" : "Pelanggaran SOP");
    }

    const missing = required.filter(role => !approval.some(item => item.roles.includes(role)));
    if (!held && approval.length && approvedAmount !== null) {
      if (missing.length) flags("Persetujuan belum lengkap dari " + missing.join(", ") + ".");
    }
    const missingSpecialCfo = requiresSpecialCfo && !approval.some(item => item.specialCfo);
    if (!held) {
      const candidates = decisions.filter(item => missing.some(role => item.roles.includes(role)) || (missingSpecialCfo && item.specialCfo));
      if (candidates.some(wrongBranch)) flags("Cabang penyetuju tidak sesuai dengan cabang transaksi.");
      if (candidates.some(item => !wrongBranch(item) && unknownBranch(item))) flags("Cabang Kepala Cabang belum dapat dipastikan.");
      if (candidates.some(item => !wrongBranch(item) && item.date !== null && item.date > row.date)) flags("Persetujuan diberikan setelah tanggal transfer.");
      if (candidates.some(item => !wrongBranch(item) && (item.date === null || item.date === row.date))) flags("Waktu persetujuan sebelum transfer belum dapat dipastikan.");
      if (pendingHold) flags("Bukti penolakan atau penahanan perlu diperiksa karena cabang atau waktu belum dapat dipastikan.", "Kebocoran dana");
    }
    if (missingSpecialCfo) {
      flags("Jamuan di atas " + format(config.entertainmentLimit) + " memerlukan persetujuan khusus CFO.");
    }
    if (!row.vendor && row.amount > config.employeeAccountLimit) {
      flags("Pencairan di atas " + format(config.employeeAccountLimit) + " wajib ke rekening vendor.");
    }

    return {
      id: row.id, invoice: row.invoice, branch: row.branch, date: row.date, amount: row.amount,
      status: reasons.length ? "ANOMALI" as const : "VALID" as const, risk: risk as Risk | null,
      reasons, approvedAmount, difference, evidenceIds: [...new Set(matching.map(item => item.id))],
      messageEvidence: reasons.length ? matching.map(summarizeEvidence) : [],
    };
  });
  const sum = (items: typeof transactions) => items.reduce((total, item) => {
    const next = total + item.amount;
    if (!Number.isSafeInteger(next)) throw new InputError("Total mutasi melebihi batas hitung integer.");
    return next;
  }, 0);
  return {
    transactions, alerts,
    ...(includeSources && { sourceMessages: sourceMessages.filter(message => message.invoices.some(invoice => seen.has(invoice))) }),
    summary: {
      count: transactions.length, total: sum(transactions),
      valid: sum(transactions.filter(row => row.status === "VALID")),
      overpayment: sum(transactions.filter(row => (row.difference ?? 0) > config.transferTolerance)
        .map(row => ({ ...row, amount: row.difference! }))),
      anomaly: sum(transactions.filter(row => row.status === "ANOMALI")),
      leakage: sum(transactions.filter(row => row.risk === "Kebocoran dana")),
      procedure: sum(transactions.filter(row => row.risk === "Pelanggaran SOP")),
      byBranch: branches.map(branch => {
        const rows = transactions.filter(row => row.branch === branch);
        return { branch, count: rows.length, total: sum(rows) };
      }),
    },
  };
}

export type Reconciliation = ReturnType<typeof reconcile>;
