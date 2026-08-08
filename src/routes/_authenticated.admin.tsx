import {
  createFileRoute,
  redirect,
  Link,
  useNavigate,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession, type Session } from "@/lib/use-session";
import { isAdminRole } from "@/lib/rbac";
import { getCurrentUser } from "@/lib/api/auth";
import {
  listStudents,
  createStudent,
  updateStudent,
  deleteStudent,
  listFeedback,
  listExamAttempts,
  deleteFeedback,
  deleteAllFeedback,
  deleteExamAttempt,
  deleteAllExamAttempts,
} from "@/lib/api/admin";
import { getDashboardStats } from "@/lib/api/users";
import {
  Shield,
  MessageSquare,
  ClipboardCheck,
  Users,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  Clock,
  UserCheck,
  UserX,
  AlertTriangle,
  Ban,
  BrainCircuit,
  KeyRound,
  ShieldAlert,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const GOVERNORATES = [
  "Cairo",
  "Giza",
  "Alexandria",
  "Qalyubia",
  "Sharqia",
  "Dakahlia",
  "Beheira",
  "Kafr El Sheikh",
  "Gharbia",
  "Monufia",
  "Damietta",
  "Port Said",
  "Ismailia",
  "Suez",
  "North Sinai",
  "South Sinai",
  "Beni Suef",
  "Faiyum",
  "Minya",
  "Asyut",
  "Sohag",
  "Qena",
  "Luxor",
  "Aswan",
  "Red Sea",
  "New Valley",
  "Matrouh",
];

const REFEREE_GRADES = [
  "International / دولي",
  "Continental / قاري",
  "First Grade / درجة أولى",
  "Second Grade / درجة ثانية",
  "Third Grade / درجة ثالثة",
  "Regional Referee / حكم منطقة",
];

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async ({ context }) => {
    let session = context.queryClient.getQueryData<Session | null>(["session"]);

    if (session === undefined || session === null) {
      const result = await getCurrentUser();
      session = result.user || null;
      context.queryClient.setQueryData(["session"], session);
    }

    if (!session || !isAdminRole(session.role)) {
      throw redirect({ to: "/dashboard" });
    }
  },
  component: AdminLayout,
});

function AdminLayout() {
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  if (pathname !== "/admin") {
    return <Outlet />;
  }
  return <AdminPage />;
}

type Student = {
  id: string;
  full_name: string | null;
  email: string | null;
  governorate: string | null;
  referee_grade: string | null;
  created_at: string;
};

function AdminPage() {
  const { user, loading: sessionLoading, signOut } = useSession();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [deleteFeedbackOpen, setDeleteFeedbackOpen] = useState(false);
  const [deleteAllFeedbackOpen, setDeleteAllFeedbackOpen] = useState(false);
  const [deletingFeedback, setDeletingFeedback] = useState<{ id: string; message: string } | null>(
    null,
  );

  const [deleteAttemptOpen, setDeleteAttemptOpen] = useState(false);
  const [deleteAllAttemptsOpen, setDeleteAllAttemptsOpen] = useState(false);
  const [deletingAttempt, setDeletingAttempt] = useState<{ id: string; exam_type: string } | null>(
    null,
  );

  const [addForm, setAddForm] = useState({
    fullName: "",
    email: "",
    password: "",
    governorate: "",
    refereeGrade: "",
  });
  const [editForm, setEditForm] = useState({
    fullName: "",
    email: "",
    governorate: "",
    refereeGrade: "",
  });

  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [deletingStudent, setDeletingStudent] = useState<{ id: string; full_name: string } | null>(
    null,
  );

  const isAdmin = !!user && isAdminRole(user.role);
  const adminLoading = sessionLoading;

  useEffect(() => {
    if (!adminLoading && !isAdmin) {
      navigate({ to: "/dashboard", replace: true });
    }
  }, [adminLoading, isAdmin, navigate]);

  const { data: students } = useQuery({
    enabled: !!isAdmin,
    queryKey: ["admin-students"],
    queryFn: async () => {
      const result = await listStudents();
      return result as Student[];
    },
  });

  const { data: feedback } = useQuery({
    enabled: !!isAdmin,
    queryKey: ["admin-feedback"],
    queryFn: async () => {
      const result = await listFeedback();
      return result as any[];
    },
  });

  const { data: attempts } = useQuery({
    enabled: !!isAdmin,
    queryKey: ["admin-attempts"],
    queryFn: async () => {
      const result = await listExamAttempts();
      return result as any[];
    },
  });

  const { data: stats } = useQuery({
    enabled: !!isAdmin,
    queryKey: ["admin-dashboard-stats"],
    refetchInterval: 15000,
    queryFn: getDashboardStats,
  });

  if (adminLoading || !isAdmin) {
    return (
      <div className="grid min-h-[60vh] place-items-center text-muted-foreground">
        Checking access…
      </div>
    );
  }

  const nameById = new Map((students ?? []).map((s) => [s.id, s.full_name || s.email]));

  const openEdit = (student: Student) => {
    setEditingStudent(student);
    setEditForm({
      fullName: student.full_name || "",
      email: student.email || "",
      governorate: student.governorate || "",
      refereeGrade: student.referee_grade || "",
    });
    setEditOpen(true);
  };

  const openDelete = (student: Student) => {
    setDeletingStudent({ id: student.id, full_name: student.full_name || student.email || "" });
    setDeleteOpen(true);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (!addForm.fullName.trim()) throw new Error("Full name is required");
      if (!addForm.email.trim()) throw new Error("Email is required");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(addForm.email))
        throw new Error("Please enter a valid email address");
      if (!addForm.password) throw new Error("Password is required");
      if (addForm.password.length < 8) throw new Error("Password must be at least 8 characters");

      await createStudent({
        data: {
          fullName: addForm.fullName.trim(),
          email: addForm.email.trim(),
          password: addForm.password,
          governorate: addForm.governorate,
          refereeGrade: addForm.refereeGrade,
        },
      });

      toast.success("Student created successfully");
      setAddOpen(false);
      setAddForm({ fullName: "", email: "", password: "", governorate: "", refereeGrade: "" });
      queryClient.invalidateQueries({ queryKey: ["admin-students"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    setSubmitting(true);
    try {
      if (!editForm.fullName.trim()) throw new Error("Full name is required");
      if (!editForm.email.trim()) throw new Error("Email is required");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(editForm.email))
        throw new Error("Please enter a valid email address");
      if (!editForm.governorate) throw new Error("Please choose your governorate");
      if (!editForm.refereeGrade) throw new Error("Please choose your referee grade");

      await updateStudent({
        data: {
          id: editingStudent.id,
          fullName: editForm.fullName.trim(),
          email: editForm.email.trim(),
          governorate: editForm.governorate,
          refereeGrade: editForm.refereeGrade,
        },
      });

      toast.success("Student updated successfully");
      setEditOpen(false);
      setEditingStudent(null);
      queryClient.invalidateQueries({ queryKey: ["admin-students"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingStudent) return;
    setSubmitting(true);
    try {
      await deleteStudent({ data: { id: deletingStudent.id } });
      toast.success("Student deleted successfully");
      setDeleteOpen(false);
      setDeletingStudent(null);
      queryClient.invalidateQueries({ queryKey: ["admin-students"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteFeedback = async () => {
    if (!deletingFeedback) return;
    setSubmitting(true);
    try {
      await deleteFeedback({ data: { id: deletingFeedback.id } });
      toast.success("Feedback deleted successfully");
      setDeleteFeedbackOpen(false);
      setDeletingFeedback(null);
      queryClient.invalidateQueries({ queryKey: ["admin-feedback"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAllFeedback = async () => {
    setSubmitting(true);
    try {
      await deleteAllFeedback();
      toast.success("All feedback deleted successfully");
      setDeleteAllFeedbackOpen(false);
      queryClient.invalidateQueries({ queryKey: ["admin-feedback"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAttempt = async () => {
    if (!deletingAttempt) return;
    setSubmitting(true);
    try {
      await deleteExamAttempt({ data: { id: deletingAttempt.id } });
      toast.success("Exam attempt deleted successfully");
      setDeleteAttemptOpen(false);
      setDeletingAttempt(null);
      queryClient.invalidateQueries({ queryKey: ["admin-attempts"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAllAttempts = async () => {
    setSubmitting(true);
    try {
      await deleteAllExamAttempts();
      toast.success("All exam attempts deleted successfully");
      setDeleteAllAttemptsOpen(false);
      queryClient.invalidateQueries({ queryKey: ["admin-attempts"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8" dir="ltr">
      {/* Header with clock */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Shield className="h-7 w-7 text-[var(--gold-foreground)] shrink-0" />
          <h1 className="font-display text-3xl font-bold text-primary">Admin Panel</h1>
        </div>
        <div className="flex items-center gap-3">
          <ClockWidget />
        </div>
      </div>

      {/* System Statistics Overview */}
      <div className="space-y-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Platform & Referee System Overview
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          <Stat icon={<Users className="h-5 w-5 text-blue-500" />} label="Total Users" value={stats?.totalUsers ?? 0} />
          <Stat icon={<AlertTriangle className="h-5 w-5 text-amber-500" />} label="Pending Users" value={stats?.pendingReview ?? 0} />
          <Stat icon={<UserCheck className="h-5 w-5 text-emerald-500" />} label="Approved Users" value={stats?.approved ?? 0} />
          <Stat icon={<UserX className="h-5 w-5 text-red-500" />} label="Rejected Users" value={stats?.rejected ?? 0} />
          <Stat icon={<Ban className="h-5 w-5 text-purple-500" />} label="Suspended Users" value={stats?.suspended ?? 0} />
          <Stat icon={<CheckCircle2 className="h-5 w-5 text-cyan-500" />} label="Today's Registrations" value={stats?.todayRegistrations ?? 0} />
          <Stat icon={<Users className="h-5 w-5 text-indigo-500" />} label="Today's Logins" value={stats?.todayLogins ?? 0} />
          <Stat icon={<BrainCircuit className="h-5 w-5 text-[var(--gold)]" />} label="Today's AI Verifications" value={stats?.todayAiVerifications ?? 0} />
          <Stat icon={<BrainCircuit className="h-5 w-5 text-emerald-500" />} label="Avg AI Confidence" value={`${stats?.avgAiConfidence ?? 0}%`} />
          <Stat icon={<ShieldAlert className="h-5 w-5 text-orange-500" />} label="Failed Login Attempts" value={stats?.failedLoginAttempts ?? 0} />
          <Stat icon={<KeyRound className="h-5 w-5 text-sky-500" />} label="OTP Requests" value={stats?.otpRequests ?? 0} />
          <Stat icon={<ShieldAlert className="h-5 w-5 text-rose-500" />} label="OTP Failures" value={stats?.otpFailures ?? 0} />
        </div>
      </div>

      {/* Course & Exam Quick Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Stat icon={<Users className="h-5 w-5 text-primary" />} label="Students" value={students?.length ?? 0} />
        <Stat
          icon={<ClipboardCheck className="h-5 w-5 text-primary" />}
          label="Exam Attempts"
          value={attempts?.length ?? 0}
        />
        <Stat
          icon={<MessageSquare className="h-5 w-5 text-primary" />}
          label="Feedback Messages"
          value={feedback?.length ?? 0}
        />
      </div>

      <Section title="Students">
        <div className="flex justify-end p-4 pb-0">
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> Add Student
          </Button>
        </div>
        <Table
          headers={["Name", "Email", "Governorate", "Grade", "Joined", "Actions"]}
          rows={(students ?? []).map((s) => [
            s.full_name || "—",
            s.email || "—",
            s.governorate || "—",
            s.referee_grade || "—",
            <div key={s.id} className="flex items-center gap-2">
              <span className="whitespace-nowrap">
                {new Date(s.created_at).toLocaleDateString()}
              </span>
              <div className="ml-auto flex gap-1">
                <Button variant="ghost" size="icon" onClick={() => openEdit(s as Student)}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => openDelete(s as Student)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </div>,
          ])}
        />
      </Section>

      <Section title="Feedback">
        <div className="flex justify-end p-4 pb-0 gap-2">
          <Button
            variant="outline"
            onClick={() => setDeleteAllFeedbackOpen(true)}
            disabled={!feedback?.length}
            className="gap-2"
          >
            <Trash2 className="h-4 w-4" />
            Delete All
          </Button>
        </div>
        <Table
          headers={["Student", "Message", "Date", "Actions"]}
          rows={(feedback ?? []).map((f: any) => [
            nameById.get(f.user_id) ?? f.user_id?.slice(0, 8),
            f.message,
            <span className="whitespace-nowrap" key={f._id || f.id}>
              {new Date(f.created_at).toLocaleString()}
            </span>,
            <div key={f._id || f.id} className="flex justify-end">
              <Button
                variant="ghost"
                size="icon"
                onClick={() =>
                  setDeletingFeedback({ id: f._id || f.id, message: f.message.slice(0, 30) })
                }
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>,
          ])}
        />
      </Section>

      <Section title="Activity Logs">
        <div className="flex justify-end p-4 pb-0">
          <Link to="/admin/activity-logs">
            <Button variant="outline" className="gap-2">
              <RefreshCw className="h-4 w-4" />
              View Activity Logs
            </Button>
          </Link>
        </div>
        <div className="p-6 text-sm text-muted-foreground">
          Track all user activity including logins, exam attempts, and account changes.
        </div>
      </Section>

      <Section title="Exam Attempts">
        <div className="flex justify-end p-4 pb-0 gap-2">
          <Button
            variant="outline"
            onClick={() => setDeleteAllAttemptsOpen(true)}
            disabled={!attempts?.length}
            className="gap-2"
          >
            <Trash2 className="h-4 w-4" />
            Delete All
          </Button>
        </div>
        <Table
          headers={["Student", "Exam", "Score", "Passed", "Date", "Actions"]}
          rows={(attempts ?? []).map((a: any) => [
            nameById.get(a.user_id) ?? a.user_id?.slice(0, 8),
            a.exam_type,
            a.score?.toString() ?? "—",
            a.passed ? "✅" : a.passed === false ? "❌" : "—",
            <span className="whitespace-nowrap" key={a._id || a.id}>
              {new Date(a.created_at).toLocaleString()}
            </span>,
            <div key={a._id || a.id} className="flex justify-end">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setDeletingAttempt({ id: a._id || a.id, exam_type: a.exam_type })}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>,
          ])}
        />
      </Section>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Student</DialogTitle>
            <DialogDescription>Create a new student account.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAdd}>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="add-fullName">Full Name</Label>
                <Input
                  id="add-fullName"
                  value={addForm.fullName}
                  onChange={(e) => setAddForm({ ...addForm, fullName: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-email">Email</Label>
                <Input
                  id="add-email"
                  type="email"
                  value={addForm.email}
                  onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-password">Password</Label>
                <Input
                  id="add-password"
                  type="password"
                  value={addForm.password}
                  onChange={(e) => setAddForm({ ...addForm, password: e.target.value })}
                  required
                  minLength={8}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-governorate">Governorate</Label>
                <Select
                  value={addForm.governorate}
                  onValueChange={(value) => setAddForm({ ...addForm, governorate: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select governorate" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">— Select governorate —</SelectItem>
                    {GOVERNORATES.map((g) => (
                      <SelectItem key={g} value={g}>
                        {g}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="add-refereeGrade">Referee Grade</Label>
                <Select
                  value={addForm.refereeGrade}
                  onValueChange={(value) => setAddForm({ ...addForm, refereeGrade: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select grade" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">— Select grade —</SelectItem>
                    {REFEREE_GRADES.map((g) => (
                      <SelectItem key={g} value={g}>
                        {g}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter className="mt-6">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAddOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Creating..." : "Create Student"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Student</DialogTitle>
            <DialogDescription>Update the student's profile information.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEdit}>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-fullName">Full Name</Label>
                <Input
                  id="edit-fullName"
                  value={editForm.fullName}
                  onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-email">Email</Label>
                <Input
                  id="edit-email"
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-governorate">Governorate</Label>
                <Select
                  value={editForm.governorate}
                  onValueChange={(value) => setEditForm({ ...editForm, governorate: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select governorate" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">— Select governorate —</SelectItem>
                    {GOVERNORATES.map((g) => (
                      <SelectItem key={g} value={g}>
                        {g}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-refereeGrade">Referee Grade</Label>
                <Select
                  value={editForm.refereeGrade}
                  onValueChange={(value) => setEditForm({ ...editForm, refereeGrade: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select grade" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">— Select grade —</SelectItem>
                    {REFEREE_GRADES.map((g) => (
                      <SelectItem key={g} value={g}>
                        {g}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter className="mt-6">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete student</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete {deletingStudent?.full_name || ""}? This action cannot
              be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={submitting}>
              {submitting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteFeedbackOpen} onOpenChange={setDeleteFeedbackOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete feedback</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this feedback? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteFeedbackOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteFeedback} disabled={submitting}>
              {submitting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteAllFeedbackOpen} onOpenChange={setDeleteAllFeedbackOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete all feedback</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete all feedback messages? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteAllFeedbackOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteAllFeedback} disabled={submitting}>
              {submitting ? "Deleting..." : "Delete All"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteAttemptOpen} onOpenChange={setDeleteAttemptOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete exam attempt</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this exam attempt? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteAttemptOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteAttempt} disabled={submitting}>
              {submitting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteAllAttemptsOpen} onOpenChange={setDeleteAllAttemptsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete all exam attempts</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete all exam attempts? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteAllAttemptsOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteAllAttempts} disabled={submitting}>
              {submitting ? "Deleting..." : "Delete All"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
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
    <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 shadow-[var(--shadow-soft)]">
      <Clock className="h-5 w-5 text-[var(--gold)]" />
      <div className="flex flex-col">
        <span className="font-mono text-sm font-bold text-primary tracking-wider tabular-nums">
          {formatTime(time)}
        </span>
        <span className="text-[10px] text-muted-foreground leading-tight">{formatDate(time)}</span>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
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

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <h2 className="font-display text-xl font-semibold text-primary">{title}</h2>
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
        {children}
      </div>
    </div>
  );
}

function Table({ headers, rows }: { headers: string[]; rows: React.ReactNode[][] }) {
  if (rows.length === 0) {
    return <div className="p-6 text-sm text-muted-foreground">No records yet.</div>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            {headers.map((h) => (
              <th key={h} className="px-4 py-3 font-semibold whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-border">
              {row.map((cell, j) => (
                <td key={j} className="px-4 py-3 align-top">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
