import { useNavigate } from "@tanstack/react-router";
import { BookOpen, BookOpenCheck, Languages, Accessibility } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ReferencesIndex() {
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="flex items-start gap-4">
        <div
          className="flex-shrink-0 rounded-2xl p-4 text-white shadow-[var(--shadow-soft)]"
          style={{ background: "var(--gradient-hero)" }}
        >
          <BookOpen className="h-8 w-8" />
        </div>
        <div>
          <h1 className="font-display text-3xl font-bold text-primary md:text-4xl">
            References
          </h1>
          <p className="mt-2 max-w-xl text-muted-foreground">
            Choose a reference document below to view or download.
          </p>
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <button
          onClick={() => navigate({ to: "/references/guide-kumite-rules" })}
          className="group flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-6 text-left shadow-[var(--shadow-soft)] transition hover:border-primary"
        >
          <div
            className="flex h-14 w-14 items-center justify-center rounded-xl text-white shadow-md"
            style={{ background: "var(--gradient-hero)" }}
          >
            <BookOpen className="h-7 w-7" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-primary">
              Guide for studying or teaching the WKF Kumite Competition Rules
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Comprehensive study and teaching guide for the WKF Kumite Competition Rules.
            </p>
          </div>
          <Button className="mt-2 bg-primary text-primary-foreground">
            Open Guide
          </Button>
        </button>

        <button
          onClick={() => navigate({ to: "/references/guide-judging-system" })}
          className="group flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-6 text-left shadow-[var(--shadow-soft)] transition hover:border-primary"
        >
          <div
            className="flex h-14 w-14 items-center justify-center rounded-xl text-white shadow-md"
            style={{ background: "var(--gradient-hero)" }}
          >
            <BookOpenCheck className="h-7 w-7" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-primary">
              Guide for studying or teaching the WKF 2 Judges 1 Referee &amp; 1 Kansa Judging System
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Reference guide for the WKF 2 Judges 1 Referee &amp; 1 Kansa Judging System.
            </p>
          </div>
          <Button className="mt-2 bg-primary text-primary-foreground">
            Open Guide
          </Button>
        </button>

        <button
          onClick={() => navigate({ to: "/references/para-karate-kata" })}
          className="group flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-6 text-left shadow-[var(--shadow-soft)] transition hover:border-primary"
        >
          <div
            className="flex h-14 w-14 items-center justify-center rounded-xl text-white shadow-md"
            style={{ background: "var(--gradient-hero)" }}
          >
            <Accessibility className="h-7 w-7" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-primary">
              WORLD KARATE FEDERATION PARA KARATE KATA COMPETITION RULES
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Official Para Karate Kata Competition Rules — adapted regulations for Para Karate athletes.
            </p>
          </div>
          <Button className="mt-2 bg-primary text-primary-foreground">
            Open Guide
          </Button>
        </button>

        <button
          onClick={() => navigate({ to: "/references/guide-kata-rules" })}
          className="group flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-6 text-left shadow-[var(--shadow-soft)] transition hover:border-primary"
        >
          <div
            className="flex h-14 w-14 items-center justify-center rounded-xl text-white shadow-md"
            style={{ background: "var(--gradient-hero)" }}
          >
            <BookOpen className="h-7 w-7" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-primary">
              Guide for studying or teaching the WKF Kata Competition Rules
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Comprehensive study and teaching guide for the WKF Kata Competition Rules.
            </p>
          </div>
          <Button className="mt-2 bg-primary text-primary-foreground">
            Open Guide
          </Button>
        </button>

        <button
          onClick={() => navigate({ to: "/references/guide-para-karate-rules" })}
          className="group flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-6 text-left shadow-[var(--shadow-soft)] transition hover:border-primary"
        >
          <div
            className="flex h-14 w-14 items-center justify-center rounded-xl text-white shadow-md"
            style={{ background: "var(--gradient-hero)" }}
          >
            <Accessibility className="h-7 w-7" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-primary">
              Guide for studying or teaching the WKF Para-Karate Competition Rules
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Reference guide for the WKF Para-Karate Competition Rules.
            </p>
          </div>
          <Button className="mt-2 bg-primary text-primary-foreground">
            Open Guide
          </Button>
        </button>
      </div>
    </div>
  );
}
