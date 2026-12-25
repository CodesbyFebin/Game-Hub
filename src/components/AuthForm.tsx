"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type Mode = "login" | "register";

export default function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(mode === "login" ? "/api/auth/login" : "/api/auth/register", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "login" ? { email, password } : { name, email, password })
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(payload.error || "Something went wrong. Try again.");
        return;
      }
      router.push("/home");
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="authform" onSubmit={submit} noValidate>
      {mode === "register" && (
        <label className="authfield" htmlFor="auth-name">
          Display name
          <input id="auth-name" name="name" autoComplete="nickname" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
        </label>
      )}
      <label className="authfield" htmlFor="auth-email">
        Email
        <input id="auth-email" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} required />
      </label>
      <label className="authfield" htmlFor="auth-password">
        Password
        <input
          id="auth-password"
          name="password"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={mode === "register" ? 10 : undefined}
          maxLength={200}
          required
        />
      </label>
      {mode === "register" && <small className="muted">At least 10 characters, with a letter and a number.</small>}
      {error && <p className="autherr" role="alert">{error}</p>}
      <button className="primary" type="submit" disabled={busy}>
        {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
      </button>
      <p className="authswitch">
        {mode === "login" ? "New to GameHub? " : "Already have an account? "}
        <button type="button" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}>
          {mode === "login" ? "Create an account" : "Sign in instead"}
        </button>
      </p>
    </form>
  );
}
