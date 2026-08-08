import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getCurrentUser, login as serverLogin, logout as serverLogout } from "@/lib/api/auth";

export interface Session {
  userId: string;
  email: string;
  fullName: string;
  role: "superadmin" | "admin" | "student" | "referee";
  emailVerified?: boolean;
  accountStatus?: string;
  accountActive?: boolean;
}

export function useSession() {
  const queryClient = useQueryClient();

  const { data: session = null, isLoading } = useQuery({
    queryKey: ["session"],
    queryFn: async () => {
      const result = await getCurrentUser();
      return result.user || null;
    },
    staleTime: 1000 * 60 * 5, // Cache user session for 5 minutes
    gcTime: 1000 * 60 * 30, // Keep cache in memory for 30 minutes
  });

  const signIn = async (email: string, password: string) => {
    const result = await serverLogin({ data: { email, password } });
    queryClient.setQueryData(["session"], result);
    queryClient.invalidateQueries({ queryKey: ["profile"] });
    return result;
  };

  const signOut = async () => {
    await serverLogout();
    queryClient.setQueryData(["session"], null);
    queryClient.clear(); // Clear all queries on logout to reset cache
  };

  const setSession = (s: Session | null) => {
    queryClient.setQueryData(["session"], s);
  };

  return {
    session,
    loading: isLoading,
    user: session,
    signIn,
    signOut,
    setSession,
  };
}
