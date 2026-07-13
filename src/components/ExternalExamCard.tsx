import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  Clock,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  Target,
  Timer,
  ShieldCheck,
  Trophy,
  XCircle,
} from "lucide-react";
import { createExamAttempt } from "@/lib/api/exam-attempts";
import { useQueryClient } from "@tanstack/react-query";

interface ExternalExamCardProps {
  title: string;
  emoji?: string;
  url: string;
  description: string;
  questionCount: number;
  minutes?: number;
  examType?: "kata" | "kumite";
}

type Phase = "pre" | "exam" | "result";

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${pad(m)}:${pad(s)}`;
}

export function ExternalExamCard({
  title,
  url,
  description,
  questionCount,
  minutes = 60,
  examType,
}: ExternalExamCardProps) {
  const [phase, setPhase] = useState<Phase>("pre");
  const [timeLeft, setTimeLeft] = useState(minutes * 60);
  const [startedAt] = useState<Date>(() => new Date());
  const [savingResult, setSavingResult] = useState(false);
  const [savedScore, setSavedScore] = useState<number | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const qc = useQueryClient();

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (phase !== "exam") return;
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          stopTimer();
          finishExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => stopTimer();
  }, [phase]);

  useEffect(() => {
    if (phase !== "exam") return;
    const handler = (event: MessageEvent) => {
      if (event.data && typeof event.data === "object") {
        const { type, score, totalQuestions, percentage, wrong, passed, examType: msgExamType, startedAt: msgStartedAt, completedAt: msgCompletedAt, examMode } = event.data as any;
        if (type === "EXAM_COMPLETE" || type === "exam-complete") {
          stopTimer();
          finishExam({
            score,
            totalQuestions,
            percentage,
            wrong,
            passed,
            examType: msgExamType,
            startedAt: msgStartedAt,
            completedAt: msgCompletedAt,
            examMode,
          });
        }
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [phase]);

  async function finishExam(result?: {
    score?: number;
    totalQuestions?: number;
    percentage?: number;
    wrong?: number;
    passed?: boolean;
    examType?: string;
    startedAt?: string;
    completedAt?: string;
    examMode?: string;
  }) {
    stopTimer();
    setSavingResult(true);
    const completedAt = result?.completedAt ? new Date(result.completedAt) : new Date();
    const pct = result?.percentage ?? null;
    if (pct !== null) setSavedScore(Math.round(pct));

    try {
      const resolvedType =
        examType ?? (title.toLowerCase().includes("kata") ? "kata" : "kumite");
      await createExamAttempt({
        data: {
          examType: resolvedType,
          score: result?.score ?? null,
          totalQuestions: result?.totalQuestions ?? questionCount,
          percentage: pct,
          startedAt: result?.startedAt ?? startedAt.toISOString(),
          completedAt: completedAt.toISOString(),
        },
      });
      qc.invalidateQueries({ queryKey: ["attempts"] });
    } catch {
      // silent
    } finally {
      setSavingResult(false);
    }
    setPhase("result");
  }

  function handleStartExam() {
    setTimeLeft(minutes * 60);
    setSavedScore(null);
    setPhase("exam");
  }

  function handleBackToDashboard() {
    stopTimer();
    setPhase("pre");
  }

  const timerUrgent = timeLeft <= 300;
  const timerCritical = timeLeft <= 60;

  /* PRE-EXAM */
  if (phase === "pre") {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div
          className="overflow-hidden rounded-3xl p-8 text-white shadow-[var(--shadow-soft)]"
          style={{ background: "var(--gradient-hero)" }}
        >
          <div className="flex items-start gap-4">
            <div className="flex-shrink-0 rounded-2xl bg-white/15 p-4">
              <ShieldCheck className="h-10 w-10 text-[var(--gold)]" />
            </div>
            <div className="flex-1">
              <h1 className="font-display text-3xl font-bold md:text-4xl">{title}</h1>
              <p className="mt-2 text-white/80">{description}</p>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <StatBadge icon={<BookOpen className="h-4 w-4" />} label={`${questionCount} Questions`} />
            <StatBadge icon={<Timer className="h-4 w-4" />} label={`${minutes} Minutes`} />
            <StatBadge icon={<Target className="h-4 w-4" />} label="Pass 70%" />
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] space-y-5">
          <h2 className="font-display text-xl font-bold text-primary flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-amber-500" />
            Before You Start — Read Carefully
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <TipCard
              icon={<Clock className="h-5 w-5 text-blue-500" />}
              title="Time Management"
              tips={[
                `You have ${minutes} minutes total`,
                "Timer starts when you click Start",
                "Time cannot be paused once started",
                "Submit before the time runs out",
              ]}
            />
            <TipCard
              icon={<BookOpen className="h-5 w-5 text-emerald-500" />}
              title="Academic Integrity"
              tips={[
                "Answer all questions independently",
                "Read each question carefully",
                "Review your answers before submitting",
                "Each question has one correct answer",
              ]}
            />
            <TipCard
              icon={<Target className="h-5 w-5 text-purple-500" />}
              title="Passing Criteria"
              tips={[
                "Minimum passing score: 70%",
                `${Math.ceil(questionCount * 0.7)} correct answers needed`,
                "Results are saved to your profile",
                "You can retake the exam anytime",
              ]}
            />
            <TipCard
              icon={<CheckCircle2 className="h-5 w-5 text-[var(--gold)]" />}
              title="Technical Tips"
              tips={[
                "Ensure a stable internet connection",
                "Use a desktop or laptop for best experience",
                "Do not refresh the page during exam",
                "Click 'End Exam' to save your score",
              ]}
            />
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
            <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
              Important: Once you click "Start Exam", the countdown timer begins immediately. Make sure you are ready before proceeding.
            </p>
          </div>

          <Button
            size="lg"
            onClick={handleStartExam}
            className="w-full text-base font-bold hover:opacity-90 sm:w-auto"
            style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
          >
            <ShieldCheck className="mr-2 h-5 w-5" />
            Start Exam
          </Button>
        </div>
      </div>
    );
  }

  /* EXAM IN PROGRESS */
  if (phase === "exam") {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-background">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-background/95 px-4 shadow-sm backdrop-blur md:px-6">
          <span className="font-display font-semibold text-primary">{title}</span>

          <div
            className={`flex items-center gap-2 rounded-full px-4 py-1.5 font-mono text-sm font-bold transition-colors ${
              timerCritical
                ? "animate-pulse bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400"
                : timerUrgent
                  ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400"
                  : "bg-muted text-muted-foreground"
            }`}
          >
            <Clock className="h-4 w-4" />
            {formatTime(timeLeft)}
          </div>

          <Button
            variant="destructive"
            size="sm"
            onClick={() => finishExam()}
            className="gap-2"
          >
            <XCircle className="h-4 w-4" />
            End Exam
          </Button>
        </div>

        <iframe
          ref={iframeRef}
          src={url}
          title={title}
          className="flex-1 w-full border-none"
          allow="fullscreen"
        />
      </div>
    );
  }

  /* RESULT PAGE */
  const passed = savedScore !== null && savedScore >= 70;

  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-6 py-12 text-center">
      <div
        className="w-full overflow-hidden rounded-3xl p-10 text-white shadow-[var(--shadow-soft)]"
        style={{ background: "var(--gradient-hero)" }}
      >
        <div className="mb-4 flex justify-center">
          {savedScore !== null ? (
            passed ? (
              <Trophy className="h-16 w-16 text-[var(--gold)]" />
            ) : (
              <XCircle className="h-16 w-16 text-red-300" />
            )
          ) : (
            <CheckCircle2 className="h-16 w-16 text-white/70" />
          )}
        </div>

        <h1 className="font-display text-3xl font-bold">
          {savedScore !== null
            ? passed
              ? "Congratulations! You Passed"
              : "Exam Completed"
            : "Exam Finished"}
        </h1>

        {savedScore !== null && (
          <div className="mt-4">
            <div className="text-6xl font-bold text-[var(--gold)]">{savedScore}%</div>
            <p className="mt-2 text-white/70">
              {passed
                ? "Your score has been saved to your profile."
                : "You need 70% to pass. Score saved — try again anytime."}
            </p>
          </div>
        )}

        {savedScore === null && (
          <p className="mt-4 text-white/70">
            {savingResult ? "Saving your result..." : "Your attempt has been recorded."}
          </p>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-4">
        <Button
          size="lg"
          variant="outline"
          onClick={handleBackToDashboard}
          className="gap-2 border-2 font-semibold"
        >
          <ArrowLeft className="h-5 w-5" />
          Back to Exam Page
        </Button>
        <Button
          size="lg"
          onClick={handleStartExam}
          className="gap-2 hover:opacity-90 font-semibold"
          style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
        >
          <ShieldCheck className="h-5 w-5" />
          Retake Exam
        </Button>
      </div>

      <p className="text-sm text-muted-foreground">
        View your full exam history in your{" "}
        <a href="/profile" className="font-semibold text-primary underline underline-offset-2">
          Profile
        </a>
        .
      </p>
    </div>
  );
}

function StatBadge({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <span className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-sm font-medium text-white">
      {icon}
      {label}
    </span>
  );
}

function TipCard({
  icon,
  title,
  tips,
}: {
  icon: React.ReactNode;
  title: string;
  tips: string[];
}) {
  return (
    <div className="rounded-xl border border-border bg-background p-4 space-y-2">
      <div className="flex items-center gap-2 font-semibold text-primary">
        {icon}
        {title}
      </div>
      <ul className="space-y-1">
        {tips.map((tip) => (
          <li key={tip} className="flex items-start gap-2 text-sm text-muted-foreground">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
            {tip}
          </li>
        ))}
      </ul>
    </div>
  );
}
