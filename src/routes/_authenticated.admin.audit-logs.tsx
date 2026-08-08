import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/use-session";
import { isAdminRole, isSuperAdminRole } from "@/lib/rbac";
import { listAdminAuditLogs, exportAdminAuditLogs } from "@/lib/api/audit-logs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Shield, Search, RefreshCw, Download, ArrowLeft, Clock, Lock } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/audit-logs")({
  component: AuditLogsPage,
});

type AuditEntry = {
  id: string;
  userId?: string;
  performedBy?: string;
  performedByRole?: string;
  action: string;
  category?: string;
  description: string;
  requestId?: string;
  ipAddress?: string;
  browser?: string;
  operatingSystem?: string;
  device?: string;
  country?: string;
  createdAt: string;
};

const categoryColors: Record<string, string> = {
  authentication: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  verification: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-300",
  administration: "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300",
  user_action: "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300",
  system: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
};

function ClockWidget() {
  const [time, setTime] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 shadow-[var(--shadow-soft)]">
      <Clock className="h-5 w-5 text-[var(--gold)]" />
      <div className="flex flex-col">
        <span className="font-mono text-sm font-bold text-primary tracking-wider tabular-nums">
          {time.toLocaleTimeString("en-US", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: true,
          })}
        </span>
        <span className="text-[10px] text-muted-foreground leading-tight">
          {time.toLocaleDateString("en-US", {
            weekday: "short",
            year: "numeric",
            month: "short",
            day: "numeric",
          })}
        </span>
      </div>
    </div>
  );
}

function AuditLogsPage() {
  const { session, loading: sessionLoading } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [action, setAction] = useState("all");
  const [page, setPage] = useState(1);

  const isAdmin = !!session && isAdminRole(session.role);
  const isSuperAdmin = !!session && isSuperAdminRole(session.role);

  useEffect(() => {
    if (!sessionLoading && !isAdmin) {
      navigate({ to: "/dashboard", replace: true });
    }
  }, [sessionLoading, isAdmin, navigate]);

  const { data, isLoading, refetch } = useQuery({
    enabled: isAdmin,
    queryKey: ["audit-logs", category, action, search, page],
    queryFn: () =>
      listAdminAuditLogs({
        data: {
          category: category === "all" ? undefined : category,
          action: action === "all" ? undefined : action,
          search: search || undefined,
          page,
          limit: 50,
        },
      }),
  });

  const totalPages = data?.totalPages || 1;

  const handleExport = async () => {
    if (!isSuperAdmin) {
      toast.error("Only SuperAdmins can export audit logs");
      return;
    }
    try {
      const csv = await exportAdminAuditLogs();
      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audit-logs-${new Date().toISOString().split("T")[0]}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Audit logs exported");
    } catch {
      toast.error("Failed to export audit logs");
    }
  };

  if (sessionLoading || !isAdmin) {
    return (
      <div className="grid min-h-[60vh] place-items-center text-muted-foreground">
        Checking access…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6" dir="ltr">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/admin">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div>
            <h1 className="font-display text-3xl font-bold text-primary">Audit Logs</h1>
            <p className="text-sm text-muted-foreground">
              Immutable enterprise audit trail • append-only
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ClockWidget />
          <Button variant="outline" onClick={() => refetch()} className="gap-2">
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
          <Button
            variant="outline"
            onClick={handleExport}
            className="gap-2"
            disabled={!isSuperAdmin}
            title={isSuperAdmin ? "Export CSV" : "SuperAdmin only"}
          >
            {!isSuperAdmin ? <Lock className="h-4 w-4" /> : <Download className="h-4 w-4" />}
            Export CSV
          </Button>
        </div>
      </div>

      {!isSuperAdmin && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/20 dark:text-amber-300">
          <strong>SuperAdmin only:</strong> Audit log export is restricted to SuperAdmins. You can
          view logs but cannot export them.
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search description, action, category, user..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="all">All Categories</option>
          <option value="authentication">Authentication</option>
          <option value="verification">Verification</option>
          <option value="administration">Administration</option>
          <option value="user_action">User Action</option>
          <option value="system">System</option>
        </select>
        <select
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="all">All Actions</option>
          <option value="registration_started">Registration Started</option>
          <option value="email_verified">Email Verified</option>
          <option value="login_success">Login</option>
          <option value="admin_approved">Approved</option>
          <option value="admin_rejected">Rejected</option>
          <option value="admin_suspended">Suspended</option>
          <option value="admin_activated">Activated</option>
          <option value="admin_deleted_user">User Deleted</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
        {isLoading ? (
          <div className="p-6 text-center text-muted-foreground">Loading...</div>
        ) : data?.logs.length === 0 ? (
          <div className="p-6 text-center text-muted-foreground">No audit logs found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Timestamp</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Category</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Action</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Actor</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Role</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Description</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">IP</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Device</th>
                </tr>
              </thead>
              <tbody>
                {(data?.logs as AuditEntry[]).map((log) => (
                  <tr key={log.id} className="border-t border-border">
                    <td className="px-4 py-3 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          categoryColors[log.category || ""] || "bg-gray-100"
                        }`}
                      >
                        {log.category || "—"}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-medium">{log.action}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {log.performedBy ? (
                        <span className="font-mono text-xs">{log.performedBy.slice(0, 8)}</span>
                      ) : (
                        "system"
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{log.performedByRole || "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{log.description}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{log.ipAddress || "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {[log.browser, log.operatingSystem, log.device].filter(Boolean).join(" • ") ||
                        "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page === totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
