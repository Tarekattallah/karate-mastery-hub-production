import { useState, useEffect } from "react";
import { getCurrentUser, login as serverLogin, logout as serverLogout } from "@/lib/api/auth";

export interface Session {
  userId: string;
  email: string;
  fullName: string;
  role: "admin" | "student";
}

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function restore() {
      try {
        const result = await getCurrentUser();
        if (!cancelled) {
          if (result.user) {
            setSession(result.user);
          } else {
            setSession(null);
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.error("Failed to restore session:", err);
          setSession(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    restore();
    return () => { cancelled = true; };
  }, []);

  const signIn = async (email: string, password: string) => {
    const result = await serverLogin({ data: { email, password } });
    setSession(result);
    return result;
  };

  const signOut = async () => {
    await serverLogout();
    setSession(null);
  };

  return { session, loading, user: session, signIn, signOut, setSession };
}
