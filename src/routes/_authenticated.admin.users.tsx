import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/use-session";
import { isAdminRole } from "@/lib/rbac";
import { listUsers, setUserStatus, getDashboardStats } from "@/lib/api/users";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  Shield,
  Search,
  RefreshCw,
  Eye,
  CheckCircle2,
  XCircle,
  FileText,
  Ban,
  UserCheck,
  Users,
  AlertTriangle,
  Trash2,
  MoreHorizontal,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/admin/users")({
  component: AdminUsersPage,
});

type UserItem = {
  id: string;
  fullName: string;
  email: string;
  role: string;
  provider: string;
  emailVerified: boolean;
  accountStatus: string;
  accountActive: boolean;
  governorate?: string;
  refereeGrade?: string;
  fileNumber?: string;
  belt?: string;
  region?: string;
  cardSeason?: string;
  rejectionReason?: string;
  createdAt: string;
  verification?: {
    status?: string;
    aiScore?: number;
    matchPercentage?: number;
    imageQuality?: number;
    forgeryRisk?: number;
    adminDecision?: string;
  };
};

const statusColors: Record<string, string> = {
  Draft: "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200",
  EmailVerified: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
  PendingDocuments: "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200",
  AIProcessing: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
  PendingAdminReview: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200",
  Approved: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200",
  Rejected: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
  NeedMoreDocuments: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200",
  Suspended: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200",
};

type ActionModalState = {
  open: boolean;
  user?: UserItem;
  action?: string;
  title?: string;
  requiresReason?: boolean;
  isDestructive?: boolean;
};

function AdminUsersPage() {
  const { session, loading: sessionLoading } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);

  const [modalState, setModalState] = useState<ActionModalState>({ open: false });
  const [reasonInput, setReasonInput] = useState("");
  const [actionSubmitting, setActionSubmitting] = useState(false);

  const isAdmin = !!session && isAdminRole(session.role);

  useEffect(() => {
    if (!sessionLoading && !isAdmin) {
      navigate({ to: "/dashboard", replace: true });
    }
  }, [sessionLoading, isAdmin, navigate]);

  const { data: stats } = useQuery({
    enabled: isAdmin,
    queryKey: ["admin-dashboard-stats"],
    refetchInterval: 15000,
    queryFn: getDashboardStats,
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    enabled: isAdmin,
    queryKey: ["admin-users", statusFilter, search, page, pageSize],
    queryFn: () =>
      listUsers({
        data: {
          status: statusFilter === "all" ? undefined : statusFilter,
          search: search || undefined,
          page,
          limit: pageSize,
        },
      }),
  });

  const totalPages = data?.totalPages || 1;

  const openActionModal = (user: UserItem, action: string) => {
    let title = "";
    let requiresReason = false;
    let isDestructive = false;

    switch (action) {
      case "approve":
        title = `Approve ${user.fullName}`;
        break;
      case "reject":
        title = `Reject ${user.fullName}`;
        requiresReason = true;
        isDestructive = true;
        break;
      case "request_more":
        title = `Request More Documents from ${user.fullName}`;
        requiresReason = true;
        break;
      case "suspend":
        title = `Suspend Account: ${user.fullName}`;
        requiresReason = true;
        isDestructive = true;
        break;
      case "activate":
        title = `Re-activate Account: ${user.fullName}`;
        break;
      case "delete":
        title = `Delete User: ${user.fullName}`;
        isDestructive = true;
        break;
    }

    setReasonInput("");
    setModalState({
      open: true,
      user,
      action,
      title,
      requiresReason,
      isDestructive,
    });
  };

  const handleExecuteModalAction = async () => {
    if (!modalState.user || !modalState.action) return;

    if (modalState.requiresReason && !reasonInput.trim()) {
      toast.error("Notes / Reason are required for this action.");
      return;
    }

    setActionSubmitting(true);
    try {
      await setUserStatus({
        data: {
          id: modalState.user.id,
          action: modalState.action,
          reason: reasonInput.trim() || undefined,
        },
      });
      toast.success("User status updated successfully");
      setModalState({ open: false });
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard-stats"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setActionSubmitting(false);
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
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Shield className="h-7 w-7 text-[var(--gold-foreground)]" />
          <div>
            <h1 className="font-display text-3xl font-bold text-primary">Users Management</h1>
            <p className="text-sm text-muted-foreground">
              Manage referee accounts, approvals, and verification status
            </p>
          </div>
        </div>
        <Button variant="outline" onClick={() => refetch()} className="gap-2">
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        <StatCard
          icon={<Users className="h-5 w-5" />}
          label="Total Users"
          value={stats?.totalUsers || 0}
        />
        <StatCard
          icon={<UserCheck className="h-5 w-5" />}
          label="Approved"
          value={stats?.approved || 0}
        />
        <StatCard
          icon={<AlertTriangle className="h-5 w-5" />}
          label="Pending Review"
          value={stats?.pendingReview || 0}
        />
        <StatCard
          icon={<Ban className="h-5 w-5" />}
          label="Suspended"
          value={stats?.suspended || 0}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by name, email, file number..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="PendingAdminReview">Pending Review</option>
          <option value="AIProcessing">AI Processing</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
          <option value="NeedMoreDocuments">Need More Documents</option>
          <option value="Suspended">Suspended</option>
          <option value="PendingDocuments">Pending Documents</option>
          <option value="EmailVerified">Email Verified</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
        {isLoading ? (
          <div className="p-12 text-center text-muted-foreground">
            <RefreshCw className="mx-auto h-6 w-6 animate-spin mb-2" />
            Loading users...
          </div>
        ) : isError ? (
          <div className="p-12 text-center text-red-600">
            Failed to load users: {error instanceof Error ? error.message : "Unknown error"}
          </div>
        ) : data?.users.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">
            No users match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Name</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Email</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">File #</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Role</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Account Status</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">AI Decision</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">AI Confidence</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Verification Status</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Region</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Grade</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Joined</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data?.users.map((u: UserItem) => {
                  const aiDecision =
                    u.verification?.adminDecision ||
                    (u.verification?.aiScore !== undefined
                      ? u.verification.aiScore >= 80
                        ? "PASS"
                        : u.verification.aiScore >= 50
                          ? "REVIEW"
                          : "FAIL"
                      : "—");

                  return (
                    <tr key={u.id} className="border-t border-border hover:bg-muted/30 transition">
                      <td className="px-4 py-3 font-medium whitespace-nowrap">{u.fullName}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{u.email}</td>
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-xs">
                        {u.fileNumber || "—"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            u.role === "admin" || u.role === "superadmin"
                              ? "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300"
                              : "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300"
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`rounded-full px-2 py-1 text-xs font-medium ${
                            statusColors[u.accountStatus] || "bg-gray-100"
                          }`}
                        >
                          {u.accountStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`font-semibold text-xs ${
                            aiDecision === "PASS" || aiDecision === "Approved"
                              ? "text-emerald-600"
                              : aiDecision === "REVIEW"
                                ? "text-amber-600"
                                : aiDecision === "FAIL" || aiDecision === "Rejected"
                                  ? "text-red-600"
                                  : "text-muted-foreground"
                          }`}
                        >
                          {aiDecision}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-mono text-xs">
                        {u.verification?.aiScore !== undefined
                          ? `${Math.round(u.verification.aiScore)}%`
                          : "—"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                        {u.verification?.status || "—"}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{u.region || u.governorate || "—"}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{u.refereeGrade || "—"}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-muted-foreground">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" title="Actions">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuItem asChild>
                              <Link to="/admin/users/$userId" params={{ userId: u.id }}>
                                <Eye className="mr-2 h-4 w-4" /> View Profile
                              </Link>
                            </DropdownMenuItem>

                            {(u.accountStatus === "PendingAdminReview" ||
                              u.accountStatus === "NeedMoreDocuments" ||
                              u.accountStatus === "AIProcessing") && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-emerald-600"
                                  onClick={() => openActionModal(u, "approve")}
                                >
                                  <CheckCircle2 className="mr-2 h-4 w-4" /> Approve
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className="text-red-600"
                                  onClick={() => openActionModal(u, "reject")}
                                >
                                  <XCircle className="mr-2 h-4 w-4" /> Reject
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className="text-amber-600"
                                  onClick={() => openActionModal(u, "request_more")}
                                >
                                  <FileText className="mr-2 h-4 w-4" /> Request Re-upload
                                </DropdownMenuItem>
                              </>
                            )}

                            {u.accountStatus === "Approved" && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-orange-600"
                                  onClick={() => openActionModal(u, "suspend")}
                                >
                                  <Ban className="mr-2 h-4 w-4" /> Suspend Account
                                </DropdownMenuItem>
                              </>
                            )}

                            {u.accountStatus === "Suspended" && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-blue-600"
                                  onClick={() => openActionModal(u, "activate")}
                                >
                                  <UserCheck className="mr-2 h-4 w-4" /> Activate Account
                                </DropdownMenuItem>
                              </>
                            )}

                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-red-600 focus:bg-red-50 focus:text-red-700 dark:focus:bg-red-950/30"
                              onClick={() => openActionModal(u, "delete")}
                            >
                              <Trash2 className="mr-2 h-4 w-4" /> Delete User
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })}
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

      {/* Action Dialog Modal */}
      <Dialog
        open={modalState.open}
        onOpenChange={(open) => {
          if (!open) setModalState({ open: false });
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{modalState.title}</DialogTitle>
            <DialogDescription>
              {modalState.action === "delete"
                ? "This action is permanent and cannot be undone. User records and verification requests will be permanently removed."
                : `Are you sure you want to perform this action for ${modalState.user?.fullName}?`}
            </DialogDescription>
          </DialogHeader>

          {modalState.requiresReason && (
            <div className="space-y-2 py-2">
              <Label htmlFor="action-reason">Reason / Notes</Label>
              <Input
                id="action-reason"
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                placeholder="Enter notes or reason for this decision..."
                autoFocus
              />
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setModalState({ open: false })}
              disabled={actionSubmitting}
            >
              Cancel
            </Button>
            <Button
              variant={modalState.isDestructive ? "destructive" : "default"}
              onClick={handleExecuteModalAction}
              disabled={actionSubmitting}
            >
              {actionSubmitting ? "Processing..." : "Confirm Action"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
      <div className="flex items-center gap-2 text-muted-foreground">
        {icon}
        <span className="text-sm">{label}</span>
      </div>
      <div className="mt-2 font-display text-3xl font-bold text-primary">{value}</div>
    </div>
  );
}
