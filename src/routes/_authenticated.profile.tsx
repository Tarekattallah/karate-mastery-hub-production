import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/lib/use-session";
import { getCurrentUser } from "@/lib/api/auth";
import { listExamAttempts, deleteExamAttempt } from "@/lib/api/exam-attempts";
import { Button } from "@/components/ui/button";
import {
  LogOut,
  Mail,
  User as UserIcon,
  CalendarDays,
  Shirt,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  BadgeCheck,
  Shield,
  ClipboardCheck,
  Trophy,
  Clock,
  Trash2,
} from "lucide-react";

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

  const handleLogout = async () => {
    await qc.cancelQueries();
    qc.clear();
    await signOut();
    navigate({ to: "/auth", replace: true });
  };

  const name = profile?.full_name || user?.fullName || "Referee";
  const joined = user
    ? new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })
    : "—";

  const initials = name
    .split(" ")
    .map((s: string) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const { data: attempts = [] } = useQuery({
    enabled: !!user,
    queryKey: ["attempts", user?.userId],
    queryFn: async () => {
      const result = await listExamAttempts();
      return result;
    },
  });

  const [deletingId, setDeletingId] = useState<string | null>(null);

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      {/* Profile Hero */}
      <div
        className="rounded-3xl p-8 text-white shadow-[var(--shadow-soft)]"
        style={{ background: "var(--gradient-hero)" }}
      >
        <div className="flex items-center gap-5">
          <div className="grid h-16 w-16 place-items-center rounded-full bg-[var(--gold)] font-display text-2xl font-bold text-[var(--gold-foreground)]">
            {initials}
          </div>
          <div>
            <h1 className="flex items-center gap-2 font-display text-3xl font-bold">
              {name}
              {user?.emailVerified ? (
                <span
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--gold)] px-2 py-0.5 text-xs font-semibold text-[var(--gold-foreground)]"
                  title="Email verified"
                >
                  <BadgeCheck className="h-3.5 w-3.5" /> Verified
                </span>
              ) : (
                <span
                  className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-xs font-semibold text-white/80"
                  title="Email not verified"
                >
                  <XCircle className="h-3.5 w-3.5" /> Unverified
                </span>
              )}
            </h1>
            <p className="text-white/70">Referee</p>
          </div>
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-3 sm:text-sm">
          <InfoRow icon={<UserIcon className="h-4 w-4" />} label="Name" value={name} />
          <InfoRow
            icon={<Mail className="h-4 w-4" />}
            label="Email"
            value={profile?.email || user?.email || "—"}
          />
          <InfoRow icon={<CalendarDays className="h-4 w-4" />} label="Joined" value={joined} />
        </div>
      </div>

      {/* Exam History */}
      <section className="space-y-5">
        <div className="flex items-center gap-3">
          <div
            className="rounded-xl p-2.5 text-white"
            style={{ background: "var(--gradient-hero)" }}
          >
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-primary">
              Exam History / سجل الامتحانات
            </h2>
            <p className="text-sm text-muted-foreground">Your official exam attempts and results</p>
          </div>
        </div>

        {attempts.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card p-10 text-center shadow-[var(--shadow-soft)]">
            <ClipboardCheck className="mx-auto h-10 w-10 text-muted-foreground/50" />
            <p className="mt-3 font-display text-lg font-semibold text-muted-foreground">
              No exams taken yet
            </p>
            <p className="text-sm text-muted-foreground/70">
              Complete an exam to see your results here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {attempts.map((attempt: any) => {
              const pct = attempt.percentage;
              const passed = pct !== null && pct !== undefined && pct >= 70;
              const date = attempt.completedAt
                ? new Date(attempt.completedAt).toLocaleDateString(undefined, {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                  })
                : "—";
              return (
                <div
                  key={attempt.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] transition hover:shadow-md sm:flex-nowrap"
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-lg ${passed ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400" : "bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400"}`}
                    >
                      {passed ? <Trophy className="h-6 w-6" /> : <XCircle className="h-6 w-6" />}
                    </div>
                    <div>
                      <div className="font-display font-semibold text-primary">
                        {attempt.exam_type === "kata" ? "Kata Exam" : "Kumite Exam"}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {date}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    {pct !== null && pct !== undefined && (
                      <div className="text-right">
                        <div
                          className={`text-lg font-bold ${passed ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}
                        >
                          {Math.round(pct)}%
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {attempt.score}/{attempt.totalQuestions}
                        </div>
                      </div>
                    )}
                    <div
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${passed ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400" : "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400"}`}
                    >
                      {passed ? "PASSED" : "FAILED"}
                    </div>
                    <button
                      onClick={async () => {
                        if (deletingId === attempt.id) {
                          try {
                            await deleteExamAttempt({ data: { id: attempt.id } });
                            qc.invalidateQueries({ queryKey: ["attempts", user?.userId] });
                          } catch {
                            // silent
                          }
                          setDeletingId(null);
                        } else {
                          setDeletingId(attempt.id);
                        }
                      }}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground/60 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                      aria-label={deletingId === attempt.id ? "Confirm delete" : "Delete attempt"}
                    >
                      {deletingId === attempt.id ? (
                        <span className="text-xs font-bold text-red-600 dark:text-red-400">X</span>
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Referee Dress Code */}
      <section className="space-y-5">
        <div className="flex items-center gap-3">
          <div
            className="rounded-xl p-2.5 text-white"
            style={{ background: "var(--gradient-hero)" }}
          >
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-primary">
              Referee Official Dress Code
            </h2>
            <p className="text-sm text-muted-foreground">
              Official Regulations — Article 2.1 — 2026 Edition
            </p>
          </div>
        </div>

        {/* Main uniform */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <div className="flex items-center gap-2 mb-4">
            <Shirt className="h-5 w-5 text-primary" />
            <h3 className="font-display text-lg font-semibold text-primary">
              2.1.1 Official Uniform Requirements
            </h3>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {UNIFORM_ITEMS.map((item, i) => (
              <div
                key={i}
                className="flex items-start gap-3 rounded-xl border border-border bg-background p-3"
              >
                <span
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                  style={{ background: "var(--gradient-hero)" }}
                >
                  {i + 1}
                </span>
                <p className="text-sm text-muted-foreground leading-relaxed">{item}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Permitted */}
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 dark:border-emerald-900/40 dark:bg-emerald-950/10">
          <div className="flex items-center gap-2 mb-4">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            <h3 className="font-display text-lg font-semibold text-emerald-800 dark:text-emerald-300">
              2.1.2 Permitted Additions
            </h3>
          </div>
          <ul className="space-y-2">
            {PERMITTED_ITEMS.map((item, i) => (
              <li
                key={i}
                className="flex items-start gap-2 text-sm text-emerald-900 dark:text-emerald-200"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        {/* Prohibited */}
        <div className="rounded-2xl border border-red-200 bg-red-50/50 p-6 dark:border-red-900/40 dark:bg-red-950/10">
          <div className="flex items-center gap-2 mb-3">
            <XCircle className="h-5 w-5 text-red-600" />
            <h3 className="font-display text-lg font-semibold text-red-800 dark:text-red-300">
              Strictly Prohibited
            </h3>
          </div>
          <p className="text-sm text-red-800 dark:text-red-200 leading-relaxed">
            Referees and judges are <strong>strictly prohibited</strong> from using mobile phones,
            wearing smartwatches, or using any personal electronic device in the competition area.
            Sunglasses are not permitted.
          </p>
        </div>

        {/* Additional rules */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
          <div className="flex items-center gap-2 mb-4">
            <BadgeCheck className="h-5 w-5 text-primary" />
            <h3 className="font-display text-lg font-semibold text-primary">
              Additional Regulations
            </h3>
          </div>
          <div className="space-y-3">
            {ADDITIONAL_RULES.map((rule, i) => (
              <div key={i} className="flex items-start gap-3 rounded-xl bg-muted/40 p-3">
                <span className="text-xs font-bold text-muted-foreground mt-0.5 shrink-0">
                  2.1.{i + 3}
                </span>
                <p className="text-sm text-muted-foreground leading-relaxed">{rule}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Warning */}
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-900/50 dark:bg-amber-950/20">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
            <div>
              <p className="font-semibold text-amber-900 dark:text-amber-200 text-sm">
                Non-Compliance Warning
              </p>
              <p className="mt-1 text-sm text-amber-800 dark:text-amber-300 leading-relaxed">
                The Referee Commission or the Tournament Chief Referee has the right to refuse the
                participation of any referee who does not comply with these instructions.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Logout */}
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
      <div className="flex items-center gap-2 text-white/60">
        {icon}
        <span className="text-xs uppercase tracking-wider">{label}</span>
      </div>
      <div className="mt-1 truncate font-medium">{value}</div>
    </div>
  );
}

const UNIFORM_ITEMS = [
  "Single-breasted navy blue jacket — Color code: 19-4023 TPX",
  "Light grey trousers without upper pleats — Color code: 18-0201 TPX",
  "White short-sleeved shirt",
  "Dark blue or black socks and plain black lightweight shoes without laces (for use in the competition area)",
  "Formal necktie worn without a tie pin",
  "Black whistle with a plain white lanyard",
];

const PERMITTED_ITEMS = [
  "Plain (unengraved) wedding ring",
  "Religiously mandated hijab approved by the federation",
  "Hair band and non-visible earrings",
  "Hair must not fall on the shoulders, and facial accessories must not be visible",
  "Heels exceeding 4 cm are not permitted as part of the uniform",
];

const ADDITIONAL_RULES = [
  "Referees and judges must wear the official uniform at all tournaments, briefing sessions, and training courses.",
  "At multi-sport games where a unified uniform for all sports referees is provided at the expense of the organizing Olympic committee for that specific event, the official referee uniform may be replaced by the general uniform for that event, provided the federation is notified in writing and formally approved.",
  "Referees may remove their jacket if the Tournament Chief Referee agrees to this.",
];
