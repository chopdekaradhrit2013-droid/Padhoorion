"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";

export interface User {
  id: string;
  username: string;
  email: string;
  grade: string;
  role: string;
  avatarUrl?: string | null;
  bio?: string | null;
  favouriteSubject?: string | null;
  favouriteSubjectPromptSeen?: boolean;
  isVerified: boolean;
  isBanned?: boolean;
  unreadNotificationsCount?: number;
  impersonatedBy?: string | null;
  banReason?: string | null;
  warningCount?: number;
  lastWarningReason?: string | null;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  refreshUser: async () => {},
  logout: async () => {},
  setUser: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  const refreshUser = async () => {
    try {
      const res = await fetch("/api/auth/me");
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  // Live active presence heartbeat so Admin "Active Users" reflects users currently on the site
  useEffect(() => {
    if (!user?.id) return;

    const pingHeartbeat = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      fetch("/api/auth/heartbeat", { method: "POST", keepalive: true }).catch(() => {});
    };

    pingHeartbeat();
    const interval = setInterval(pingHeartbeat, 45_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") pingHeartbeat();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [user?.id, pathname]);

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setUser(null);
      router.push("/login");
      router.refresh();
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, logout, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

