import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/lib/use-session";
import { isAdminRole, isSuperAdminRole } from "@/lib/rbac";
import { listAdminAuditLogs, exportAdminAuditLogs, getAuditLogById } from "@/lib/api/audit-logs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  Shield,
  Search,
  RefreshCw,
  Download,
  ArrowLeft,
  Clock,
  Lock,
  XCircle,
  Eye,
  Calendar,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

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
  userAgent?: string;
  browser?: string;
  operatingSystem?: string;
  device?: string;
  country?: string;
  beforeData?: Record<string, unknown>;
  afterData?: Record<string, unknown>;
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
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [action, setAction] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);

  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);

  const isAdmin = !!session && isAdminRole(session.role);
  const isSuperAdmin = !!session && isSuperAdminRole(session.role);

  useEffect(() => {
    if (!sessionLoading && !isAdmin) {
      navigate({ to: "/dashboard", replace: true });
    }
  }, [sessionLoading, isAdmin, navigate]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    enabled: isAdmin,
    queryKey: ["audit-logs", category, action, search, fromDate, toDate, page],
    queryFn: () =>
      listAdminAuditLogs({
        data: {
          category: category === "all" ? undefined : category,
          action: action === "all" ? undefined : action,
          search: search || undefined,
          from: fromDate || undefined,
          to: toDate || undefined,
          page,
          limit: 50,
        },
      }),
  });

  const { data: detailData, isLoading: detailLoading } = useQuery({
    enabled: isAdmin && !!selectedLogId,
    queryKey: ["audit-log-detail", selectedLogId],
    queryFn: () => getAuditLogById({ data: { id: selectedLogId! } }),
  });

  const totalPages = data?.totalPages || 1;

  const handleClearFilters = () => {
    setSearch("");
    setCategory("all");
    setAction("all");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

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
      toast.success("Audit logs exported successfully");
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
            title={isSuperAdmin ? "Export CSV" : "SuperAdmin access required"}
          >
            {!isSuperAdmin ? <Lock className="h-4 w-4" /> : <Download className="h-4 w-4" />}
            Export CSV
          </Button>
        </div>
      </div>

      {!isSuperAdmin && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/20 dark:text-amber-300">
          <strong>SuperAdmin RBAC:</strong> Audit log CSV export is restricted to SuperAdmins. You can view, search, and inspect logs.
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search user, email, file #, action, IP..."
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
          <option value="otp_sent">OTP Sent</option>
          <option value="otp_failed">OTP Failed</option>
          <option value="login_success">Login Success</option>
          <option value="login_failed">Login Failed</option>
          <option value="admin_approved">Admin Approved</option>
          <option value="admin_rejected">Admin Rejected</option>
          <option value="admin_suspended">Admin Suspended</option>
          <option value="admin_activated">Admin Activated</option>
          <option value="admin_deleted_user">Admin Deleted User</option>
        </select>

        {/* Date Range Inputs */}
        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            className="w-36 text-xs"
            title="From Date"
          />
          <span className="text-xs text-muted-foreground">to</span>
          <Input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(1);
            }}
            className="w-36 text-xs"
            title="To Date"
          />
        </div>

        {(search || category !== "all" || action !== "all" || fromDate || toDate) && (
          <Button variant="ghost" size="sm" onClick={handleClearFilters} className="gap-1 text-xs">
            <XCircle className="h-3.5 w-3.5" /> Clear Filters
          </Button>
        )}
      </div>

      {/* Audit Log Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
        {isLoading ? (
          <div className="p-12 text-center text-muted-foreground">
            <RefreshCw className="mx-auto h-6 w-6 animate-spin mb-2" />
            Loading audit logs...
          </div>
        ) : isError ? (
          <div className="p-12 text-center text-red-600">
            Failed to load audit logs: {error instanceof Error ? error.message : "Unknown error"}
          </div>
        ) : data?.logs.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">No audit log entries found.</div>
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
                  <th className="px-4 py-3 font-semibold whitespace-nowrap text-right">Details</th>
                </tr>
              </thead>
              <tbody>
                {(data?.logs as AuditEntry[]).map((log) => (
                  <tr key={log.id} className="border-t border-border hover:bg-muted/30 transition">
                    <td className="px-4 py-3 whitespace-nowrap text-xs">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          categoryColors[log.category || ""] || "bg-gray-100 text-gray-800"
                        }`}
                      >
                        {log.category || "—"}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-medium text-xs font-mono">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {log.performedBy ? (
                        <span className="font-mono text-xs" title={log.performedBy}>
                          {log.performedBy.slice(0, 8)}...
                        </span>
                      ) : (
                        <span className="text-muted-foreground text-xs italic">system</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs">{log.performedByRole || "—"}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground max-w-xs truncate">
                      {log.description}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-xs">{log.ipAddress || "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs">
                      {[log.browser, log.operatingSystem, log.device].filter(Boolean).join(" • ") ||
                        "—"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setSelectedLogId(log.id)}
                        title="View Log Details"
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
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

      {/* Log Details Modal */}
      <Dialog
        open={!!selectedLogId}
        onOpenChange={(open) => {
          if (!open) setSelectedLogId(null);
        }}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-display text-lg">
              <Shield className="h-5 w-5 text-[var(--gold)]" /> Audit Log Record Details
            </DialogTitle>
          </DialogHeader>

          {detailLoading ? (
            <div className="p-8 text-center text-muted-foreground">Loading details...</div>
          ) : detailData ? (
            <div className="space-y-4 text-xs">
              <div className="grid gap-3 sm:grid-cols-2 rounded-xl border border-border bg-muted/30 p-4">
                <div>
                  <span className="text-muted-foreground block">Log ID</span>
                  <span className="font-mono font-medium text-primary">{detailData.id}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block font-medium">Timestamp</span>
                  <span className="font-mono font-medium text-primary">
                    {new Date(detailData.createdAt).toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Action</span>
                  <span className="font-mono font-bold text-primary">{detailData.action}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Category</span>
                  <span className="font-semibold text-primary">{detailData.category}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Actor User ID</span>
                  <span className="font-mono text-primary">{detailData.performedBy || "System"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Actor Role</span>
                  <span className="font-semibold text-primary">{detailData.performedByRole}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Target User ID</span>
                  <span className="font-mono text-primary">{detailData.userId || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Request ID</span>
                  <span className="font-mono text-primary">{detailData.requestId || "—"}</span>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card p-4 space-y-1">
                <span className="text-muted-foreground block font-semibold">Description</span>
                <p className="text-sm text-primary">{detailData.description}</p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 rounded-xl border border-border bg-card p-4">
                <div>
                  <span className="text-muted-foreground block">IP Address</span>
                  <span className="font-mono text-primary">{detailData.ipAddress || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Country</span>
                  <span className="text-primary">{detailData.country || "—"}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Browser & OS</span>
                  <span className="text-primary">
                    {[detailData.browser, detailData.operatingSystem].filter(Boolean).join(" on ") || "—"}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Device Type</span>
                  <span className="text-primary">{detailData.device || "—"}</span>
                </div>
              </div>

              {detailData.beforeData && (
                <div className="space-y-1">
                  <span className="text-muted-foreground block font-semibold">Before Data Snapshot</span>
                  <pre className="max-h-44 overflow-auto rounded-lg border border-border bg-muted/40 p-3 font-mono text-[11px]">
                    {JSON.stringify(detailData.beforeData, null, 2)}
                  </pre>
                </div>
              )}

              {detailData.afterData && (
                <div className="space-y-1">
                  <span className="text-muted-foreground block font-semibold">After Data Snapshot</span>
                  <pre className="max-h-44 overflow-auto rounded-lg border border-border bg-muted/40 p-3 font-mono text-[11px]">
                    {JSON.stringify(detailData.afterData, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          ) : (
            <div className="p-4 text-center text-muted-foreground">Log details not found.</div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedLogId(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
