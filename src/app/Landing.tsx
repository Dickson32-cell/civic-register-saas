"use client";
// Landing — what a visitor sees on the platform root before any account exists.
// Collect free; the paid services list is right there so companies know what
// unlocks later. Sign-in is a quiet button, not a wall.
// PRIVACY LAW: the landing is product-only — no institution names or logos of
// customers appear here; their interfaces live behind their logins.
// Landing is a pure server-friendly component — no hooks; the react import is removed.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const LSTYLE = `
@media (max-width: 639px) {
  html, body { overflow-x: hidden; }
  .l-main { padding: 26px 18px !important; width: 100% !important; max-width: 100% !important; }
  .l-head { padding: 12px 16px !important; width: 100% !important; max-width: 100% !important; }
  .l-head a { padding: 9px 14px !important; font-size: 13px !important; white-space: nowrap; }
  .l-h1 { font-size: 23px !important; }
  .l-cta-btn { width: 100%; justify-content: center; text-align: center; min-height: 48px; }
}
`;

const PAID = [
  ["More staff seats", "Free plan holds 2 staff. Add seats when your team grows."],
  ["Your logo & branding", "Your logo in the register, on the sign-in page and on your bills."],
  ["Bill designer", "Edit the text and logo on your printable bills."],
  ["Full services", "Bills, approval workflows and everything a working office needs."],
];

export default function Landing() {
  return (
    <div style={{ minHeight: "100vh", background: "var(--navy)", color: "#fff", display: "flex", flexDirection: "column" }}>
      <style>{LSTYLE}</style>
      <header style={{ padding: "14px 18px", width: "100%", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "space-between" }} className="l-head">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.jpg" alt="CivicData logo" style={{ width: 40, height: 40, borderRadius: 8, background: "#fff" }} />
          <div>
            <div style={{ fontWeight: 800, fontSize: 18 }}>CivicData</div>
            <div style={{ fontSize: 11, opacity: 0.75, letterSpacing: 1 }}>DATA COLLECTION PLATFORM</div>
          </div>
        </div>
        <a href="/login" style={{ color: "#fff", border: "1px solid rgba(255,255,255,0.4)", borderRadius: 8, padding: "8px 16px", fontSize: 14, textDecoration: "none" }}>
          Sign in
        </a>
      </header>

      <main style={{ maxWidth: 780, width: "100%", boxSizing: "border-box", margin: "0 auto", padding: "34px 20px", flex: 1 }} className="l-main">
        <h1 style={{ fontSize: 30, lineHeight: 1.25, marginBottom: 10 }} className="l-h1">
          Collect data the way the big assemblies do — free.
        </h1>
        <p style={{ fontSize: 15.5, opacity: 0.9, maxWidth: 640, lineHeight: 1.6 }}>
          CivicData runs the register engine that government field offices have trusted for two
          years: people and premises are recorded with serials that can never collide or repeat,
          every change is audited, and officers can work from any phone even with weak network —
          the same way environmental health, revenue and complaint desks already work.
        </p>

        <div style={{ display: "flex", gap: 12, margin: "22px 0 30px", flexWrap: "wrap" }} className="l-cta-row">
          <a href="/signup" className="btn btn-primary l-cta-btn" style={{ background: "#fff", color: "var(--navy)", padding: "12px 22px", fontSize: 15, textDecoration: "none", borderRadius: 8 }}>
            Start collecting data — free
          </a>
          <a href="/login" style={{ alignSelf: "center", fontSize: 14, color: "#fff", opacity: 0.8 }}>
            Already have an account? Sign in
          </a>
        </div>

        <div style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.15)", borderRadius: 12, padding: "18px 20px" }}>
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 12 }}>
            Data collection is free forever. Extra services open after payment, agreed directly with the platform team:
          </div>
          <div style={{ display: "grid", gap: 10 }}>
            {PAID.map(([t, d]) => (
              <div key={t} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                <span style={{ minWidth: 8, height: 8, borderRadius: 8, background: "#3e7bfa", marginTop: 6 }} />
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{t}</div>
                  <div style={{ fontSize: 12.5, opacity: 0.75 }}>{d}</div>
                </div>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 12, opacity: 0.65, marginTop: 12 }}>
            Money is never held inside the system — you agree the price with the platform team directly and pay by Mobile Money or bank. Every company&apos;s data stays in its own private workspace.
          </div>
        </div>

        <div style={{ marginTop: 18, fontSize: 13.5 }}>
          <a href="/toolkit" style={{ color: "#fff", opacity: 0.85, textDecoration: "underline" }}>
            See the field toolkit: the forms, tools and equipment this system mirrors
          </a>
        </div>
      </main>

      <footer style={{ padding: "16px 20px", width: "100%", boxSizing: "border-box", fontSize: 12, opacity: 0.6, display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "space-between" }}>
        <span>Powered by CivicData — records only, never custody. Your data is visible only through your own logins.</span>
        <span style={{ display: "flex", gap: 14 }}>
          <a href="/privacy" style={{ color: "#fff" }}>Privacy</a>
          <a href="/terms" style={{ color: "#fff" }}>Terms of Service</a>
          <a href="/toolkit" style={{ color: "#fff" }}>Field toolkit</a>
        </span>
      </footer>
    </div>
  );
}
