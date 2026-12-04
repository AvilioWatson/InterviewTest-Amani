"use client";

import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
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
const statusOptions = [
  { filter: "", label: "Semua" },
  { filter: "VALID", label: "Valid" },
  { filter: "ANOMALI", label: "Anomali" },
  { filter: "Kebocoran dana", label: "Kebocoran dana" },
  { filter: "Pelanggaran SOP", label: "Pelanggaran SOP" },
] as const;
const sortColumns = [
  { key: "id", label: "ID transaksi" },
  { key: "date", label: "Tanggal mutasi" },
  { key: "invoice", label: "Nomor invoice" },
  { key: "branch", label: "Cabang" },
  { key: "amount", label: "Mutasi" },
] as const;
type SortKey = typeof sortColumns[number]["key"];

const iconPaths = {
  total: "M3 7.5A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v9A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5zM3 9h18m-5 5h2",
  valid: "M12 3l7 3v5.2c0 4.4-2.9 8.1-7 9.8-4.1-1.7-7-5.4-7-9.8V6zM9 12l2 2 4-4",
  leakage: "M10.3 4.3 2.6 17.6A1.9 1.9 0 0 0 4.2 20.5h15.6a1.9 1.9 0 0 0 1.6-2.9L13.7 4.3a1.9 1.9 0 0 0-3.4 0zM12 9.5v4m0 3.5h.01",
  procedure: "M5 3h9l5 5v13H5zM14 3v6h5M9 12l6 6m0-6-6 6",
  upload: "M12 16V4m-5 5 5-5 5 5M4 20h16",
  download: "M12 4v12m-5-5 5 5 5-5M4 20h16",
  sample: "m12 3 1.9 4.9L19 9.8l-5.1 1.9L12 16.6l-1.9-4.9L5 9.8l5.1-1.9z",
  calendar: "M5 5h14a2 2 0 0 1 2 2v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a2 2 0 0 1 2-2zm3-2v4m8-4v4M3 10h18",
  search: "M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM16 16l4 4",
  close: "m6 6 12 12M18 6 6 18",
  copy: "M11 9h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM5 15V5a2 2 0 0 1 2-2h10",
};

function Icon({ name }: { name: keyof typeof iconPaths }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={iconPaths[name]} /></svg>;
}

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
  return <span className={"tag " + toneFor(row)}>{row.risk ?? (row.status === "VALID" ? "Valid" : "Anomali")}</span>;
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

function ReviewDrawer({ review, sources, onClose }: { review: Review; sources: NonNullable<Reconciliation["sourceMessages"]>; onClose: () => void }) {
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
          {transaction && <p className="eyebrow">Detail transaksi</p>}
          <h2 id="review-heading">{transaction ? transaction.id : "Tindak lanjut cabang " + branch}</h2>
        </div>
        <button type="button" className="btn icon-button" aria-label="Tutup" onClick={onClose}><Icon name="close" /></button>
      </div>
      {transaction ? <>
        <div className="drawer-meta"><StatusTag row={transaction} /><span className="mono muted">{transaction.invoice}</span></div>
        <dl className="facts">
          <div><dt>Cabang</dt><dd>{transaction.branch}</dd></div>
          <div><dt>Tanggal</dt><dd className="mono">{dateLabel(transaction.date)}</dd></div>
          <div><dt>Nominal</dt><dd className="mono">{money(transaction.amount)}</dd></div>
          <div><dt>Bukti pesan</dt><dd className="mono">{transaction.evidenceIds.join(", ") || "Tidak ada"}</dd></div>
        </dl>
        {transaction.reasons.length > 0 ? <>
          <h3 className="eyebrow section-title">Temuan</h3>
          <ul className={"reasons " + toneFor(transaction)}>
            {transaction.reasons.map(reason => <li key={reason}>{reason}</li>)}
          </ul>
        </> : <p className="ok-note"><Icon name="valid" />Sesuai SOP</p>}
        <section className="source-messages" aria-labelledby="source-heading">
          <h3 id="source-heading" className="eyebrow section-title">Pesan asli</h3>
          {sources.length ? sources.map((message, index) => (
            <figure key={message.id + "-" + index}>
              <figcaption>{message.id}</figcaption>
              <blockquote>{message.text ?? "Isi pesan disembunyikan karena memicu peringatan keamanan."}</blockquote>
            </figure>
          )) : <p className="muted">Log operasional tidak memuat pesan yang menyebut invoice <strong>{transaction.invoice}</strong>.</p>}
        </section>
        {transaction.status === "ANOMALI" && <section className="message-evidence" aria-labelledby="message-evidence-heading">
          <h3 id="message-evidence-heading" className="eyebrow section-title">Ringkasan pesan terkait</h3>
          {transaction.messageEvidence.length ? <ul className="message-evidence-list">
            {transaction.messageEvidence.map((message, index) => <li key={message.id + "-" + index}>
              <div className="message-evidence-meta">
                <strong className="mono">{message.id}</strong>
                {message.date && <time dateTime={message.date}>{dateLabel(message.date)}</time>}
              </div>
              {message.amount !== null && <p>Nominal di pesan <strong>{money(message.amount)}</strong></p>}
              {message.notes.map(note => <p key={note}>{note}</p>)}
            </li>)}
          </ul> : <p className="muted">Belum ada pesan terkait untuk invoice ini.</p>}
        </section>}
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
        <button type="button" className="btn primary block" disabled={!body.trim()} onClick={() => void copyDraft()}><Icon name="copy" />Salin draf</button>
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
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: "id", descending: false });
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);

  async function run(input?: { csv: string; log: string }) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/reconcile?include=source", input ? {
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
  const matching = rows.filter(row => (!branch || row.branch === branch) &&
    (row.id + " " + row.invoice).toLowerCase().includes(searchText));
  const visible = matching.filter(row => matchesStatus(row, status)).sort((left, right) => {
    const order = sort.key === "amount" ? left.amount - right.amount : left[sort.key].localeCompare(right[sort.key], "id", { numeric: true });
    return sort.descending ? -order : order;
  });
  const branchAnomalies = rows.filter(row => row.branch === branch && row.status === "ANOMALI");
  const period = periodFor(rows);
  const largestBranch = Math.max(1, ...(summary?.byBranch.map(item => item.total) ?? []));

  return (
    <>
      <header className="masthead">
        <div className="wrap header-content">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">N</span>
            <div><p className="eyebrow">PT Nusantara Niaga Sejahtera</p><h1>Rekonsiliasi Mutasi Bank</h1>
              {period && <p className="report-period">Periode mutasi · {period}</p>}
            </div>
          </div>
          <div className="actions">
            <button type="button" className="btn ghost" aria-controls="data-input" aria-expanded={inputOpen} onClick={() => setInputOpen(!inputOpen)}><Icon name="upload" />Unggah atau tempel data</button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => void run()}><Icon name="sample" />Data contoh</button>
            <button type="button" className="btn light" disabled={!result || busy} onClick={() => downloadCsv(rows)}><Icon name="download" />Unduh CSV</button>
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
              <button type="button" className="stat stat-total" aria-pressed={!status} onClick={() => setStatus("")}>
                <span className="stat-icon total"><Icon name="total" /></span>
                <span className="stat-body"><span>Total mutasi</span><strong>{money(summary.total)}</strong><small>{summary.count} transaksi</small></span>
              </button>
              {segments.map(segment => (
                <button type="button" className="stat" key={segment.filter} aria-pressed={status === segment.filter} onClick={() => setStatus(segment.filter)}>
                  <span className={"stat-icon " + segment.tone}><Icon name={segment.tone} /></span>
                  <span className="stat-body"><span>{segment.label}</span><strong>{money(summary[segment.summaryKey])}</strong>
                    <small>{rows.filter(row => matchesStatus(row, segment.filter)).length} transaksi</small>
                  </span>
                </button>
              ))}
            </div>
            <AmountBar rows={rows} scale={Math.max(1, summary.total)} label="Komposisi total mutasi" />
            <div className="summary-note">
              {segments.map(segment => <span key={segment.filter}><i className={"dot " + segment.tone} aria-hidden="true" />{segment.label} <strong>{summary.total ? Math.round(summary[segment.summaryKey] / summary.total * 100) : 0}%</strong></span>)}
              <span>Total anomali <strong>{money(summary.anomaly)}</strong></span>
            </div>
          </section>
          <div className="dashboard-panels">
            <section className="card panel" aria-labelledby="branch-heading">
              <div className="panel-heading">
                <div><h2 id="branch-heading">Nilai mutasi per cabang</h2><p className="muted">Komposisi status per cabang</p></div>
                <span className="hint">Klik untuk filter</span>
              </div>
              {summary.byBranch.map(item => (
                <button type="button" className="branch-row" key={item.branch} aria-pressed={branch === item.branch} onClick={() => setBranch(branch === item.branch ? "" : item.branch)}>
                  <span>{item.branch}</span>
                  <AmountBar rows={rows.filter(row => row.branch === item.branch)} scale={largestBranch} label={item.branch} />
                  <strong>{money(item.total)}</strong>
                </button>
              ))}
            </section>
            {result.alerts.length > 0 && <section className="card panel security" aria-labelledby="security-heading">
              <div className="panel-heading security-head">
                <span className="stat-icon leakage"><Icon name="valid" /></span>
                <div><h2 id="security-heading">Peringatan keamanan</h2><p>{result.alerts.length} pesan terindikasi memuat data sensitif atau upaya manipulasi hasil.</p></div>
              </div>
                {result.alerts.map(item => <div key={item.messageId} className="finding">
                  <strong className="evidence warning-id">Pesan {item.messageId}</strong>
                  <ul>{item.findings.map(finding => <li key={finding}>{finding}</li>)}</ul>
                </div>)}
                <p className="muted">Nilai sensitif disembunyikan. Laporkan temuan ke penanggung jawab keamanan data.</p>
            </section>}
          </div>
          <section className="card ledger" aria-labelledby="table-heading">
            <div className="toolbar">
              <h2 id="table-heading" className="table-title">Transaksi</h2>
            </div>
            <div className="ledger-filters">
              <div className="status-tabs" role="group" aria-label="Status">
                {statusOptions.map(option => (
                  <button type="button" key={option.label} aria-pressed={status === option.filter} onClick={() => setStatus(option.filter)}>
                    {option.label} <span>{matching.filter(row => matchesStatus(row, option.filter)).length}</span>
                  </button>
                ))}
              </div>
              <div className="actions filters">
                <label className="search"><Icon name="search" /><input type="search" aria-label="Cari transaksi atau invoice" placeholder="Cari TRX atau invoice" value={search} onChange={event => setSearch(event.target.value)} /></label>
                <select aria-label="Cabang" value={branch} onChange={event => setBranch(event.target.value)}>
                  <option value="">Semua cabang</option>{summary.byBranch.map(item => <option key={item.branch}>{item.branch}</option>)}
                </select>
              </div>
            </div>
            <div className="table-scroll">
              <table>
                <thead><tr>{sortColumns.map(column => <th scope="col" key={column.key}
                  aria-sort={sort.key === column.key ? (sort.descending ? "descending" : "ascending") : undefined}>
                  <button type="button" className="sort-button" onClick={() => setSort({ key: column.key, descending: sort.key === column.key && !sort.descending })}>
                    {column.label}{sort.key === column.key && <span aria-hidden="true">{sort.descending ? "↓" : "↑"}</span>}
                  </button>
                </th>)}<th scope="col">Status</th><th scope="col" className="findings">Temuan</th><th scope="col">Aksi</th></tr></thead>
                <tbody>
                  {visible.map(row => {
                    const isAnomaly = row.status === "ANOMALI";
                    const action = isAnomaly ? "Tindak lanjut" : "Detail";
                    const openReview = (event: MouseEvent) => {
                      event.stopPropagation();
                      setReview({ rows: [row], transaction: row });
                    };
                    return <tr key={row.id} className={isAnomaly ? "clickable-transaction" : undefined} onClick={isAnomaly ? openReview : undefined}>
                      <td className="transaction-ref"><button type="button" className="text-button" onClick={openReview}>{row.id}</button></td>
                      <td><time dateTime={row.date}>{dateLabel(row.date)}</time></td>
                      <td className="transaction-ref">{row.invoice}</td>
                      <td className="branch-name">{row.branch}</td>
                      <td className="amount">{money(row.amount)}</td>
                      <td><StatusTag row={row} /></td>
                      <td className="findings">
                        {row.reasons.length ? <div className="finding-preview">
                          <span>{row.reasons[0]}</span>
                          {row.reasons.length > 1 && <button type="button" className="review-link more-findings" onClick={openReview}>+{row.reasons.length - 1} temuan lain</button>}
                        </div> : <span className="muted">Sesuai SOP</span>}
                      </td>
                      <td><button type="button" className={isAnomaly ? "btn compact follow-up" : "review-link"} aria-label={action + " " + row.id} onClick={openReview}>{action}</button></td>
                    </tr>;
                  })}
                  {!visible.length && <tr><td colSpan={sortColumns.length + 3} className="empty">Tidak ada transaksi yang cocok. Ubah filter atau kata pencarian.</td></tr>}
                </tbody>
              </table>
            </div>
            {branchAnomalies.length > 0 && <div className="branch-actions actions">
              <strong>Tindak lanjut cabang {branch}</strong>
              {(Object.keys(channels) as Channel[]).map(channel => (
                <button key={channel} type="button" className="btn" onClick={() => setReview({ rows: branchAnomalies, channel })}>{channels[channel]} cabang</button>
              ))}
            </div>}
          </section>
        </>}
      </main>
      {review && <ReviewDrawer review={review} sources={result?.sourceMessages?.filter(message => review.transaction && message.invoices.includes(review.transaction.invoice)) ?? []} onClose={() => setReview(null)} />}
    </>
  );
}
