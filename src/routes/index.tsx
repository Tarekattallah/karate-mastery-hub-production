import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { BookOpen, ClipboardCheck, Trophy } from "lucide-react";
import { Logo } from "@/components/Logo";
import { CreditFooter } from "@/components/CreditFooter";

export const Route = createFileRoute("/")({
  component: Landing,
});

function Landing() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Nav */}
      <header className="shrink-0 border-b border-border/60 bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <Logo className="h-16 w-16" />
            <span className="font-display text-lg font-bold text-primary">Karate Learning</span>
          </div>

          <div className="flex items-center gap-3">
            <Link to="/auth">
              <Button variant="ghost">Sign in</Button>
            </Link>
            <Link to="/auth" search={{ mode: "register" }}>
              <Button
                className="hover:opacity-90"
                style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
              >
                Get started
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative flex-1 overflow-hidden">
        <div
          className="absolute inset-0 -z-10 opacity-[0.06]"
          style={{ background: "var(--gradient-hero)" }}
        />
        <div className="mx-auto grid max-w-6xl gap-12 px-6 py-24 md:grid-cols-2 md:items-center">
          <div>
            <span className="inline-block rounded-full bg-[var(--gold)]/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[var(--gold-foreground)]">
              Karate Learning
            </span>
            <h1 className="mt-5 font-display text-5xl font-bold leading-tight text-primary md:text-6xl">
              Master the rules. <span className="text-[var(--gold)]">Earn the belt.</span>
            </h1>
            <p className="mt-6 max-w-lg text-lg text-muted-foreground">
              Study the official Kata and Kumite rules, then prove your knowledge through official
              referee and coach examinations.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/auth" search={{ mode: "register" }}>
                <Button size="lg" className="bg-primary text-primary-foreground">
                  Create free account
                </Button>
              </Link>
              <Link to="/auth">
                <Button size="lg" variant="outline">
                  I already have an account
                </Button>
              </Link>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FeatureCard icon={<BookOpen />} title="Kata Rules" desc="Official ruleset" />
            <FeatureCard icon={<BookOpen />} title="Kumite Rules" desc="Latest 2026 edition" />
            <FeatureCard icon={<ClipboardCheck />} title="137 Q Exam" desc="60 minutes, 70% pass" />
            <FeatureCard icon={<Trophy />} title="Referee Ready" desc="Track your progress" />
          </div>
        </div>
      </section>

      <footer className="border-t border-border/60 py-8">
        <div className="mx-auto max-w-6xl space-y-3 px-6 text-center text-sm text-muted-foreground">
          <div>© {new Date().getFullYear()} Karate Learning Platform</div>
          <CreditFooter />
        </div>
      </footer>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  desc,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-soft)] transition hover:-translate-y-1 hover:shadow-lg">
      <div className="mb-3 grid h-10 w-10 place-items-center rounded-lg bg-[var(--gold)]/15 text-[var(--gold-foreground)]">
        {icon}
      </div>
      <div className="font-display font-semibold text-primary">{title}</div>
      <div className="text-sm text-muted-foreground">{desc}</div>
    </div>
  );
}
