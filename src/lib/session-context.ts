import { createContext, useContext } from "react";

export interface Session {
  userId: string;
  email: string;
  fullName: string;
  role: "admin" | "student";
}

export const SessionContext = createContext<Session | null>(null);

export function useSession() {
  return useContext(SessionContext);
}
