import { createFileRoute, Outlet, useNavigate, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/lib/use-session";
import { getCurrentUser } from "@/lib/api/auth";
import { AppShell } from "@/components/AppShell";
import { LanguageProvider } from "@/lib/language-provider";
import { isAdminRole } from "@/lib/rbac";
import type { Session } from "@/lib/use-session";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ context }) => {
    let session = context.queryClient.getQueryData<Session | null>(["session"]);

    if (session === undefined || session === null) {
      const result = await getCurrentUser();
      session = result.user || null;
      context.queryClient.setQueryData(["session"], session);
    }

    if (!session) {
      throw redirect({ to: "/auth" });
    }

    if (session.accountStatus !== "Approved" && !isAdminRole(session.role)) {
      // Non-approved users (pending docs / AI processing / pending review /
      // rejected / suspended) are sent to the verification page so they can see
      // their status or continue onboarding. Their account is NOT active.
      throw redirect({ to: "/verify-documents", replace: true });
    }

    return {
      serverUser: session,
    };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { serverUser } = Route.useRouteContext();
  const { session, setSession: setClientSession, loading, signOut } = useSession();
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [checkingRole, setCheckingRole] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  useEffect(() => {
    if (serverUser && !session) {
      setClientSession(serverUser);
    }
  }, [serverUser, session, setClientSession]);

  useEffect(() => {
    if (loading) return;
    if (!session) {
      navigate({ to: "/auth", replace: true });
    } else {
      setReady(true);
    }
  }, [session, loading, navigate]);

  useEffect(() => {
    if (!ready || !session) return;
    setIsAdmin(isAdminRole(session.role));
    setIsSuperAdmin(session.role === "superadmin");
    setCheckingRole(false);
  }, [ready, session]);

  const { data: profile } = useQuery({
    enabled: !!session,
    queryKey: ["profile", session?.userId],
    queryFn: async () => {
      const result = await getCurrentUser();
      return { full_name: result.user?.fullName, email: result.user?.email };
    },
  });

  if (!ready || checkingRole) {
    return (
      <div className="grid min-h-screen place-items-center text-muted-foreground">Loading...</div>
    );
  }

  const name = profile?.full_name || session?.fullName || "Referee";

  return (
    <LanguageProvider>
      <AppShell userName={name} isAdmin={isAdmin} isSuperAdmin={isSuperAdmin} onLogout={signOut}>
        <Outlet />
      </AppShell>
    </LanguageProvider>
  );
}
