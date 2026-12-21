import type { ReactNode } from "react";
import { Link, Navigate, Route, Routes, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "./auth.tsx";
import { AuthPage } from "./pages/AuthPage.tsx";
import { BoardsPage } from "./pages/BoardsPage.tsx";
import { BoardPage } from "./pages/BoardPage.tsx";
import { AccountPage } from "./pages/AccountPage.tsx";

function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  return (
    <header className="topbar">
      <Link to="/" className="brand">
        <img src="/favicon.svg" alt="" width="28" height="28" /> <span className="brand-name">Taskboard</span>
      </Link>
      {user && (
        <nav className="topbar-nav">
          {/* Searches board titles. Typing sends you to the boards page with ?q=... */}
          <input
            type="search"
            className="topbar-search"
            placeholder="Search boards"
            aria-label="Search boards"
            value={params.get("q") ?? ""}
            onChange={(e) => navigate(e.target.value ? `/?q=${encodeURIComponent(e.target.value)}` : "/", { replace: true })}
          />
          <Link to="/account" className="avatar" title={`${user.name} (account settings)`}>
            {initials(user.name)}
          </Link>
          <button className="btn btn-ghost on-dark topbar-signout" onClick={logout}>
            Sign out
          </button>
        </nav>
      )}
    </header>
  );
}

export function initials(name = ""): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user === undefined) return <p className="page-message">Loading…</p>;
  return user ? children : <Navigate to="/login" replace />;
}

export function App() {
  const { user } = useAuth();
  return (
    <div className="app">
      <Header />
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" /> : <AuthPage mode="login" />} />
        <Route path="/register" element={user ? <Navigate to="/" /> : <AuthPage mode="register" />} />
        <Route path="/" element={<RequireAuth><BoardsPage /></RequireAuth>} />
        <Route path="/boards/:boardId" element={<RequireAuth><BoardPage /></RequireAuth>} />
        <Route path="/account" element={<RequireAuth><AccountPage /></RequireAuth>} />
        <Route path="*" element={<p className="page-message">Page not found. <Link to="/">Go to your boards</Link></p>} />
      </Routes>
    </div>
  );
}
