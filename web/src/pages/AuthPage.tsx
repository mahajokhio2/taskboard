import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, errorMessage } from "../api.ts";
import { useAuth } from "../auth.tsx";

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { login, register } = useAuth();
  const isLogin = mode === "login";
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Public settings from the server: is sign-up open, and should the demo login be shown?
  const [settings, setSettings] = useState({ allowRegistration: true, showDemoLogin: false });
  useEffect(() => {
    api.get<typeof settings>("/config").then(setSettings).catch(() => {});
  }, []);

  const update = (field: keyof typeof form) => (e: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [field]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (isLogin) await login(form.email, form.password);
      else await register(form.name, form.email, form.password);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <form className="auth-card" onSubmit={submit}>
        <h1>{isLogin ? "Sign in" : "Create your account"}</h1>
        {!isLogin && !settings.allowRegistration && (
          <p className="hint">Sign-up is closed on this site. Ask the owner to create an account for you.</p>
        )}
        {!isLogin && (
          <label>
            Name
            <input value={form.name} onChange={update("name")} required autoComplete="name" />
          </label>
        )}
        <label>
          Email
          <input type="email" value={form.email} onChange={update("email")} required autoComplete="email" />
        </label>
        <label>
          Password
          <input
            type="password"
            value={form.password}
            onChange={update("password")}
            required
            minLength={isLogin ? undefined : 8}
            autoComplete={isLogin ? "current-password" : "new-password"}
          />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Please wait…" : isLogin ? "Sign in" : "Sign up"}
        </button>
        {isLogin ? (
          <>
            <p className="muted">
              {settings.allowRegistration ? (
                <>
                  No account? <Link to="/register">Sign up</Link>
                </>
              ) : (
                "Accounts are by invitation only."
              )}
            </p>
            {settings.showDemoLogin && (
              <p className="hint">
                Demo account: <code>demo@taskboard.dev</code> / <code>demo1234</code>
              </p>
            )}
          </>
        ) : (
          <p className="muted">
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        )}
      </form>
    </main>
  );
}
