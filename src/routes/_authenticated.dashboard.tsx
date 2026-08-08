import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { useSession } from "@/lib/use-session";
import { getCurrentUser } from "@/lib/api/auth";
import { listCalendarEvents } from "@/lib/api/calendar";
import { listIncomingRequests } from "@/lib/api/chat";
import { getDashboardStats } from "@/lib/api/users";
import {
  BookOpen,
  Swords,
  ClipboardCheck,
  ArrowRight,
  Megaphone,
  MessageCircle,
  Clock,
  Check,
  X,
  Users,
  Shield,
  UserCheck,
  Ban,
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface IncomingRequest {
  id: string;
  fromUserId: string;
  fromName: string;
  fromEmail: string;
  fromGrade: string;
  createdAt?: string;
}

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

function ClockWidget() {
  const [time, setTime] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="text-center">
      <div className="font-display text-3xl font-bold text-primary md:text-4xl tracking-tight">
        {time.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        })}
      </div>
      <div className="mt-1 text-sm text-muted-foreground">
        {time.toLocaleDateString("en-US", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
        })}
      </div>
    </div>
  );
}

function Dashboard() {
  const { user } = useSession();
  const navigate = useNavigate();

  const { data: profile } = useQuery({
    enabled: !!user,
    queryKey: ["profile", user?.userId],
    queryFn: async () => {
      const result = await getCurrentUser();
      return { full_name: result.user?.fullName };
    },
  });

  const { data: events = [] } = useQuery({
    enabled: !!user,
    queryKey: ["calendar-events", user?.userId],
    queryFn: async () => {
      const result = await listCalendarEvents();
      return result;
    },
  });

  const { data: incoming = [] } = useQuery({
    enabled: !!user,
    queryKey: ["incomingRequests", user?.userId],
    queryFn: listIncomingRequests,
    refetchInterval: 5000,
  });

  const { data: adminStats } = useQuery({
    enabled: !!user && (user.role === "admin" || user.role === "superadmin"),
    queryKey: ["dashboard-admin-stats"],
    refetchInterval: 15000,
    queryFn: getDashboardStats,
  });

  const firstName = (profile?.full_name || user?.fullName || "").split(" ")[0] || "Referee";

  const announcements = events.filter((e) => e.is_global && !e.completed);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold text-primary md:text-4xl">
          Welcome, {firstName} <span className="text-[var(--gold)]">👋</span>
        </h1>
        <p className="mt-2 text-muted-foreground">
          Continue your training. Study the rules or take an official exam.
        </p>
      </div>

      {/* Verification status banner / CTA */}
      {user && user.role !== "admin" && (
        <VerificationBanner accountStatus={user.accountStatus} emailVerified={user.emailVerified} />
      )}

      {/* Clock & Incoming Messages Row */}
      <div className="grid gap-3 sm:grid-cols-2">
        {/* Clock Card */}
        <div className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
          <div className="flex items-center gap-2 mb-2">
            <Clock className="h-4 w-4 text-[var(--gold)]" />
            <h3 className="font-display text-sm font-semibold text-primary">Current Time</h3>
          </div>
          <ClockWidget />
        </div>

        {/* Incoming Messages Card */}
        <div className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-soft)]">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-[var(--gold)]" />
              <h3 className="font-display text-sm font-semibold text-primary">Incoming</h3>
            </div>
            {incoming.length > 0 && (
              <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {incoming.length}
              </span>
            )}
          </div>
          {incoming.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-2">No pending requests</p>
          ) : (
            <div className="space-y-1 max-h-28 overflow-y-auto">
              {(incoming as IncomingRequest[]).map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between rounded-lg border border-border bg-muted/50 p-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
                      {req.fromName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-primary truncate">
                        {req.fromName}
                      </div>
                      <div className="text-[10px] text-muted-foreground">{req.fromGrade}</div>
                    </div>
                  </div>
                  <Link to="/chat">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 w-6 p-0 text-green-500 hover:text-green-600"
                    >
                      <Check className="h-3 w-3" />
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Announcements Banner */}
      {announcements.length > 0 && (
        <div className="rounded-2xl border border-violet-100 bg-violet-50/40 p-6 dark:border-violet-950 dark:bg-violet-950/10 space-y-4">
          <div className="flex items-center gap-2 text-violet-900 dark:text-violet-200">
            <Megaphone className="h-5 w-5 shrink-0 animate-bounce" />
            <h2 className="font-display text-lg font-bold">
              Important Announcements / إعلانات هامة
            </h2>
          </div>
          <div className="grid gap-3">
            {announcements.map((ann) => (
              <div
                key={ann.id}
                className="rounded-xl border border-violet-200/50 bg-white p-4 shadow-sm dark:border-violet-900/50 dark:bg-violet-950/40"
              >
                <div>
                  <h3 className="font-display font-bold text-primary text-base">{ann.title}</h3>
                  {ann.description && (
                    <p className="mt-1 text-sm text-muted-foreground">{ann.description}</p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>
                      📅{" "}
                      {new Date(ann.event_date).toLocaleDateString("en-US", {
                        weekday: "long",
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                    </span>
                    <span>•</span>
                    <span className="rounded-full bg-violet-100 dark:bg-violet-900/50 px-2 py-0.5 font-semibold text-violet-700 dark:text-violet-300">
                      {ann.event_type}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Admin Dashboard Stats */}
      {user && (user.role === "admin" || user.role === "superadmin") && (
        <div className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-primary">Admin Overview</h2>
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
            <AdminStat
              icon={<Users className="h-5 w-5" />}
              label="Total Users"
              value={adminStats?.totalUsers || 0}
            />
            <AdminStat
              icon={<UserCheck className="h-5 w-5" />}
              label="Approved"
              value={adminStats?.approved || 0}
            />
            <AdminStat
              icon={<Shield className="h-5 w-5" />}
              label="Pending Review"
              value={adminStats?.pendingReview || 0}
            />
            <AdminStat
              icon={<Ban className="h-5 w-5" />}
              label="Suspended"
              value={adminStats?.suspended || 0}
            />
          </div>
        </div>
      )}

      {/* Rules & Exams Grid */}
      <div className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-primary">
          Training & Exams / التدريب والاختبارات
        </h2>
        <div className="grid gap-5 md:grid-cols-2">
          <RulesCard
            to="/kata-rules"
            emoji="📘"
            title="Kata Rules"
            desc="Study the official Kata Rules — 2026 edition."
            cta="Open Rules"
          />
          <RulesCard
            to="/kumite-rules"
            emoji="📕"
            title="Kumite Rules"
            desc="Study the official Kumite Rules — 2026 edition."
            cta="Open Rules"
          />
          <ExamCard
            to="/kata-exam"
            emoji="📝"
            title="Kata Exam"
            desc="Official knowledge test for Kata rules."
            questionCount={137}
          />
          <ExamCard
            to="/kumite-exam"
            emoji="🎯"
            title="Kumite Exam"
            desc="Official knowledge test for Kumite rules."
            questionCount={269}
          />
        </div>
      </div>

      {/* About Karate Section */}
      <div className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-primary">
          About Karate Officiating / عن التحكيم في الكاراتيه
        </h2>
        <div className="grid gap-5 md:grid-cols-3">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
            <div className="mb-3 text-2xl">🥋</div>
            <h3 className="font-display text-base font-bold text-primary">What is WKF Karate?</h3>
            <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
              Under the World Karate Federation (WKF), Karate competition is governed by
              standardized rules covering Kata and Kumite. Referees must master both disciplines to
              officiate national and international tournaments fairly and accurately.
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
            <div className="mb-3 text-2xl">🌏</div>
            <h3 className="font-display text-base font-bold text-primary">
              Global Officiating Standards
            </h3>
            <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
              WKF referee exams are held worldwide and require deep knowledge of competition rules,
              scoring systems, and conduct protocols. This platform prepares candidates for those
              official assessments with structured study and realistic practice.
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)]">
            <div className="mb-3 text-2xl">📜</div>
            <h3 className="font-display text-base font-bold text-primary">Kata & Kumite Judging</h3>
            <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
              Kata judging evaluates technique, timing, and spirit. Kumite judging requires instant
              decisions on scoring, warnings, and disqualifications. Both require rigorous study and
              practice — exactly what this platform provides.
            </p>
          </div>
        </div>
      </div>

      {/* General Services & Tools Grid */}
      <div className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-primary">
          General Services & Tools / الخدمات العامة والأدوات
        </h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <RulesCard
            to="/about"
            emoji="ℹ️"
            title="About the Platform"
            desc="Learn about WKF officiating standards and how this platform prepares referees."
            cta="Read More"
          />
          <RulesCard
            to="/notes"
            emoji="📓"
            title="My Notes"
            desc="Write, edit, and view personal study and training notes."
            cta="View Notes"
          />
          <RulesCard
            to="/calendar"
            emoji="📅"
            title="Training Calendar"
            desc="Track upcoming exams, tournament deadlines, and events."
            cta="Open Calendar"
          />
          <RulesCard
            to="/profile"
            emoji="👤"
            title="My Profile"
            desc="View your rank, region details, and edit profile settings."
            cta="View Profile"
          />
          <RulesCard
            to="/feedback"
            emoji="💬"
            title="Send Feedback"
            desc="Send suggestions or reports directly to the administrators."
            cta="Send Feedback"
          />
          {(user?.role === "admin" || user?.role === "superadmin") && (
            <RulesCard
              to="/admin"
              emoji="👑"
              title="Admin Panel"
              desc="Manage students, examine feedback logs, and audit results."
              cta="Admin Dashboard"
            />
          )}
        </div>
      </div>
    </div>
  );
}

function AdminStat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
}) {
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

function RulesCard({
  to,
  emoji,
  title,
  desc,
  cta,
}: {
  to: string;
  emoji: string;
  title: string;
  desc: string;
  cta: string;
}) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] transition hover:-translate-y-1 hover:shadow-xl">
      <div className="mb-4 text-4xl">{emoji}</div>
      <h3 className="font-display text-xl font-bold text-primary">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
      <Link to={to as "/kata-rules"} className="mt-6 inline-block">
        <Button
          variant="outline"
          className="group-hover:border-[var(--gold)] group-hover:text-[var(--gold-foreground)]"
        >
          {cta} <ArrowRight className="ml-1 h-4 w-4" />
        </Button>
      </Link>
    </div>
  );
}

function ExamCard({
  to,
  emoji,
  title,
  desc,
  questionCount,
}: {
  to: string;
  emoji: string;
  title: string;
  desc: string;
  questionCount: number;
}) {
  return (
    <div
      className="group relative overflow-hidden rounded-2xl border border-transparent p-6 text-white shadow-[var(--shadow-soft)] transition hover:-translate-y-1 hover:shadow-xl"
      style={{ background: "var(--gradient-hero)" }}
    >
      <div className="mb-4 text-4xl">{emoji}</div>
      <h3 className="font-display text-xl font-bold">{title}</h3>
      <p className="mt-1 text-sm text-white/70">{desc}</p>
      <div className="mt-4 flex flex-wrap gap-4 text-xs text-white/80">
        <span className="rounded-full bg-white/10 px-2.5 py-1">
          <ClipboardCheck className="mr-1 inline h-3 w-3" />
          {questionCount} Questions
        </span>
        <span className="rounded-full bg-white/10 px-2.5 py-1">⏱ 60 Minutes</span>
        <span className="rounded-full bg-white/10 px-2.5 py-1">🎯 Pass 70%</span>
      </div>
      <Link to={to as "/kata-exam"} className="mt-6 inline-block">
        <Button
          className="hover:opacity-90"
          style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
        >
          Start Exam <ArrowRight className="ml-1 h-4 w-4" />
        </Button>
      </Link>
    </div>
  );
}

function VerificationBanner({
  accountStatus,
  emailVerified,
}: {
  accountStatus?: string;
  emailVerified?: boolean;
}) {
  const navigate = useNavigate();

  // Approved / active accounts need no banner.
  if (accountStatus === "Approved" || accountStatus === "Active") return null;

  // Not email verified yet.
  if (!emailVerified) {
    return (
      <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-5 dark:border-amber-900 dark:bg-amber-950/20 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="rounded-full bg-amber-100 p-2 dark:bg-amber-900/50">
            <Clock className="h-5 w-5 text-amber-600" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-primary">Verify Your Email</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Verify your email address to unlock referee verification.
            </p>
          </div>
        </div>
        <Button
          size="sm"
          onClick={() => navigate({ to: "/auth", search: { verify: "otp", email: "" } })}
        >
          Verify Email <ArrowRight className="ml-1 h-4 w-4" />
        </Button>
      </div>
    );
  }

  // Waiting for admin review / AI processing.
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 p-5 dark:border-blue-900 dark:bg-blue-950/20 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <div className="rounded-full bg-blue-100 p-2 dark:bg-blue-900/50">
          <Shield className="h-5 w-5 text-blue-600" />
        </div>
        <div>
          <h3 className="font-display text-sm font-bold text-primary">
            Referee Verification Pending
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Upload your referee card to complete AI verification and get approved.
          </p>
        </div>
      </div>
      <Button size="sm" onClick={() => navigate({ to: "/verify-documents" })}>
        Complete Verification <ArrowRight className="ml-1 h-4 w-4" />
      </Button>
    </div>
  );
}
