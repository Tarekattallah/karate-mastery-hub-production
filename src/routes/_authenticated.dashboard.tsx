import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/lib/use-session";
import { getCurrentUser } from "@/lib/api/auth";
import { BookOpen, Swords, ClipboardCheck, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

function Dashboard() {
  const { user } = useSession();
  const { data: profile } = useQuery({
    enabled: !!user,
    queryKey: ["profile", user?.userId],
    queryFn: async () => {
      const result = await getCurrentUser();
      return { full_name: result.user?.fullName };
    },
  });
  const firstName =
    (profile?.full_name || user?.fullName || "")
      .split(" ")[0] || "Student";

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

      <div className="grid gap-5 md:grid-cols-2">
        <RulesCard
          to="/kata-rules"
          emoji="📘"
          title="Kata Rules"
          desc="Study the official WKF Kata Rules — 2026 edition."
          cta="Open Rules"
        />
        <RulesCard
          to="/kumite-rules"
          emoji="📕"
          title="Kumite Rules"
          desc="Study the official WKF Kumite Rules — 2026 edition."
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
  );
}

function RulesCard({ to, emoji, title, desc, cta }: { to: string; emoji: string; title: string; desc: string; cta: string }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] transition hover:-translate-y-1 hover:shadow-xl">
      <div className="mb-4 text-4xl">{emoji}</div>
      <h3 className="font-display text-xl font-bold text-primary">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
      <Link to={to as "/kata-rules"} className="mt-6 inline-block">
        <Button variant="outline" className="group-hover:border-[var(--gold)] group-hover:text-[var(--gold-foreground)]">
          {cta} <ArrowRight className="ml-1 h-4 w-4" />
        </Button>
      </Link>
    </div>
  );
}

function ExamCard({ to, emoji, title, desc, questionCount }: { to: string; emoji: string; title: string; desc: string; questionCount: number }) {
  return (
    <div
      className="group relative overflow-hidden rounded-2xl border border-transparent p-6 text-white shadow-[var(--shadow-soft)] transition hover:-translate-y-1 hover:shadow-xl"
      style={{ background: "var(--gradient-hero)" }}
    >
      <div className="mb-4 text-4xl">{emoji}</div>
      <h3 className="font-display text-xl font-bold">{title}</h3>
      <p className="mt-1 text-sm text-white/70">{desc}</p>
      <div className="mt-4 flex flex-wrap gap-4 text-xs text-white/80">
        <span className="rounded-full bg-white/10 px-2.5 py-1"><ClipboardCheck className="mr-1 inline h-3 w-3" />{questionCount} Questions</span>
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
