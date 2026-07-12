import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";

export function ExternalExamCard({
  title,
  emoji,
  url,
  description,
  questionCount,
  minutes = 60,
}: {
  title: string;
  emoji: string;
  url: string;
  description: string;
  questionCount: number;
  minutes?: number;
}) {
  const [started, setStarted] = useState(false);

  if (started) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-background">
        <div className="flex h-14 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur md:px-6">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setStarted(false)}
              aria-label="Exit exam"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <span className="font-display font-semibold text-primary">{title}</span>
          </div>
          <span className="text-xs text-muted-foreground">Exam in progress</span>
        </div>
        <iframe
          src={url}
          title={title}
          className="flex-1 w-full border-none"
          allow="fullscreen"
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div
        className="overflow-hidden rounded-3xl border border-transparent p-10 text-white shadow-[var(--shadow-soft)]"
        style={{ background: "var(--gradient-hero)" }}
      >
        <div className="text-5xl">{emoji}</div>
        <h1 className="mt-4 font-display text-3xl font-bold md:text-4xl">{title}</h1>
        <p className="mt-3 max-w-xl text-white/80">{description}</p>

        <div className="mt-6 flex flex-wrap gap-3 text-xs text-white/80">
          <span className="rounded-full bg-white/10 px-3 py-1">📋 {questionCount} Questions</span>
          <span className="rounded-full bg-white/10 px-3 py-1">⏱ {minutes} Minutes</span>
          <span className="rounded-full bg-white/10 px-3 py-1">🎯 Pass 70%</span>
        </div>

        <Button
          size="lg"
          onClick={() => setStarted(true)}
          className="mt-8 hover:opacity-90"
          style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
        >
          Start Exam
        </Button>

        <p className="mt-4 text-xs text-white/50">The exam opens inside the platform.</p>
      </div>
    </div>
  );
}
