"use client";
// FinanceClient — money figures, per-area summary, payment ledger and the
// approval queue for field submissions. Office-paper look.
import { useCallback, useEffect, useState } from "react";

type Pending = { id: string; serial: string; payerName: string; amount: number; receiptNo: string | null; receivedBy: string | null; receivedAt: string };
type Ledger = { id: string; serial: string; payerName: string; amount: number; status: string; receiptNo: string | null; receivedBy: string | null; receivedAt: string };

const ghs = (n: number) => "GH₵ " + Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function FinanceClient({ fullName, username, fullAdmin }: { fullName: string; username: string; fullAdmin: boolean }) {
  const [data, setData] = useState<null | {
    finance: string; tiles: { records: number; totalBilled: number; totalCollected: number; outstanding: number };
    byArea: { area: string; records: number; billed: number; collected: number; outstanding: number }[];
    pendingPayments: Pending[]; ledger: Ledger[]; canReview: boolean;
  }>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch("/api/finance");
    if (r.ok) setData(await r.json());
    else { setErr((await r.json().catch(() => ({}))).error || "Could not load the finance console"); setData(null); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const iv = setInterval(() => { load(); }, 20000); return () => clearInterval(iv); }, [load]);

  async function review(paymentId: string, decision: "approve" | "reject") {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/finance", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId, decision }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || "Could not do that"); return; }
      await load();
    } finally { setBusy(false); }
  }

  return (
    <main className="main" style={{ padding: "18px 16px 40px", background: "#f5f6f4", minHeight: "calc(100vh - 52px)" }}>
      <style>{`
        .fc-mast, .fc-card { background: #fff; border: 1px solid #d9dee3; }
        .fc-mast { border-left: 4px solid #14315c; padding: 16px 20px; margin-bottom: 16px; }
        .fc-mast h1 { font-size: 19px; color: #212b36; margin: 0; }
        .fc-mast p { font-size: 12.5px; color: #66707d; margin: 4px 0 0; }
        .fc-card { margin-bottom: 14px; }
        .fc-card .h { padding: 11px 16px; border-bottom: 1px solid #e6eaee; font-size: 12px; font-weight: 800; letter-spacing: 1.2px; color: #5b6774; }
        .fc-tiles { display: grid; grid-template-columns: repeat(4, 1fr); }
        @media (max-width: 720px) { .fc-tiles { grid-template-columns: 1fr 1fr; } }
        .fc-tile { padding: 16px 18px; border-right: 1px solid #eef1f4; }
        .fc-tile:last-child { border-right: 0; }
        .fc-tile small { font-size: 11px; font-weight: 700; letter-spacing: .8px; color: #75828f; }
        .fc-tile .n { font-size: 21px; font-weight: 800; color: #14315c; margin-top: 5px; }
        .fc-row { display: flex; justify-content: space-between; gap: 10px; padding: 10px 16px; border-bottom: 1px solid #eef1f4; font-size: 13px; flex-wrap: wrap; align-items: center; }
        .fc-row:last-child { border-bottom: 0; }
        .fc-btn { border: 1px solid #c3cad2; background: #fff; color: #14315c; font-size: 12px; font-weight: 700; padding: 7px 12px; cursor: pointer; }
        .fc-btn.primary { background: #14315c; border-color: #14315c; color: #fff; }
        .fc-btn.danger { color: #b0322a; }
        .fc-btn:disabled { opacity: .5; cursor: default; }
        .fc-tag { font-size: 10px; font-weight: 800; letter-spacing: .6px; padding: 2px 8px; }
        .t-amber { background: #fbf0dc; color: #906215; } .t-green { background: #e5f2e9; color: #1e6b41; } .t-red { background: #fdecec; color: #a12626; }
        .fc-err { background: #fdecec; border: 1px solid #f2c4c4; color: #a12626; padding: 10px 14px; font-size: 13px; margin-bottom: 12px; }
      `}</style>
      <div className="fc-mast">
        <h1>Finance console</h1>
        <p>{fullAdmin
          ? "All the money figures and approvals. You oversee the Finance department's work — the figures live here, not in the general register."
          : "You head the Finance department: approve what field officers submit (payments and record edits) and keep the figures."}</p>
      </div>
      {err && <div className="fc-err" style={{ borderRadius: 0 }}>{err}</div>}
      {data === null ? (
        <div style={{ color: "#66707d", fontSize: 13 }}>Loading…</div>
      ) : (
        <>
          <div className="fc-card">
            <div className="h">GRAND TOTALS</div>
            <div className="fc-tiles">
              <div className="fc-tile"><small>RECORDS</small><div className="n">{data.tiles.records.toLocaleString()}</div></div>
              <div className="fc-tile"><small>TOTAL BILLED</small><div className="n">{ghs(data.tiles.totalBilled)}</div></div>
              <div className="fc-tile"><small>TOTAL COLLECTED</small><div className="n">{ghs(data.tiles.totalCollected)}</div></div>
              <div className="fc-tile"><small>OUTSTANDING</small><div className="n">{ghs(data.tiles.outstanding)}</div></div>
            </div>
          </div>

          <div className="fc-card">
            <div className="h">PENDING PAYMENT APPROVALS ({data.pendingPayments.length})</div>
            {data.pendingPayments.length === 0 ? (
              <div className="fc-row" style={{ color: "#66707d" }}>Nothing waiting — field officers' payment entries appear here for your approval.</div>
            ) : data.pendingPayments.map((p) => (
              <div key={p.id} className="fc-row">
                <div>
                  <b>{ghs(p.amount)}</b> — {p.payerName} <span style={{ color: "#8a94a2" }}>({p.serial})</span>
                  <div style={{ color: "#8a94a2", fontSize: 12 }}>
                    by {p.receivedBy || "—"} · {new Date(p.receivedAt).toLocaleString()}{p.receiptNo ? " · receipt " + p.receiptNo : ""}
                  </div>
                </div>
                {data.canReview ? (
                  <div style={{ display: "flex", gap: 6 }}>
                    <button className="fc-btn primary" disabled={busy} onClick={() => review(p.id, "approve")}>Approve</button>
                    <button className="fc-btn danger" disabled={busy} onClick={() => { if (confirm(`Reject the GH₵ ${p.amount.toFixed(2)} entry by ${p.receivedBy}?`)) review(p.id, "reject"); }}>Reject</button>
                  </div>
                ) : <span className="fc-tag t-amber">VIEW ONLY</span>}
              </div>
            ))}
          </div>

          <div className="fc-card">
            <div className="h">PER-AREA MONEY SUMMARY</div>
            {data.byArea.length === 0 ? (
              <div className="fc-row" style={{ color: "#66707d" }}>No records yet.</div>
            ) : data.byArea.map((a) => (
              <div key={a.area} className="fc-row">
                <div><b>{a.area}</b><div style={{ color: "#8a94a2", fontSize: 12 }}>{a.records} records</div></div>
                <div style={{ textAlign: "right" }}>
                  <div>{ghs(a.billed)} billed · {ghs(a.collected)} collected</div>
                  <div style={{ color: a.outstanding > 0 ? "#906215" : "#1e6b41", fontSize: 12.5, fontWeight: 700 }}>{ghs(a.outstanding)} outstanding</div>
                </div>
              </div>
            ))}
          </div>

          <div className="fc-card">
            <div className="h">PAYMENT LEDGER (LAST {data.ledger.length})</div>
            {data.ledger.length === 0 ? (
              <div className="fc-row" style={{ color: "#66707d" }}>No payments yet.</div>
            ) : data.ledger.map((p) => (
              <div key={p.id} className="fc-row">
                <div><b>{ghs(p.amount)}</b> — {p.payerName} <span style={{ color: "#8a94a2" }}>({p.serial})</span>
                  <div style={{ color: "#8a94a2", fontSize: 12 }}>by {p.receivedBy || "—"} · {new Date(p.receivedAt).toLocaleString()}</div></div>
                <span className={"fc-tag " + (p.status === "APPROVED" ? "t-green" : p.status === "PENDING" ? "t-amber" : "t-red")}>{p.status}</span>
              </div>
            ))}
          </div>

          <p style={{ fontSize: 11.5, color: "#8a94a2", margin: "10px 2px 0" }}>
            {fullAdmin ? "Main administrator (" + username + ") — oversees the Finance department." : fullName + " (@" + username + ") — Finance department supervisor."}
            Field officers' submissions (record edits and payment entries) wait here for approval before they count.
          </p>
        </>
      )}
    </main>
  );
}
