"use client";
// Login page — the only public page; everything else requires a session.
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [logo, setLogo] = useState<string | null>(null);
  const [tenantName, setTenantName] = useState("");

  useEffect(() => {
    fetch("/api/tenant/branding")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j) {
          setLogo(j.logoDataUrl ?? null);
          if (j.name) setTenantName(j.name);
        }
      })
      .catch(() => {});
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Login failed");
        return;
      }
      if (data.mustChangePassword) {
        router.replace("/first-password");
        return;
      }
      router.replace("/");
    } catch {
      setErr("Network error — try again");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo || "/logo.jpg"} alt="Institution logo" className="logo-lg" />
        <h1>CivicData</h1>
        <p>Data collection platform — sign in</p>

        {err && <div className="err">{err}</div>}

        <label className="fld">
          <span className="cap">Username</span>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            required
          />
        </label>

        <label className="fld">
          <span className="cap">Password</span>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              type={showPw ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              style={{ flex: 1 }}
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowPw((s) => !s)}
            >
              {showPw ? "Hide" : "Show"}
            </button>
          </div>
        </label>

        <div style={{ marginTop: 14, fontSize: 13, color: "var(--muted)" }}>
          Forgot your password?{" "}
          <a
            href="/forgot"
            style={{ color: "var(--blue)", fontWeight: 600 }}
          >
            Notify your administrator
          </a>
        </div>

        <div style={{ marginTop: 8, fontSize: 13, color: "var(--muted)" }}>
          New to CivicData?{" "}
          <a
            href="/signup"
            style={{ color: "var(--blue)", fontWeight: 600 }}
          >
            Request your workspace
          </a>
        </div>

        <button className="btn btn-primary" style={{ width: "100%", justifyContent: "center" }} disabled={busy}>
          {busy ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
}