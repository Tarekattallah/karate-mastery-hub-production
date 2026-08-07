import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/use-session";
import {
  listVerificationRequests,
  approveVerification,
  rejectVerification,
  requestMoreDocuments,
  suspendAccount,
  reactivateAccount,
  exportVerificationCsv,
} from "@/lib/api/verification";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  Shield,
  Search,
  Filter,
  Download,
  Eye,
  CheckCircle2,
  XCircle,
  FileText,
  RefreshCw,
  UserCheck,
  UserX,
  AlertTriangle,
  Clock,
  BrainCircuit,
  Percent,
  Users,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/verification")({
  component: AdminVerificationCenter,
});

type StatusFilter =
  | "all"
  | "PendingDocuments"
  | "AIProcessing"
  | "PendingAdminReview"
  | "Approved"
  | "Rejected"
  | "NeedMoreDocuments"
  | "Suspended";
type SortField = "date" | "aiScore" | "name" | "fileNumber";

type VerificationRequestItem = {
  id: string;
  fullName: string;
  fileNumber?: string;
  birthDate?: string;
  belt?: string;
  refereeGrade?: string;
  region?: string;
  cardSeason?: string;
  renewalDate?: string;
  email: string;
  status: string;
  matchPercentage?: number;
  imageQuality?: number;
  forgeryRisk?: number;
  aiScore?: number;
  aiNotes?: string;
  adminDecision?: string;
  adminNotes?: string;
  frontCardImage?: string;
  backCardImage?: string;
  selfieImage?: string;
  ocrResult?: Record<string, unknown>;
  ocrAccuracy?: number;
  aiReport?: {
    overallDecision?: string;
    overallConfidence?: number;
    processingTimeMs?: number;
    validationPassed?: boolean;
    processingStage?: string;
    documentIntelligence?: {
      documentDetected?: boolean;
      multipleDocuments?: boolean;
      rotation?: number;
      perspectiveCorrected?: boolean;
      confidence?: number;
      rawOcrText?: string;
      croppedImage?: string | null;
    } | null;
    fields?: Record<
      string,
      { entered?: string; detected?: string; matched?: boolean; confidence?: number }
    >;
    warnings?: Array<{ code?: string; message?: string; field?: string | null }>;
    errors?: Array<{ code?: string; message?: string; field?: string | null }>;
  };
  processedImage?: string;
  statusHistory: Array<{ status: string; changedAt: string; changedBy?: string; notes?: string }>;
  createdAt: string;
  updatedAt: string;
};

function AdminVerificationCenter() {
  const { session } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortBy, setSortBy] = useState<SortField>("date");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [selectedRequest, setSelectedRequest] = useState<VerificationRequestItem | null>(null);
  const [adminNotes, setAdminNotes] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const { data: stats } = useQuery({
    queryKey: ["verification-stats"],
    refetchInterval: 10000,
    queryFn: async () => {
      const result = await listVerificationRequests({ data: { limit: 1000 } });
      const requests = result.requests as VerificationRequestItem[];
      return {
        pending: requests.filter(
          (r) => r.status === "PendingAdminReview" || r.status === "AIProcessing",
        ).length,
        approvedToday: requests.filter(
          (r) =>
            r.status === "Approved" &&
            new Date(r.updatedAt).toDateString() === new Date().toDateString(),
        ).length,
        rejectedToday: requests.filter(
          (r) =>
            r.status === "Rejected" &&
            new Date(r.updatedAt).toDateString() === new Date().toDateString(),
        ).length,
        needMore: requests.filter((r) => r.status === "NeedMoreDocuments").length,
        aiProcessing: requests.filter((r) => r.status === "AIProcessing").length,
        avgConfidence:
          requests.filter((r) => r.aiScore).length > 0
            ? Math.round(
                requests
                  .filter((r) => r.aiScore)
                  .reduce((sum: number, r) => sum + (r.aiScore || 0), 0) /
                  requests.filter((r) => r.aiScore).length,
              )
            : 0,
        total: requests.length,
      };
    },
  });

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["verification-requests", statusFilter, search, sortBy, sortOrder, page],
    refetchInterval: 5000,
    queryFn: async () => {
      return listVerificationRequests({
        data: {
          status: statusFilter === "all" ? undefined : statusFilter,
          search: search || undefined,
          sortBy,
          sortOrder,
          page,
          limit: 20,
        },
      });
    },
  });

  useEffect(() => {
    if (session && session.role !== "admin") {
      navigate({ to: "/dashboard", replace: true });
    }
  }, [session, navigate]);

  const handleApprove = async () => {
    if (!selectedRequest) return;
    setActionLoading(true);
    try {
      await approveVerification({ data: { id: selectedRequest.id, notes: adminNotes } });
      toast.success("Verification approved");
      setSelectedRequest(null);
      setAdminNotes("");
      queryClient.invalidateQueries({ queryKey: ["verification-requests"] });
      queryClient.invalidateQueries({ queryKey: ["verification-stats"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to approve");
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!selectedRequest || !adminNotes.trim()) {
      toast.error("Please provide a rejection reason");
      return;
    }
    setActionLoading(true);
    try {
      await rejectVerification({ data: { id: selectedRequest.id, reason: adminNotes } });
      toast.success("Verification rejected");
      setSelectedRequest(null);
      setAdminNotes("");
      queryClient.invalidateQueries({ queryKey: ["verification-requests"] });
      queryClient.invalidateQueries({ queryKey: ["verification-stats"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reject");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRequestMore = async () => {
    if (!selectedRequest || !adminNotes.trim()) {
      toast.error("Please provide notes");
      return;
    }
    setActionLoading(true);
    try {
      await requestMoreDocuments({ data: { id: selectedRequest.id, notes: adminNotes } });
      toast.success("Request sent for more documents");
      setSelectedRequest(null);
      setAdminNotes("");
      queryClient.invalidateQueries({ queryKey: ["verification-requests"] });
      queryClient.invalidateQueries({ queryKey: ["verification-stats"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setActionLoading(false);
    }
  };

  const handleSuspend = async () => {
    if (!selectedRequest) return;
    setActionLoading(true);
    try {
      await suspendAccount({ data: { id: selectedRequest.id, notes: adminNotes } });
      toast.success("Account suspended");
      setSelectedRequest(null);
      setAdminNotes("");
      queryClient.invalidateQueries({ queryKey: ["verification-requests"] });
      queryClient.invalidateQueries({ queryKey: ["verification-stats"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setActionLoading(false);
    }
  };

  const handleReactivate = async () => {
    if (!selectedRequest) return;
    setActionLoading(true);
    try {
      await reactivateAccount({ data: { id: selectedRequest.id, notes: adminNotes } });
      toast.success("Account reactivated");
      setSelectedRequest(null);
      setAdminNotes("");
      queryClient.invalidateQueries({ queryKey: ["verification-requests"] });
      queryClient.invalidateQueries({ queryKey: ["verification-stats"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setActionLoading(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = await exportVerificationCsv();
      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `verification-requests-${new Date().toISOString().split("T")[0]}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("CSV exported");
    } catch {
      toast.error("Failed to export CSV");
    }
  };

  const statusColors: Record<string, string> = {
    PendingDocuments: "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200",
    AIProcessing: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
    PendingAdminReview: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200",
    Approved: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200",
    Rejected: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
    NeedMoreDocuments: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200",
    Suspended: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200",
  };

  const totalPages = data?.totalPages || 1;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Shield className="h-7 w-7 text-[var(--gold-foreground)]" />
          <h1 className="font-display text-3xl font-bold text-primary">Verification Center</h1>
        </div>
        <Button variant="outline" onClick={() => refetch()} className="gap-2">
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
        <StatCard
          icon={<Clock className="h-5 w-5" />}
          label="Pending Review"
          value={stats?.pending || 0}
        />
        <StatCard
          icon={<BrainCircuit className="h-5 w-5" />}
          label="AI Processing"
          value={stats?.aiProcessing || 0}
        />
        <StatCard
          icon={<Percent className="h-5 w-5" />}
          label="Avg Confidence"
          value={stats?.avgConfidence || 0}
        />
        <StatCard
          icon={<UserCheck className="h-5 w-5" />}
          label="Approved Today"
          value={stats?.approvedToday || 0}
        />
        <StatCard
          icon={<UserX className="h-5 w-5" />}
          label="Rejected Today"
          value={stats?.rejectedToday || 0}
        />
        <StatCard
          icon={<AlertTriangle className="h-5 w-5" />}
          label="Need More Docs"
          value={stats?.needMore || 0}
        />
        <StatCard
          icon={<Users className="h-5 w-5" />}
          label="Total Referees"
          value={stats?.total || 0}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by name, file number, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="all">All Statuses</option>
          <option value="PendingDocuments">Pending Documents</option>
          <option value="AIProcessing">AI Processing</option>
          <option value="PendingAdminReview">Pending Review</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
          <option value="NeedMoreDocuments">Need More Documents</option>
          <option value="Suspended">Suspended</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortField)}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="date">Sort by Date</option>
          <option value="aiScore">Sort by AI Score</option>
          <option value="name">Sort by Name</option>
          <option value="fileNumber">Sort by File Number</option>
        </select>
        <Button variant="outline" onClick={handleExportCsv} className="gap-2">
          <Download className="h-4 w-4" /> Export CSV
        </Button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
        {isLoading ? (
          <div className="p-6 text-center text-muted-foreground">Loading...</div>
        ) : data?.requests.length === 0 ? (
          <div className="p-6 text-center text-muted-foreground">
            No verification requests found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Submission Date</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Current Status</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Full Name</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">File Number</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Email</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Birth Date</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Belt</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Referee Grade</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Region</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Card Season</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Renewal Date</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">AI Confidence</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">OCR Accuracy</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Data Match</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Image Quality</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Forgery Risk</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Admin Decision</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data?.requests.map((r: VerificationRequestItem) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="px-4 py-3 whitespace-nowrap">
                      {new Date(r.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-medium ${statusColors[r.status] || "bg-gray-100"}`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium whitespace-nowrap">{r.fullName}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{r.fileNumber || "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{r.email}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {r.birthDate ? new Date(r.birthDate).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{r.belt || "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{r.refereeGrade || "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{r.region || "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{r.cardSeason || "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {r.renewalDate ? new Date(r.renewalDate).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {r.aiScore !== undefined ? (
                        <span
                          className={`font-semibold ${r.aiScore >= 80 ? "text-emerald-600" : r.aiScore >= 50 ? "text-yellow-600" : "text-red-600"}`}
                        >
                          {r.aiScore}%
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {r.ocrAccuracy !== undefined
                        ? `${r.ocrAccuracy}%`
                        : r.aiReport?.documentIntelligence?.confidence !== undefined
                          ? `${r.aiReport.documentIntelligence.confidence}%`
                          : "—"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {r.matchPercentage !== undefined ? `${r.matchPercentage}%` : "—"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {r.imageQuality !== undefined ? `${r.imageQuality}%` : "—"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {r.forgeryRisk !== undefined ? `${r.forgeryRisk}%` : "—"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{r.adminDecision || "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            setSelectedRequest(r);
                            setAdminNotes(r.adminNotes || "");
                          }}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {r.status === "PendingAdminReview" && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setSelectedRequest(r);
                                setAdminNotes("");
                              }}
                              className="text-emerald-600"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setSelectedRequest(r);
                                setAdminNotes("");
                              }}
                              className="text-red-600"
                            >
                              <XCircle className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                      </div>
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

      {selectedRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-primary">Verification Details</h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setSelectedRequest(null);
                  setAdminNotes("");
                }}
              >
                <XCircle className="h-5 w-5" />
              </Button>
            </div>

            <div className="mt-6 grid gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <div>
                  <h3 className="font-semibold text-sm text-primary">Personal Information</h3>
                  <div className="mt-2 space-y-1 text-sm">
                    <p>
                      <span className="text-muted-foreground">Name:</span>{" "}
                      {selectedRequest.fullName}
                    </p>
                    <p>
                      <span className="text-muted-foreground">File Number:</span>{" "}
                      {selectedRequest.fileNumber || "—"}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Belt:</span>{" "}
                      {selectedRequest.belt || "—"}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Grade:</span>{" "}
                      {selectedRequest.refereeGrade || "—"}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Region:</span>{" "}
                      {selectedRequest.region || "—"}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Card Season:</span>{" "}
                      {selectedRequest.cardSeason || "—"}
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold text-sm text-primary">AI Report</h3>
                  <div className="mt-2 space-y-1 text-sm">
                    <p>
                      <span className="text-muted-foreground">AI Confidence:</span>{" "}
                      {selectedRequest.aiScore || "—"}%
                    </p>
                    <p>
                      <span className="text-muted-foreground">OCR Accuracy:</span>{" "}
                      {selectedRequest.ocrAccuracy !== undefined
                        ? `${selectedRequest.ocrAccuracy}%`
                        : selectedRequest.aiReport?.documentIntelligence?.confidence !== undefined
                          ? `${selectedRequest.aiReport.documentIntelligence.confidence}%`
                          : selectedRequest.ocrResult
                            ? "Yes"
                            : "No"}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Data Match:</span>{" "}
                      {selectedRequest.matchPercentage || "—"}%
                    </p>
                    <p>
                      <span className="text-muted-foreground">Image Quality:</span>{" "}
                      {selectedRequest.imageQuality || "—"}%
                    </p>
                    <p>
                      <span className="text-muted-foreground">Forgery Risk:</span>{" "}
                      {selectedRequest.forgeryRisk || "—"}%
                    </p>
                    <p>
                      <span className="text-muted-foreground">AI Notes:</span>{" "}
                      {selectedRequest.aiNotes || "—"}
                    </p>
                  </div>
                </div>

                {/* AI Detailed Report — corrected image + raw OCR + field comparison */}
                <AiAnalysisDetails request={selectedRequest} />
              </div>

              <div className="space-y-4">
                <div>
                  <h3 className="font-semibold text-sm text-primary">Uploaded Documents</h3>
                  <div className="mt-2 space-y-2">
                    {selectedRequest.frontCardImage && (
                      <div>
                        <p className="text-xs text-muted-foreground">Front Card</p>
                        <img
                          src={selectedRequest.frontCardImage}
                          alt="Front card"
                          className="mt-1 max-h-40 rounded-lg border border-border"
                        />
                      </div>
                    )}
                    {selectedRequest.backCardImage && (
                      <div>
                        <p className="text-xs text-muted-foreground">Back Card</p>
                        <img
                          src={selectedRequest.backCardImage}
                          alt="Back card"
                          className="mt-1 max-h-40 rounded-lg border border-border"
                        />
                      </div>
                    )}
                    {selectedRequest.selfieImage && (
                      <div>
                        <p className="text-xs text-muted-foreground">Selfie</p>
                        <img
                          src={selectedRequest.selfieImage}
                          alt="Selfie"
                          className="mt-1 max-h-40 rounded-lg border border-border"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {selectedRequest.status === "PendingAdminReview" && (
                  <div className="space-y-2">
                    <Label htmlFor="adminNotes">Admin Notes</Label>
                    <Input
                      id="adminNotes"
                      value={adminNotes}
                      onChange={(e) => setAdminNotes(e.target.value)}
                      placeholder="Add notes (required for reject/more docs)"
                    />
                    <div className="flex gap-2">
                      <Button
                        onClick={handleApprove}
                        disabled={actionLoading}
                        className="flex-1 gap-2"
                      >
                        <CheckCircle2 className="h-4 w-4" /> Approve
                      </Button>
                      <Button
                        onClick={handleReject}
                        disabled={actionLoading}
                        variant="destructive"
                        className="flex-1 gap-2"
                      >
                        <XCircle className="h-4 w-4" /> Reject
                      </Button>
                      <Button
                        onClick={handleRequestMore}
                        disabled={actionLoading}
                        variant="outline"
                        className="flex-1 gap-2"
                      >
                        <FileText className="h-4 w-4" /> Request More Docs
                      </Button>
                    </div>
                  </div>
                )}

                {selectedRequest.status === "Approved" && (
                  <div className="flex gap-2">
                    <Button
                      onClick={handleSuspend}
                      disabled={actionLoading}
                      variant="destructive"
                      className="gap-2"
                    >
                      <AlertTriangle className="h-4 w-4" /> Suspend
                    </Button>
                  </div>
                )}

                {selectedRequest.status === "Suspended" && (
                  <div className="flex gap-2">
                    <Button onClick={handleReactivate} disabled={actionLoading} className="gap-2">
                      <RefreshCw className="h-4 w-4" /> Reactivate
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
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

function AiAnalysisDetails({ request }: { request: VerificationRequestItem }) {
  const report = request.aiReport;
  if (!report) return null;

  const di = report.documentIntelligence;
  const correctedImage = request.processedImage || di?.croppedImage || "";
  const rawOcrText = di?.rawOcrText || "";
  const fields = report.fields ? Object.entries(report.fields) : [];
  const errors = report.errors || [];
  const warnings = report.warnings || [];

  return (
    <div>
      <h3 className="font-semibold text-sm text-primary">AI Analysis Details</h3>
      {correctedImage && (
        <div className="mt-2">
          <p className="text-xs text-muted-foreground">Corrected Card Image</p>
          <img
            src={correctedImage}
            alt="Corrected card"
            className="mt-1 max-h-40 rounded-lg border border-border"
          />
        </div>
      )}

      {rawOcrText && (
        <div className="mt-2">
          <p className="text-xs text-muted-foreground">Raw OCR Text</p>
          <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
            {rawOcrText}
          </pre>
        </div>
      )}

      {fields.length > 0 && (
        <div className="mt-2">
          <p className="text-xs text-muted-foreground">Field Comparison</p>
          <div className="mt-1 overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-semibold">Field</th>
                  <th className="px-3 py-2 font-semibold">Entered</th>
                  <th className="px-3 py-2 font-semibold">Detected</th>
                  <th className="px-3 py-2 font-semibold">Match</th>
                  <th className="px-3 py-2 font-semibold">Confidence</th>
                </tr>
              </thead>
              <tbody>
                {fields.map(([key, field]) => (
                  <tr key={key} className="border-t border-border">
                    <td className="px-3 py-2 font-medium">{key}</td>
                    <td className="px-3 py-2">{field.entered || "—"}</td>
                    <td className="px-3 py-2">{field.detected || "—"}</td>
                    <td className="px-3 py-2">
                      {field.matched ? (
                        <span className="text-emerald-600">✓</span>
                      ) : (
                        <span className="text-red-500">✗</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {field.confidence !== undefined ? `${field.confidence}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {errors.length > 0 && (
        <div className="mt-2 space-y-1">
          <p className="text-xs font-semibold text-red-600">AI Errors</p>
          {errors.map((err, i) => (
            <p key={i} className="text-xs text-red-600">
              • {err.message}
            </p>
          ))}
        </div>
      )}
      {warnings.length > 0 && (
        <div className="mt-2 space-y-1">
          <p className="text-xs font-semibold text-amber-600">AI Warnings</p>
          {warnings.map((w, i) => (
            <p key={i} className="text-xs text-amber-600">
              • {w.message}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
