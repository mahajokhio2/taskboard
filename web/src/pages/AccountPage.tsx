import { useState, type FormEvent } from "react";
import { api, errorMessage } from "../api.ts";
import { useAuth, useCurrentUser } from "../auth.tsx";
import type { User } from "../types.ts";

export function AccountPage() {
  const { setUser } = useAuth();
  const user = useCurrentUser();
  const [profile, setProfile] = useState({ name: user.name, email: user.email });
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "" });
  const [message, setMessage] = useState({ text: "", error: false });

  const show = (text: string, error = false) => setMessage({ text, error });

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    try {
      setUser(await api.patch<User>("/auth/me", profile));
      show("Profile saved.");
    } catch (err) {
      show(errorMessage(err), true);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    try {
      await api.patch("/auth/me", passwords);
      setPasswords({ currentPassword: "", newPassword: "" });
      show("Password changed.");
    } catch (err) {
      show(errorMessage(err), true);
    }
  }

  async function deleteAccount() {
    const password = prompt("This deletes your account and every board you own. Enter your password to confirm.");
    if (!password) return;
    try {
      await api.delete("/auth/me", { password });
      setUser(null);
    } catch (err) {
      show(errorMessage(err), true);
    }
  }

  return (
    <main className="page narrow">
      <h1>Account</h1>
      {message.text && <p className={message.error ? "error" : "success"} role="status">{message.text}</p>}

      <form className="panel" onSubmit={saveProfile}>
        <h2>Profile</h2>
        <label>
          Name
          <input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} required />
        </label>
        <label>
          Email
          <input type="email" value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} required />
        </label>
        <button className="btn btn-primary">Save profile</button>
      </form>

      <form className="panel" onSubmit={changePassword}>
        <h2>Change password</h2>
        <label>
          Current password
          <input type="password" autoComplete="current-password" value={passwords.currentPassword} onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })} required />
        </label>
        <label>
          New password (8+ characters)
          <input type="password" autoComplete="new-password" minLength={8} value={passwords.newPassword} onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })} required />
        </label>
        <button className="btn btn-primary">Change password</button>
      </form>

      <section className="panel danger-zone">
        <h2>Delete account</h2>
        <p className="muted">Permanently deletes your account and the boards you own.</p>
        <button className="btn btn-danger" onClick={deleteAccount}>Delete my account</button>
      </section>
    </main>
  );
}
