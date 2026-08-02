import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, Swords } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/about")({
  component: AboutPage,
});

function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => window.history.back()}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="font-display text-3xl font-bold text-primary">
          About the Referee Learning Platform
        </h1>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] space-y-4">
        <h2 className="font-display text-xl font-bold text-primary">What is this platform?</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          This platform is designed specifically for karate referees and candidates preparing for
          official WKF referee examinations. It provides structured access to the latest Kata and
          Kumite rules, interactive training tools, and timed mock exams aligned with real
          competition standards.
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] space-y-4">
        <h2 className="font-display text-xl font-bold text-primary">Why Officiating Matters</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="font-semibold text-sm text-primary">WKF Standards</h3>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              The World Karate Federation sets the global standard for Kata and Kumite officiating.
              Referees must demonstrate thorough rule knowledge, impartial judgment, and consistent
              application of scoring protocols.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-sm text-primary">Kata Judging</h3>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              Kata evaluation requires understanding of technique, rhythm, focus, and spirit. WKF
              exams test detailed knowledge of scoring criteria and penalty deductions.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-sm text-primary">Kumite Judging</h3>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              Kumite referees must make instant, accurate decisions on scoring, warnings, and
              disqualifications while maintaining control of the match and ensuring athlete safety.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-sm text-primary">Continuous Preparation</h3>
            <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
              Rules evolve regularly. Successful referees study continuously. This platform supports
              ongoing preparation for both initial certification and recertification exams.
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] space-y-4">
        <h2 className="font-display text-xl font-bold text-primary">About the Creator</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          This platform was built by the{" "}
          <span className="font-semibold text-primary">Egyptian Karate Learning Team</span>, a group
          of certified referees, coaches, and developers passionate about raising the standard of
          karate officiating education and helping candidates succeed in WKF referee examinations.
        </p>
        <p className="text-sm text-muted-foreground leading-relaxed">
          The goal is to provide every aspiring referee — regardless of region or experience — with
          high-quality study material, realistic practice exams, and up-to-date rule references
          aligned with official WKF standards.
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] space-y-4">
        <h2 className="font-display text-xl font-bold text-primary">Platform Features</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex items-start gap-3">
            <BookOpen className="h-5 w-5 text-[var(--gold)] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-sm text-primary">Official Rules</h3>
              <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                Full Kata & Kumite rulebooks with English and Arabic support.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Swords className="h-5 w-5 text-[var(--gold)] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-sm text-primary">Practice Exams</h3>
              <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                Multiple modes including training, simulation, and full exam with instant feedback.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="text-sm font-semibold text-[var(--gold)]">📊</span>
            <div>
              <h3 className="font-semibold text-sm text-primary">Progress Tracking</h3>
              <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                Review your exam history and track improvement over time.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <span className="text-sm font-semibold text-[var(--gold)]">📅</span>
            <div>
              <h3 className="font-semibold text-sm text-primary">Event Calendar</h3>
              <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                Stay updated on tournaments, seminars, and exam deadlines.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-center">
        <Link to="/dashboard">
          <Button variant="outline" className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </Button>
        </Link>
      </div>
    </div>
  );
}
