import { useState } from "react";
import { Maximize2, RotateCw, ArrowLeft } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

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
  const [reloadKey, setReloadKey] = useState(0);

  if (started) {
    return (
      <div className="mx-auto max-w-6xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="text-2xl">{emoji}</span>
            <h1 className="font-display text-xl font-bold text-primary">{title}</h1>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
              <RotateCw className="mr-1 h-4 w-4" /> Restart
            </Button>
            <a href={url} target="_blank" rel="noopener noreferrer">
              <Button variant="outline" size="sm">
                <Maximize2 className="mr-1 h-4 w-4" /> Fullscreen
              </Button>
            </a>
            <Button size="sm" variant="ghost" onClick={() => setStarted(false)}>
              <ArrowLeft className="mr-1 h-4 w-4" /> Back
            </Button>
          </div>
        </div>
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
          <iframe
            key={reloadKey}
            src={url}
            title={title}
            className="h-[80vh] w-full"
            allow="fullscreen"
          />
        </div>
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
          className="mt-8 bg-[var(--gold)] text-[var(--gold-foreground)] hover:opacity-90"
        >
          Start Exam
        </Button>

        <p className="mt-4 text-xs text-white/50">The exam opens inside the platform.</p>
      </div>
    </div>
  );
}
