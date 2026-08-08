import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/use-session";
import { isAdminRole } from "@/lib/rbac";
import { getUserDetail, setUserStatus } from "@/lib/api/users";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  Shield,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  FileText,
  Ban,
  UserCheck,
  Trash2,
  History,
  User as UserIcon,
  BrainCircuit,
  Calendar,
  Clock,
  Laptop,
} from "lucide-react";
import { AiAnalysisDetails } from "@/components/admin/AiAnalysisDetails";

export const Route = createFileRoute("/_authenticated/admin/users/$userId")({
  component: UserDetailPage,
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

function UserDetailPage() {
  const { userId } = useParams({ from: "/_authenticated/admin/users/$userId" });
  const { session, loading: sessionLoading } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const isAdmin = !!session && isAdminRole(session.role);

  useEffect(() => {
    if (!sessionLoading && !isAdmin) {
      navigate({ to: "/dashboard", replace: true });
    }
  }, [sessionLoading, isAdmin, navigate]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    enabled: isAdmin && !!userId,
    queryKey: ["admin-user-detail", userId],
    queryFn: () => getUserDetail({ data: { id: userId } }),
  });

  const handleAction = async (action: string) => {
    let reason: string | undefined;
    if (action === "reject") {
      reason = notes.trim() || window.prompt("Rejection reason:") || undefined;
      if (!reason) {
        toast.error("A reason is required to reject");
        return;
      }
    }
    if (action === "request_more" && !notes.trim()) {
      toast.error("Notes are required to request more documents");
      return;
    }
    if (action === "suspend" && !notes.trim()) {
      toast.error("Notes are required to suspend");
      return;
    }
    if (action === "delete" && !window.confirm("Delete this user? This cannot be undone.")) {
      return;
    }
    setActionLoading(true);
    try {
      await setUserStatus({ data: { id: userId, action, reason: reason || notes || undefined } });
      toast.success("User status updated successfully");
      setNotes("");
      queryClient.invalidateQueries({ queryKey: ["admin-user-detail", userId] });
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setActionLoading(false);
    }
  };

  if (sessionLoading || !isAdmin) {
    return (
      <div className="grid min-h-[60vh] place-items-center text-muted-foreground">
        Checking access…
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="grid min-h-[60vh] place-items-center text-muted-foreground">
        Loading user details...
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="grid min-h-[60vh] place-items-center text-muted-foreground space-y-3 text-center">
        <p className="text-red-600 font-medium">
          {error instanceof Error ? error.message : "User not found."}
        </p>
        <Link to="/admin/users">
          <Button variant="outline">Back to Users</Button>
        </Link>
      </div>
    );
  }

  const { user, verification, timeline } = data;

  const approvedHistoryItem = verification?.statusHistory?.find(
    (h: { status: string }) => h.status === "Approved",
  );
  const approvalDate = approvedHistoryItem?.changedAt
    ? new Date(approvedHistoryItem.changedAt).toLocaleString()
    : user.accountStatus === "Approved" && verification?.updatedAt
      ? new Date(verification.updatedAt).toLocaleString()
      : "—";

  const lastLogin = user.lastActive ? new Date(user.lastActive).toLocaleString() : "—";
  const registrationDate = user.createdAt ? new Date(user.createdAt).toLocaleString() : "—";

  return (
    <div className="mx-auto max-w-7xl space-y-6" dir="ltr">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/admin/users">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div>
            <h1 className="font-display text-3xl font-bold text-primary">{user.fullName}</h1>
            <p className="text-sm text-muted-foreground">{user.email}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">{user.role}</span>
          <span className="rounded-full bg-primary/10 text-primary px-3 py-1 text-xs font-semibold">
            {user.accountStatus}
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left Column: Personal Info & Admin Actions */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="flex items-center gap-2 mb-4">
              <UserIcon className="h-5 w-5 text-[var(--gold)]" />
              <h2 className="font-display text-lg font-bold text-primary">Personal Information</h2>
            </div>
            <dl className="space-y-2 text-sm">
              <Row label="Full Name" value={user.fullName} />
              <Row label="Email" value={user.email} />
              <Row label="File Number" value={user.fileNumber || "—"} />
              <Row label="Region" value={user.region || user.governorate || "—"} />
              <Row label="Belt" value={user.belt || "—"} />
              <Row label="Referee Grade" value={user.refereeGrade || "—"} />
              <Row label="Account Status" value={user.accountStatus} />
              <Row label="Registration Date" value={registrationDate} />
              <Row label="Approval Date" value={approvalDate} />
              <Row label="Last Login" value={lastLogin} />
              <Row label="Provider" value={user.provider} />
              <Row label="Birth Date" value={user.birthDate || "—"} />
              <Row label="Card Season" value={user.cardSeason || "—"} />
              <Row label="Renewal Date" value={user.renewalDate || "—"} />
              <Row
                label="Rejection Reason"
                value={user.rejectionReason || "—"}
                highlight={!!user.rejectionReason}
              />
            </dl>
          </div>

          {/* Admin Management Actions */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <h2 className="font-display text-lg font-bold text-primary mb-4">Admin Decision</h2>
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="admin-notes">Notes / Reason</Label>
                <Input
                  id="admin-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Enter administrative decision notes..."
                />
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                {(user.accountStatus === "PendingAdminReview" ||
                  user.accountStatus === "NeedMoreDocuments" ||
                  user.accountStatus === "AIProcessing") && (
                  <>
                    <Button
                      onClick={() => handleAction("approve")}
                      disabled={actionLoading}
                      className="gap-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Approve
                    </Button>
                    <Button
                      onClick={() => handleAction("reject")}
                      disabled={actionLoading}
                      variant="destructive"
                      className="gap-1"
                    >
                      <XCircle className="h-4 w-4" /> Reject
                    </Button>
                    <Button
                      onClick={() => handleAction("request_more")}
                      disabled={actionLoading}
                      variant="outline"
                      className="gap-1 border-amber-500 text-amber-600 hover:bg-amber-50"
                    >
                      <FileText className="h-4 w-4" /> Request Re-upload
                    </Button>
                  </>
                )}
                {user.accountStatus === "Approved" && (
                  <Button
                    onClick={() => handleAction("suspend")}
                    disabled={actionLoading}
                    variant="destructive"
                    className="gap-1"
                  >
                    <Ban className="h-4 w-4" /> Suspend
                  </Button>
                )}
                {user.accountStatus === "Suspended" && (
                  <Button
                    onClick={() => handleAction("activate")}
                    disabled={actionLoading}
                    className="gap-1 bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    <UserCheck className="h-4 w-4" /> Activate
                  </Button>
                )}
                <Button
                  onClick={() => handleAction("delete")}
                  disabled={actionLoading}
                  variant="outline"
                  className="gap-1 text-red-600 border-red-200 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" /> Delete Account
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: AI Verification Report & Timeline */}
        <div className="lg:col-span-2 space-y-6">
          {/* Complete AI Verification Report */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <BrainCircuit className="h-5 w-5 text-[var(--gold)]" />
                <h2 className="font-display text-lg font-bold text-primary">Verification Details</h2>
              </div>
              {verification?.status && (
                <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold text-primary">
                  {verification.status}
                </span>
              )}
            </div>

            {verification ? (
              <AiAnalysisDetails verification={verification} />
            ) : (
              <p className="text-sm text-muted-foreground">No verification record submitted yet.</p>
            )}

            {/* Status History */}
            {verification?.statusHistory && verification.statusHistory.length > 0 && (
              <div className="mt-6 border-t border-border pt-4">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                  Verification Status History
                </h4>
                <div className="space-y-2">
                  {verification.statusHistory.map((h, i) => (
                    <div
                      key={i}
                      className="flex items-start justify-between rounded-lg border border-border bg-muted/30 p-3 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-primary">{h.status}</span>
                        {h.notes && <span className="ml-2 text-muted-foreground">— {h.notes}</span>}
                      </div>
                      <span className="text-muted-foreground">
                        {h.changedAt ? new Date(h.changedAt).toLocaleString() : ""}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Activity Timeline */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="flex items-center gap-2 mb-4">
              <History className="h-5 w-5 text-[var(--gold)]" />
              <h2 className="font-display text-lg font-bold text-primary">Audit Log Activity Timeline</h2>
            </div>
            {!timeline || timeline.length === 0 ? (
              <p className="text-sm text-muted-foreground">No audit activity recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {(timeline as AuditEntry[]).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-3"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                      <Clock className="h-4 w-4 text-[var(--gold)]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-primary">{entry.action}</span>
                        {entry.category && (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                            {entry.category}
                          </span>
                        )}
                        {entry.performedByRole && (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                            {entry.performedByRole}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{entry.description}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {new Date(entry.createdAt).toLocaleString()}
                        </span>
                        {entry.ipAddress && (
                          <span className="flex items-center gap-1">
                            <Laptop className="h-3 w-3" />
                            {entry.ipAddress}
                          </span>
                        )}
                        {[entry.browser, entry.operatingSystem, entry.device]
                          .filter(Boolean)
                          .join(" • ") && (
                          <span>
                            {[entry.browser, entry.operatingSystem, entry.device]
                              .filter(Boolean)
                              .join(" • ")}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={`text-right font-medium ${highlight ? "text-red-600" : "text-primary"}`}>
        {value}
      </dd>
    </div>
  );
}
