import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { listActivityLogs, deleteActivityLog, clearAllActivityLogs } from "@/lib/api/activity-logs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  ArrowLeft,
  Trash2,
  UserPlus,
  UserCheck,
  UserX,
  LogIn,
  LogOut,
  ClipboardCheck,
  BookOpen,
  MessageSquare,
  AlertCircle,
  RefreshCw,
  Trash,
  Clock,
  ShieldCheck,
  ShieldAlert,
  FileText,
  Ban,
  Shield,
  Lock,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/activity-logs")({
  component: ActivityLogsPage,
});

const actionIcons: Record<string, React.ReactNode> = {
  login: <LogIn className="h-4 w-4 text-blue-500" />,
  logout: <LogOut className="h-4 w-4 text-orange-500" />,
  register: <UserPlus className="h-4 w-4 text-green-500" />,
  exam_attempt: <ClipboardCheck className="h-4 w-4 text-purple-500" />,
  exam_training: <BookOpen className="h-4 w-4 text-cyan-500" />,
  create_student: <UserPlus className="h-4 w-4 text-emerald-500" />,
  update_student: <UserCheck className="h-4 w-4 text-amber-500" />,
  delete_student: <UserX className="h-4 w-4 text-red-500" />,
  send_feedback: <MessageSquare className="h-4 w-4 text-violet-500" />,
  delete_log: <Trash2 className="h-4 w-4 text-red-500" />,
  verification_approve: <ShieldCheck className="h-4 w-4 text-emerald-600" />,
  verification_reject: <ShieldAlert className="h-4 w-4 text-red-600" />,
  verification_request_documents: <FileText className="h-4 w-4 text-amber-500" />,
  verification_suspend: <Ban className="h-4 w-4 text-orange-600" />,
  verification_reactivate: <Shield className="h-4 w-4 text-blue-500" />,
  other: <AlertCircle className="h-4 w-4 text-gray-500" />,
};

const actionLabels: Record<string, string> = {
  login: "Login",
  logout: "Logout",
  register: "Registration",
  exam_attempt: "Exam Attempt",
  exam_training: "Training",
  create_student: "Student Created",
  update_student: "Student Updated",
  delete_student: "Student Deleted",
  send_feedback: "Feedback Sent",
  delete_log: "Log Deleted",
  verification_approve: "Approved Verification",
  verification_reject: "Rejected Verification",
  verification_request_documents: "Requested Documents",
  verification_suspend: "Suspended Account",
  verification_reactivate: "Reactivated Account",
  other: "Other",
};

function getActionIcon(action: string) {
  return actionIcons[action] || actionIcons.other;
}

function getActionLabel(action: string) {
  return actionLabels[action] || action;
}

function ClockWidget() {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTime = (d: Date) => {
    return d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  };

  const formatDate = (d: Date) => {
    return d.toLocaleDateString("en-US", {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  return (
    <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-1.5 shadow-[var(--shadow-soft)]">
      <Clock className="h-4 w-4 text-[var(--gold)]" />
      <div className="flex flex-col leading-tight">
        <span className="font-mono text-xs font-bold text-primary tracking-wider tabular-nums">
          {formatTime(time)}
        </span>
        <span className="text-[9px] text-muted-foreground">{formatDate(time)}</span>
      </div>
    </div>
  );
}

function ActivityLogsPage() {
  const qc = useQueryClient();
  const [showClearDialog, setShowClearDialog] = useState(false);

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["activity-logs"],
    queryFn: async () => {
      const result = await listActivityLogs();
      return result as Array<{
        id: string;
        userId: string;
        userFullName: string;
        userEmail: string;
        userRole: string;
        action: string;
        details: string;
        created_at: string;
      }>;
    },
    refetchInterval: 10000,
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await deleteActivityLog({ data: { id } });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["activity-logs"] });
      toast.success("Log deleted");
    },
    onError: () => toast.error("Failed to delete log"),
  });

  const clearMutation = useMutation({
    mutationFn: async () => {
      await clearAllActivityLogs();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["activity-logs"] });
      setShowClearDialog(false);
      toast.success("All logs cleared");
    },
    onError: () => toast.error("Failed to clear logs"),
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6" dir="ltr">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/admin">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div>
            <h1 className="font-display text-2xl font-bold text-primary">Activity Logs</h1>
            <p className="text-sm text-muted-foreground">
              Track all account activity and user actions
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ClockWidget />
          <Button
            variant="outline"
            size="sm"
            onClick={() => qc.invalidateQueries({ queryKey: ["activity-logs"] })}
            className="gap-2"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <AlertDialog open={showClearDialog} onOpenChange={setShowClearDialog}>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm" className="gap-2">
                <Trash className="h-4 w-4" />
                Clear All
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Clear all activity logs?</AlertDialogTitle>
                <AlertDialogDescription>
                  This action cannot be undone. All activity logs will be permanently deleted.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => clearMutation.mutate()}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {clearMutation.isPending ? "Clearing..." : "Clear All"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20 text-muted-foreground">
          Loading logs...
        </div>
      ) : logs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <AlertCircle className="h-12 w-12 mb-4 opacity-30" />
          <p className="text-lg font-medium">No activity logs yet</p>
          <p className="text-sm">Logs will appear here as users interact with the platform.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {logs.map((log) => (
            <Card key={log.id} className="border-border shadow-[var(--shadow-soft)]">
              <CardContent className="p-4">
                <div className="flex items-start gap-4">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted">
                    {getActionIcon(log.action)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="secondary" className="text-xs font-medium">
                        {getActionLabel(log.action)}
                      </Badge>
                      <span className="text-sm font-semibold text-primary truncate">
                        {log.userFullName}
                      </span>
                      <span className="text-xs text-muted-foreground hidden sm:inline">
                        {log.userEmail}
                      </span>
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${
                          log.userRole === "admin"
                            ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/20 dark:text-amber-400"
                            : "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/20 dark:text-blue-400"
                        }`}
                      >
                        {log.userRole}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{log.details}</p>
                    <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground/60">
                      <span>
                        {new Date(log.created_at).toLocaleString("en-US", {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </span>
                      {log.action.startsWith("verification_") && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                          Audit • Read-only
                        </span>
                      )}
                    </div>
                  </div>
                  {log.action.startsWith("verification_") ? (
                    <span
                      className="shrink-0 rounded-lg bg-muted p-2 text-muted-foreground/40"
                      title="Audit logs cannot be deleted"
                    >
                      <Lock className="h-4 w-4" />
                    </span>
                  ) : (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0 text-muted-foreground hover:text-destructive"
                      onClick={() => deleteMutation.mutate(log.id)}
                      disabled={deleteMutation.isPending}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
