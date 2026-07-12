import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ClipboardCheck } from "lucide-react";

export function ExamPlaceholder({ title, emoji }: { title: string; emoji: string }) {
  return (
    <div className="mx-auto grid min-h-[60vh] max-w-2xl place-items-center">
      <div
        className="w-full rounded-3xl border border-transparent p-10 text-center text-white shadow-[var(--shadow-soft)]"
        style={{ background: "var(--gradient-hero)" }}
      >
        <div className="text-5xl">{emoji}</div>
        <h1 className="mt-4 font-display text-3xl font-bold">{title}</h1>
        <div className="mx-auto mt-4 flex max-w-md flex-wrap justify-center gap-2 text-xs text-white/80">
          <span className="rounded-full bg-white/10 px-3 py-1">
            <ClipboardCheck className="mr-1 inline h-3 w-3" />
            137 Questions
          </span>
          <span className="rounded-full bg-white/10 px-3 py-1">⏱ 60 Minutes</span>
          <span className="rounded-full bg-white/10 px-3 py-1">🎯 Pass 70%</span>
        </div>
        <p className="mx-auto mt-6 max-w-md text-white/70">
          The exam engine will load here. This route is reserved for the official
          examination system.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link to="/dashboard">
            <Button variant="outline" className="border-white/30 bg-white/10 text-white hover:bg-white/20">
              <ArrowLeft className="mr-1 h-4 w-4" /> Back to Dashboard
            </Button>
          </Link>
          <Button className="hover:opacity-90" disabled style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}>
            Start Exam
          </Button>
        </div>
      </div>
    </div>
  );
}
