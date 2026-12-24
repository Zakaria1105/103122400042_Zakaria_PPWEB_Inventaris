import { useState } from "react";
import type { FormEvent } from "react";
import { api } from "./api";
import "./auth.css";

interface AuthPageProps {
  notice?: string;
  onSuccess: (token: string, email: string) => void;
}

export function AuthPage({ notice, onSuccess }: AuthPageProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const alertMessage = error || notice;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res =
        mode === "login"
          ? await api.login(email, password)
          : await api.register(email, password);
      onSuccess(res.accessToken, res.user.email);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }

  function toggleMode() {
    setMode((prev) => (prev === "login" ? "register" : "login"));
    setError("");
  }

  return (
    <div className="auth-wrap">
      <h1>Inventaris Toko</h1>

      <section className="card">
        <h2>{mode === "login" ? "Masuk" : "Daftar Akun"}</h2>

        {alertMessage && (
          <div className="error" role="alert">
            <span>{alertMessage}</span>
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <label>
            Password
            <input
              type="password"
              required
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          <button type="submit" disabled={loading}>
            {loading
              ? "Memproses..."
              : mode === "login"
                ? "Masuk"
                : "Daftar Akun"}
          </button>
        </form>

        <p className="muted">
          {mode === "login" ? (
            <>
              Belum punya akun?{" "}
              <button
                type="button"
                className="link-button"
                onClick={toggleMode}
              >
                Daftar akun
              </button>
            </>
          ) : (
            <>
              Sudah punya akun?{" "}
              <button
                type="button"
                className="link-button"
                onClick={toggleMode}
              >
                Masuk
              </button>
            </>
          )}
        </p>
      </section>
    </div>
  );
}
