"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Reconciliation } from "../lib/reconciliation/engine.ts";

const rupiah = new Intl.NumberFormat("id-ID");
const money = (value: number) => "Rp" + rupiah.format(value);
const branchList = ["Jakarta", "Bandung", "Surabaya", "Medan"];
type Transaction = Reconciliation["transactions"][number];

function draftFor(channel: string, branch: string, rows: Transaction[]) {
  const details = rows.map(row => "- " + row.invoice + " (" + row.id + ", " + money(row.amount) + "). " + row.reasons.join(" ")).join("\n");
  const subject = channel === "email" ? "Subjek: Tindak lanjut rekonsiliasi cabang " + branch + "\n\n" : "";
  return subject + "Halo Tim " + branch + ",\n\nMohon verifikasi transaksi berikut dan kirimkan bukti atau klarifikasi untuk masing-masing temuan.\n\n" + details + "\n\nTerima kasih,\nFinance NNS";
}

export default function Dashboard() {
  const [result, setResult] = useState<Reconciliation | null>(null);
  const [csv, setCsv] = useState("");
  const [log, setLog] = useState("");
  const [files, setFiles] = useState<{ csv?: File; log?: File }>({});
  const [branch, setBranch] = useState("");
  const [status, setStatus] = useState("");
  const [draft, setDraft] = useState<{ branch: string; body: string } | null>(null);
  const [notice, setNotice] = useState("");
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
      setDraft(null);
      setNotice("");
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

  function openDraft(channel: string, targetBranch: string, rows: Transaction[]) {
    setDraft({ branch: targetBranch, body: draftFor(channel, targetBranch, rows) });
    setNotice("");
  }

  async function copyDraft(body: string) {
    try {
      await navigator.clipboard.writeText(body);
      setNotice("Draf disalin.");
    } catch {
      setNotice("Pilih dan salin teks draf secara manual.");
    }
  }

  const visible = result?.transactions.filter(row => (!branch || row.branch === branch) && (!status || row.status === status)) ?? [];
  const summary = result?.summary;
  return (
    <main>
      <header className="top">
        <div><p className="company">NNS / Finance</p><h1>Rekonsiliasi mutasi</h1></div>
        <button disabled={busy} onClick={() => void run()}>Muat data contoh</button>
      </header>
      <details className="panel">
        <summary>Unggah atau tempel data mutasi dan log</summary>
        <form onSubmit={submit}>
          <div className="inputs">
            <div><label htmlFor="csv-file">Unggah CSV mutasi</label><input id="csv-file" type="file" accept=".csv,text/csv" onChange={event => setFiles(current => ({ ...current, csv: event.target.files?.[0] }))}/>
              <label htmlFor="csv-text">Atau tempel CSV</label><textarea id="csv-text" rows={4} value={csv} onChange={event => setCsv(event.target.value)} disabled={!!files.csv}/></div>
            <div><label htmlFor="log-file">Unggah log pesan</label><input id="log-file" type="file" accept=".txt,text/plain" onChange={event => setFiles(current => ({ ...current, log: event.target.files?.[0] }))}/>
              <label htmlFor="log-text">Atau tempel log pesan</label><textarea id="log-text" rows={4} value={log} onChange={event => setLog(event.target.value)} disabled={!!files.log}/></div>
          </div>
          <button className="primary" disabled={busy}>Proses rekonsiliasi</button>
        </form>
      </details>
      {busy && <p role="status">Memproses data…</p>}
      {error && <p className="alert" role="alert">{error}</p>}
      {summary && result && <>
        <section className="cards" aria-label="Ringkasan mutasi">
          <article><span>Total mutasi · {summary.count} transaksi</span><strong>{money(summary.total)}</strong></article>
          <article><span>Nilai valid</span><strong>{money(summary.valid)}</strong></article>
          <article><span>Nilai anomali</span><strong>{money(summary.anomaly)}</strong></article>
          <article><span>Risiko kebocoran dana</span><strong>{money(summary.leakage)}</strong><span>Selisih lebih bayar {money(summary.overpayment)}</span></article>
          <article><span>Risiko pelanggaran SOP</span><strong>{money(summary.procedure)}</strong></article>
        </section>
        <section className="panel">
          <h2>Mutasi per cabang</h2>
          <div className="branches">{summary.byBranch.map(item => <div key={item.branch}><span>{item.branch} · {item.count} transaksi</span><strong>{money(item.total)}</strong></div>)}</div>
        </section>
        {result.alerts.length > 0 && <section className="alert"><h2>Peringatan nonfinansial</h2><ul>{result.alerts.map((item, index) => <li key={index}>{item.messageId} · {item.findings.join(", ")}</li>)}</ul></section>}
        <section className="panel">
          <h2>Transaksi</h2>
          <div className="filters">
            <label>Cabang<select value={branch} onChange={event => setBranch(event.target.value)}><option value="">Semua cabang</option>{branchList.map(item => <option key={item}>{item}</option>)}</select></label>
            <label>Status<select value={status} onChange={event => setStatus(event.target.value)}><option value="">Semua status</option><option value="VALID">Valid</option><option value="ANOMALI">Anomali</option></select></label>
            {branch && result.transactions.some(row => row.branch === branch && row.status === "ANOMALI") &&
              <div className="actions">{["wa", "email"].map(channel =>
                <button key={channel} onClick={() => openDraft(channel, branch, result.transactions.filter(row => row.branch === branch && row.status === "ANOMALI"))}>
                  {channel === "wa" ? "WhatsApp cabang" : "Email cabang"}
                </button>)}</div>}
          </div>
          <div className="table-scroll"><table><thead><tr><th>Transaksi</th><th>Cabang</th><th>Mutasi</th><th>Status</th><th>Hasil pemeriksaan</th><th>Tindak lanjut</th></tr></thead>
            <tbody>{visible.map(row => <tr key={row.id}>
              <td><strong>{row.id}</strong><small>{row.invoice} · {row.date}</small></td><td>{row.branch}</td><td className="amount">{money(row.amount)}</td>
              <td><span className={row.status.toLowerCase()}>{row.status}</span></td>
              <td>{row.reasons.length ? <ul>{row.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul> : "Sesuai SOP"}
                {row.evidenceIds.length > 0 && <small>Bukti {row.evidenceIds.join(", ")}</small>}</td>
              <td>{row.status === "ANOMALI" && <div className="actions"><button onClick={() => openDraft("wa", row.branch, [row])}>WhatsApp</button><button onClick={() => openDraft("email", row.branch, [row])}>Email</button></div>}</td>
            </tr>)}</tbody></table></div>
          {!visible.length && <p>Tidak ada transaksi untuk filter ini.</p>}
        </section>
        {draft && <section className="panel" aria-labelledby="draft-heading">
          <h2 id="draft-heading">Draf tindak lanjut untuk cabang {draft.branch}</h2>
          <textarea aria-label="Draf tindak lanjut" rows={9} value={draft.body} onChange={event => {
            setDraft({ ...draft, body: event.target.value });
            setNotice("");
          }}/>
          <button className="primary" disabled={!draft.body.trim()} onClick={() => void copyDraft(draft.body)}>Salin draf</button> <button onClick={() => { setDraft(null); setNotice(""); }}>Tutup</button>
          {notice && <p role="status">{notice}</p>}
        </section>}
      </>}
    </main>
  );
}
