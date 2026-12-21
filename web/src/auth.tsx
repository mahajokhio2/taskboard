import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./api.ts";
import type { User } from "./types.ts";

interface AuthState {
  user: User | null | undefined; // undefined = still checking, null = signed out
  setUser: (user: User | null) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/** Knows who is signed in. Checks the session once on page load. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    api.get<User>("/auth/me").then(setUser).catch(() => setUser(null));
  }, []);

  const value: AuthState = {
    user,
    setUser,
    login: async (email, password) => setUser(await api.post<User>("/auth/login", { email, password })),
    register: async (name, email, password) => setUser(await api.post<User>("/auth/register", { name, email, password })),
    logout: async () => {
      await api.post("/auth/logout");
      setUser(null);
    },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

/** For pages that only render when signed in: returns the user, never null. */
export function useCurrentUser(): User {
  const { user } = useAuth();
  if (!user) throw new Error("No signed-in user");
  return user;
}
