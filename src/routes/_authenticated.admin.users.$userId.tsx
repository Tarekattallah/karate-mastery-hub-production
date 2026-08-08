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
} from "lucide-react";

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

  const { data, isLoading, refetch } = useQuery({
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
      toast.success("User updated");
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

  if (!data) {
    return (
      <div className="grid min-h-[60vh] place-items-center text-muted-foreground">
        User not found.
      </div>
    );
  }

  const { user, verification, timeline } = data;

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
          <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">
            {user.accountStatus}
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Profile column */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="flex items-center gap-2 mb-4">
              <UserIcon className="h-5 w-5 text-[var(--gold)]" />
              <h2 className="font-display text-lg font-bold text-primary">Profile</h2>
            </div>
            <dl className="space-y-2 text-sm">
              <Row label="Name" value={user.fullName} />
              <Row label="Email" value={user.email} />
              <Row label="Role" value={user.role} />
              <Row label="Provider" value={user.provider} />
              <Row label="File Number" value={user.fileNumber || "—"} />
              <Row label="Birth Date" value={user.birthDate || "—"} />
              <Row label="Belt" value={user.belt || "—"} />
              <Row label="Referee Grade" value={user.refereeGrade || "—"} />
              <Row label="Region" value={user.region || "—"} />
              <Row label="Governorate" value={user.governorate || "—"} />
              <Row label="Card Season" value={user.cardSeason || "—"} />
              <Row label="Renewal Date" value={user.renewalDate || "—"} />
              <Row
                label="Rejection Reason"
                value={user.rejectionReason || "—"}
                highlight={!!user.rejectionReason}
              />
              <Row label="Last Active" value={user.lastActive || "—"} />
              <Row
                label="Joined"
                value={user.createdAt ? new Date(user.createdAt).toLocaleDateString() : "—"}
              />
            </dl>
          </div>

          {/* Admin actions */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <h2 className="font-display text-lg font-bold text-primary mb-4">Admin Actions</h2>
            <div className="space-y-2">
              <Label htmlFor="admin-notes">Notes / Reason</Label>
              <Input
                id="admin-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional notes for the action"
              />
              <div className="flex flex-wrap gap-2 pt-2">
                {user.accountStatus === "PendingAdminReview" && (
                  <>
                    <Button
                      onClick={() => handleAction("approve")}
                      disabled={actionLoading}
                      className="gap-1"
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
                      className="gap-1"
                    >
                      <FileText className="h-4 w-4" /> Request More Docs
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
                    className="gap-1"
                  >
                    <UserCheck className="h-4 w-4" /> Activate
                  </Button>
                )}
                <Button
                  onClick={() => handleAction("delete")}
                  disabled={actionLoading}
                  variant="outline"
                  className="gap-1 text-red-600"
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Verification column */}
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="flex items-center gap-2 mb-4">
              <BrainCircuit className="h-5 w-5 text-[var(--gold)]" />
              <h2 className="font-display text-lg font-bold text-primary">Verification</h2>
            </div>
            {!verification ? (
              <p className="text-sm text-muted-foreground">No verification request found.</p>
            ) : (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-border bg-muted/40 p-4">
                    <p className="text-xs text-muted-foreground">Status</p>
                    <p className="mt-1 font-semibold text-primary">{verification.status}</p>
                  </div>
                  <div className="rounded-xl border border-border bg-muted/40 p-4">
                    <p className="text-xs text-muted-foreground">AI Score</p>
                    <p className="mt-1 font-semibold text-primary">
                      {verification.aiScore !== undefined ? `${verification.aiScore}%` : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-muted/40 p-4">
                    <p className="text-xs text-muted-foreground">OCR Accuracy</p>
                    <p className="mt-1 font-semibold text-primary">
                      {verification.ocrAccuracy !== undefined
                        ? `${verification.ocrAccuracy}%`
                        : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-muted/40 p-4">
                    <p className="text-xs text-muted-foreground">Data Match</p>
                    <p className="mt-1 font-semibold text-primary">
                      {verification.matchPercentage !== undefined
                        ? `${verification.matchPercentage}%`
                        : "—"}
                    </p>
                  </div>
                </div>

                {verification.frontCardImage && (
                  <div>
                    <p className="text-xs text-muted-foreground">Front Card</p>
                    <img
                      src={verification.frontCardImage}
                      alt="Front card"
                      className="mt-1 max-h-48 rounded-lg border border-border"
                    />
                  </div>
                )}
                {verification.processedImage && (
                  <div>
                    <p className="text-xs text-muted-foreground">Corrected (AI) Card Image</p>
                    <img
                      src={verification.processedImage}
                      alt="Corrected card"
                      className="mt-1 max-h-48 rounded-lg border border-border"
                    />
                  </div>
                )}

                {verification.aiReport && (
                  <div className="rounded-xl border border-border p-4">
                    <p className="text-xs font-semibold text-muted-foreground mb-2">
                      AI Report & Field Comparison
                    </p>
                    <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
                      {JSON.stringify(verification.aiReport, null, 2)}
                    </pre>
                  </div>
                )}

                {verification.adminNotes && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/20">
                    <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                      Admin Notes
                    </p>
                    <p className="mt-1 text-sm text-primary">{verification.adminNotes}</p>
                  </div>
                )}

                {verification.statusHistory && verification.statusHistory.length > 0 && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-2">Status History</p>
                    <div className="space-y-2">
                      {verification.statusHistory.map((h, i) => (
                        <div
                          key={i}
                          className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 p-3 text-xs"
                        >
                          <span className="font-semibold text-primary">{h.status}</span>
                          <span className="text-muted-foreground">
                            {h.changedAt ? new Date(h.changedAt).toLocaleString() : ""}
                          </span>
                          {h.notes && <span className="text-muted-foreground">— {h.notes}</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Timeline */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
            <div className="flex items-center gap-2 mb-4">
              <History className="h-5 w-5 text-[var(--gold)]" />
              <h2 className="font-display text-lg font-bold text-primary">Activity Timeline</h2>
            </div>
            {!timeline || timeline.length === 0 ? (
              <p className="text-sm text-muted-foreground">No audit events recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {(timeline as AuditEntry[]).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-3"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                      {new Date(entry.createdAt).toLocaleDateString().slice(0, 2)}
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
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground/70">
                        <span>{new Date(entry.createdAt).toLocaleString()}</span>
                        {entry.ipAddress && <span>• {entry.ipAddress}</span>}
                        {entry.browser && <span>• {entry.browser}</span>}
                        {entry.operatingSystem && <span>• {entry.operatingSystem}</span>}
                        {entry.device && <span>• {entry.device}</span>}
                        {entry.country && <span>• {entry.country}</span>}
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
