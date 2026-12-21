import { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api.js";

const AuthContext = createContext(null);

/** Knows who is signed in. Checks the session once on page load. */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined); // undefined = still checking, null = signed out

  useEffect(() => {
    api.get("/auth/me").then(setUser).catch(() => setUser(null));
  }, []);

  const value = {
    user,
    setUser,
    login: async (email, password) => setUser(await api.post("/auth/login", { email, password })),
    register: async (name, email, password) => setUser(await api.post("/auth/register", { name, email, password })),
    logout: async () => {
      await api.post("/auth/logout");
      setUser(null);
    },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
