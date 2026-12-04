"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Reconciliation } from "../lib/reconciliation/engine.ts";

const rupiah = new Intl.NumberFormat("id-ID");
const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "UTC" });
const money = (value: number) => "Rp" + rupiah.format(value);
const dateLabel = (value: string) => dateFormat.format(new Date(value));
type Transaction = Reconciliation["transactions"][number];
type StatusFilter = "" | "VALID" | "ANOMALI" | NonNullable<Transaction["risk"]>;
type Channel = "wa" | "email";
const channels = { wa: "WhatsApp", email: "Email" } as const;
const segments = [
  { filter: "VALID", tone: "valid", label: "Valid", summaryKey: "valid" },
  { filter: "Kebocoran dana", tone: "leakage", label: "Risiko kebocoran dana", summaryKey: "leakage" },
  { filter: "Pelanggaran SOP", tone: "procedure", label: "Pelanggaran SOP", summaryKey: "procedure" },
] as const;

function matchesStatus(row: Transaction, filter: StatusFilter) {
  return !filter || row.status === filter || row.risk === filter;
}

function sum(rows: Transaction[]) {
  return rows.reduce((total, row) => total + row.amount, 0);
}

function periodFor(rows: Transaction[]) {
  const dates = rows.map(row => row.date).sort();
  const first = dates[0];
  const last = dates.at(-1);
  if (!first || !last) return "";
  return first === last ? dateLabel(first) : dateLabel(first) + " – " + dateLabel(last);
}

function toneFor(transaction: Transaction) {
  if (transaction.status === "VALID") return "valid";
  return transaction.risk === "Kebocoran dana" ? "leakage" : "procedure";
}

function StatusTag({ row }: { row: Transaction }) {
  return <span className={"tag " + toneFor(row)}>{row.risk ?? row.status}</span>;
}

function AmountBar({ rows, scale, label }: { rows: Transaction[]; scale: number; label: string }) {
  const parts = segments.map(segment => ({
    ...segment, total: sum(rows.filter(row => matchesStatus(row, segment.filter))),
  }));
  const description = [label, ...parts.map(part => part.label + " " + money(part.total))].join(". ");
  return (
    <span className="amount-bar" role="img" aria-label={description}>
      {parts.filter(part => part.total > 0).map(part => (
        <span key={part.filter} className={part.tone} style={{ width: part.total / scale * 100 + "%" }} />
      ))}
    </span>
  );
}

function draftFor(channel: Channel, branch: string, rows: Transaction[]) {
  const details = rows.map(row => "- " + row.invoice + " (" + row.id + ", " + money(row.amount) + "). " + row.reasons.join(" ")).join("\n");
  const subject = channel === "email" ? "Subjek: Tindak lanjut rekonsiliasi cabang " + branch + "\n\n" : "";
  return subject + "Halo Tim " + branch + ",\n\nMohon verifikasi transaksi berikut dan kirimkan bukti atau klarifikasi untuk masing-masing temuan.\n\n" + details + "\n\nTerima kasih,\nFinance NNS";
}

function downloadCsv(transactions: Transaction[]) {
  const cell = (value: string | number) => {
    const text = String(value);
    const safe = typeof value === "string" && /^(?:\s*[=+@-]|[\t\r\n])/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const rows = transactions.map(row => [
    row.id, row.date, row.branch, row.invoice, row.amount, row.status,
    row.risk ?? "", row.reasons.join(" | "), row.evidenceIds.join(" | "),
  ]);
  const header = ["id", "tanggal", "cabang", "invoice", "nominal", "status", "risiko", "alasan", "bukti"];
  const csv = [header, ...rows].map(row => row.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "reconciliation_result.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Review = { rows: Transaction[]; transaction?: Transaction; channel?: Channel };

function ReviewDrawer({ review, onClose }: { review: Review; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { rows, transaction } = review;
  const branch = rows[0].branch;
  const [channel, setChannel] = useState<Channel>(review.channel ?? "wa");
  const [edited, setEdited] = useState<Partial<Record<Channel, string>>>({});
  const [notice, setNotice] = useState("");
  const showDraft = !transaction || transaction.status === "ANOMALI";
  const body = edited[channel] ?? draftFor(channel, branch, rows);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(body);
      setNotice("Draf disalin.");
    } catch {
      setNotice("Pilih dan salin teks draf secara manual.");
    }
  }

  return (
    <dialog ref={dialog} className="drawer" aria-labelledby="review-heading" onClose={onClose}>
      <div className="drawer-head">
        <div>
          <h2 id="review-heading">{transaction ? transaction.id : "Tindak lanjut cabang " + branch}</h2>
          {transaction && <StatusTag row={transaction} />}
        </div>
        <button type="button" className="btn" onClick={() => dialog.current?.close()}>Tutup</button>
      </div>
      {transaction ? <>
        <dl className="facts">
          <dt>Invoice</dt><dd>{transaction.invoice}</dd>
          <dt>Cabang</dt><dd>{transaction.branch}</dd>
          <dt>Tanggal</dt><dd>{dateLabel(transaction.date)}</dd>
          <dt>Nominal</dt><dd><strong>{money(transaction.amount)}</strong></dd>
          <dt>Bukti pesan</dt><dd>{transaction.evidenceIds.join(", ") || "Tidak ada"}</dd>
        </dl>
        {transaction.reasons.length > 0 ? (
          <ul className={"reasons " + toneFor(transaction)}>
            {transaction.reasons.map(reason => <li key={reason}>{reason}</li>)}
          </ul>
        ) : <p className="tag valid">Sesuai SOP</p>}
      </> : <p className="muted drawer-count">{rows.length} transaksi anomali</p>}
      {showDraft && <section className="draft" aria-labelledby="draft-heading">
        <h3 id="draft-heading">Draf tindak lanjut untuk cabang {branch}</h3>
        <div className="actions channels" aria-label="Kanal tindak lanjut" role="group">
          {(Object.keys(channels) as Channel[]).map(option => (
            <button type="button" className="btn" key={option} aria-pressed={channel === option} onClick={() => {
              setChannel(option);
              setNotice("");
            }}>{channels[option]}</button>
          ))}
        </div>
        <textarea aria-label="Draf tindak lanjut" rows={9} value={body} onChange={event => {
          setEdited({ ...edited, [channel]: event.target.value });
          setNotice("");
        }}/>
        <button type="button" className="btn primary" disabled={!body.trim()} onClick={() => void copyDraft()}>Salin draf</button>
        {notice && <p className="copy-notice" role="status">{notice}</p>}
      </section>}
    </dialog>
  );
}

export default function Dashboard() {
  const [result, setResult] = useState<Reconciliation | null>(null);
  const [csv, setCsv] = useState("");
  const [log, setLog] = useState("");
  const [files, setFiles] = useState<{ csv?: File; log?: File }>({});
  const [inputOpen, setInputOpen] = useState(false);
  const [branch, setBranch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("");
  const [search, setSearch] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);

  async function run(input?: { csv: string; log: string }) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/reconcile", input ? {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
      } : { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setResult(data);
      setBranch("");
      setStatus("");
      setSearch("");
      setReview(null);
      setInputOpen(false);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Data gagal diproses.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { void run(); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setBusy(true);
      setError("");
      const [bankText, logText] = await Promise.all([
        files.csv ? files.csv.text() : Promise.resolve(csv),
        files.log ? files.log.text() : Promise.resolve(log),
      ]);
      await run({ csv: bankText, log: logText });
    } catch {
      setBusy(false);
      setError("Berkas gagal dibaca.");
    }
  }

  const rows = result?.transactions ?? [];
  const summary = result?.summary;
  const searchText = search.trim().toLowerCase();
  const visible = rows.filter(row => (!branch || row.branch === branch) &&
    matchesStatus(row, status) && (row.id + " " + row.invoice).toLowerCase().includes(searchText));
  const branchAnomalies = rows.filter(row => row.branch === branch && row.status === "ANOMALI");
  const period = periodFor(rows);
  const largestBranch = Math.max(1, ...(summary?.byBranch.map(item => item.total) ?? []));

  return (
    <>
      <header className="masthead">
        <div className="wrap header-content">
          <div><h1>Rekonsiliasi Mutasi Bank</h1><p>PT Nusantara Niaga Sejahtera{period && " · " + period}</p></div>
          <div className="actions">
            <button type="button" className="btn ghost" aria-controls="data-input" aria-expanded={inputOpen} onClick={() => setInputOpen(!inputOpen)}>Unggah atau tempel data</button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => void run()}>Data contoh</button>
            <button type="button" className="btn" disabled={!result || busy} onClick={() => downloadCsv(rows)}>Unduh CSV</button>
          </div>
        </div>
      </header>
      <main className="wrap workspace">
        <section className="card input-panel" id="data-input" hidden={!inputOpen} aria-labelledby="input-heading">
          <h2 id="input-heading">Masukkan data rekonsiliasi</h2>
          <form onSubmit={submit}>
            <div className="inputs">
              <div><label htmlFor="csv-file">Unggah CSV mutasi</label><input id="csv-file" type="file" accept=".csv,text/csv" onChange={event => setFiles(current => ({ ...current, csv: event.target.files?.[0] }))}/>
                <label htmlFor="csv-text">Atau tempel CSV</label><textarea id="csv-text" rows={4} value={csv} onChange={event => setCsv(event.target.value)} disabled={!!files.csv}/></div>
              <div><label htmlFor="log-file">Unggah log pesan</label><input id="log-file" type="file" accept=".txt,text/plain" onChange={event => setFiles(current => ({ ...current, log: event.target.files?.[0] }))}/>
                <label htmlFor="log-text">Atau tempel log pesan</label><textarea id="log-text" rows={4} value={log} onChange={event => setLog(event.target.value)} disabled={!!files.log}/></div>
            </div>
            <button className="btn primary" disabled={busy}>Proses rekonsiliasi</button>
          </form>
        </section>
        {busy && <p className="card message" role="status">Memproses data…</p>}
        {error && <p className="card message error" role="alert">{error}</p>}
        {summary && result && <>
          <section className="card overview" aria-label="Ringkasan mutasi">
            <div className="stats">
              <button type="button" className="stat" aria-pressed={!status} onClick={() => setStatus("")}>
                <span>Total mutasi</span><strong>{money(summary.total)}</strong><small>{summary.count} transaksi</small>
              </button>
              {segments.map(segment => (
                <button type="button" className="stat" key={segment.filter} aria-pressed={status === segment.filter} onClick={() => setStatus(segment.filter)}>
                  <span><i className={"dot " + segment.tone} aria-hidden="true" />{segment.label}</span>
                  <strong>{money(summary[segment.summaryKey])}</strong>
                  <small>{rows.filter(row => matchesStatus(row, segment.filter)).length} transaksi</small>
                </button>
              ))}
            </div>
            <AmountBar rows={rows} scale={Math.max(1, summary.total)} label="Komposisi total mutasi" />
            <div className="summary-note"><span>Total anomali <strong>{money(summary.anomaly)}</strong></span><span>Selisih lebih bayar <strong>{money(summary.overpayment)}</strong></span></div>
          </section>
          <div className="dashboard-panels">
            <section className="card panel" aria-labelledby="branch-heading">
              <h2 id="branch-heading">Nilai mutasi per cabang</h2>
              {summary.byBranch.map(item => (
                <button type="button" className="branch-row" key={item.branch} aria-pressed={branch === item.branch} onClick={() => setBranch(branch === item.branch ? "" : item.branch)}>
                  <span>{item.branch}</span>
                  <AmountBar rows={rows.filter(row => row.branch === item.branch)} scale={largestBranch} label={item.branch} />
                  <strong>{money(item.total)}</strong>
                </button>
              ))}
            </section>
            <section className={"card panel " + (result.alerts.length ? "security" : "")} aria-labelledby="security-heading">
              <h2 id="security-heading">Peringatan keamanan</h2>
              {result.alerts.length ? <>
                {result.alerts.map(item => <div key={item.messageId} className="finding">
                  <strong>Pesan {item.messageId}</strong>
                  <ul>{item.findings.map(finding => <li key={finding}>{finding}</li>)}</ul>
                </div>)}
                <p className="muted">Nilai sensitif disembunyikan. Laporkan temuan ke penanggung jawab keamanan data.</p>
              </> : <p className="muted">Tidak ada temuan keamanan pada log yang diproses.</p>}
            </section>
          </div>
          <section className="card ledger" aria-labelledby="table-heading">
            <div className="toolbar">
              <div className="table-title"><h2 id="table-heading">Transaksi</h2><p className="muted" aria-live="polite">{visible.length} transaksi · {money(sum(visible))}</p></div>
              <input type="search" aria-label="Cari transaksi atau invoice" placeholder="Cari TRX atau invoice" value={search} onChange={event => setSearch(event.target.value)} />
              <select aria-label="Cabang" value={branch} onChange={event => setBranch(event.target.value)}>
                <option value="">Semua cabang</option>{summary.byBranch.map(item => <option key={item.branch}>{item.branch}</option>)}
              </select>
              <select aria-label="Status" value={status} onChange={event => setStatus(event.target.value as StatusFilter)}>
                <option value="">Semua status</option><option value="VALID">Valid</option><option value="ANOMALI">Anomali</option>
                <option value="Kebocoran dana">Risiko kebocoran dana</option><option value="Pelanggaran SOP">Pelanggaran SOP</option>
              </select>
            </div>
            {branchAnomalies.length > 0 && <div className="branch-actions actions">
              <strong>Tindak lanjut cabang {branch}</strong>
              {(Object.keys(channels) as Channel[]).map(channel => (
                <button key={channel} type="button" className="btn" onClick={() => setReview({ rows: branchAnomalies, channel })}>{channels[channel]} cabang</button>
              ))}
            </div>}
            <div className="table-scroll">
              <table>
                <thead><tr><th scope="col">Transaksi</th><th scope="col">Cabang</th><th scope="col" className="amount">Mutasi</th><th scope="col">Status</th><th scope="col">Temuan</th><th scope="col">Aksi</th></tr></thead>
                <tbody>
                  {visible.map(row => {
                    const action = row.status === "ANOMALI" ? "Tindak lanjut" : "Detail";
                    return <tr key={row.id}>
                      <td><button type="button" className="text-button" onClick={() => setReview({ rows: [row], transaction: row })}>{row.id}</button><small>{row.invoice} · {dateLabel(row.date)}</small></td>
                      <td>{row.branch}</td><td className="amount">{money(row.amount)}</td><td><StatusTag row={row} /></td>
                      <td>{row.reasons[0] || <span className="muted">Sesuai SOP</span>}
                        {row.reasons.length > 1 && <small>+{row.reasons.length - 1} temuan lain</small>}
                      </td>
                      <td><button type="button" className="text-button" aria-label={action + " " + row.id} onClick={() => setReview({ rows: [row], transaction: row })}>{action}</button></td>
                    </tr>;
                  })}
                  {!visible.length && <tr><td colSpan={6} className="empty">Tidak ada transaksi yang cocok. Ubah filter atau kata pencarian.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </>}
      </main>
      {review && <ReviewDrawer review={review} onClose={() => setReview(null)} />}
    </>
  );
}
