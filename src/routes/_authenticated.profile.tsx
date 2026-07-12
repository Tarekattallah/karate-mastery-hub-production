import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/use-session";
import { getCurrentUser, logout } from "@/lib/api/auth";
import { Button } from "@/components/ui/button";
import { LogOut, Mail, User as UserIcon, CalendarDays } from "lucide-react";

export const Route = createFileRoute("/_authenticated/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  const { user, signOut } = useSession();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: profile } = useQuery({
    enabled: !!user,
    queryKey: ["profile", user?.userId],
    queryFn: async () => {
      const result = await getCurrentUser();
      return { full_name: result.user?.fullName, email: result.user?.email };
    },
  });

  const { data: attempts } = useQuery({
    enabled: !!user,
    queryKey: ["attempts", user?.userId],
    queryFn: async () => {
      const { listExamAttempts } = await import("@/lib/api/exam-attempts");
      return listExamAttempts();
    },
  });

  const handleLogout = async () => {
    await qc.cancelQueries();
    qc.clear();
    await signOut();
    navigate({ to: "/auth", replace: true });
  };

  const name = profile?.full_name || user?.fullName || "Student";
  const joined = user ? new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : "—";

  const latestOf = (type: "kata" | "kumite") => attempts?.find((a: any) => a.exam_type === type);
  const kata = latestOf("kata");
  const kumite = latestOf("kumite");

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div
        className="rounded-3xl p-8 text-white shadow-[var(--shadow-soft)]"
        style={{ background: "var(--gradient-hero)" }}
      >
        <div className="flex items-center gap-5">
          <div className="grid h-16 w-16 place-items-center rounded-full bg-[var(--gold)] font-display text-2xl font-bold text-[var(--gold-foreground)]">
            {name.split(" ").map((s) => s[0]).join("").slice(0, 2).toUpperCase()}
          </div>
          <div>
            <h1 className="font-display text-3xl font-bold">{name}</h1>
            <p className="text-white/70">Student</p>
          </div>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-3 sm:text-sm">
          <InfoRow icon={<UserIcon className="h-4 w-4" />} label="Name" value={name} />
          <InfoRow icon={<Mail className="h-4 w-4" />} label="Email" value={profile?.email || user?.email || "—"} />
          <InfoRow icon={<CalendarDays className="h-4 w-4" />} label="Joined" value={joined} />
        </div>
      </div>

      <section>
        <h2 className="font-display text-xl font-bold text-primary">Exam History</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <ExamStatusCard title="Kata Exam" attempt={kata} />
          <ExamStatusCard title="Kumite Exam" attempt={kumite} />
        </div>
      </section>

      <div>
        <Button variant="outline" onClick={handleLogout}>
          <LogOut className="mr-2 h-4 w-4" /> Logout
        </Button>
      </div>
    </div>
  );
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/10 p-3">
      <div className="flex items-center gap-2 text-white/60">{icon}<span className="text-xs uppercase tracking-wider">{label}</span></div>
      <div className="mt-1 truncate font-medium">{value}</div>
    </div>
  );
}

function ExamStatusCard({ title, attempt }: { title: string; attempt?: { score: number | null; passed: boolean | null; created_at: string } }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg font-semibold text-primary">{title}</h3>
        {attempt ? (
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
            attempt.passed ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
          }`}>
            {attempt.passed ? "Passed" : "Attempted"}
          </span>
        ) : (
          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
            Not started
          </span>
        )}
      </div>
      {attempt ? (
        <div className="mt-3 text-sm text-muted-foreground">
          Score: <span className="font-semibold text-primary">{attempt.score ?? "—"}%</span>
          <div className="text-xs">Last attempt: {new Date(attempt.created_at).toLocaleDateString()}</div>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Take the exam to see your score here.</p>
      )}
    </div>
  );
}
