import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  XCircle,
  Clock,
  HelpCircle,
  FileText,
  Trophy,
} from "lucide-react";
import type { Question, ExamType, ExamResult } from "@/lib/exam-types";
import { TRAINING_TIME_PER_QUESTION } from "@/lib/exam-types";
import { useLanguage } from "@/lib/language-provider";
import { useQueryClient } from "@tanstack/react-query";
import { createExamAttempt } from "@/lib/api/exam-attempts";

interface TrainingModeProps {
  questions: Question[];
  examType: ExamType;
  onBack: () => void;
}

export function TrainingMode({ questions, examType, onBack }: TrainingModeProps) {
  const { language } = useLanguage();
  const qc = useQueryClient();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<boolean | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TRAINING_TIME_PER_QUESTION);
  const [answers, setAnswers] = useState<
    Array<{ questionId: number; correct: boolean; timeSpent: number }>
  >([]);
  const [finished, setFinished] = useState(false);
  const [result, setResult] = useState<ExamResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [startedAt] = useState(() => new Date());
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const questionStartTime = useRef(Date.now());
  const showResultRef = useRef(false);
  const currentQuestionRef = useRef<Question | null>(null);
  const answersRef = useRef<Array<{ questionId: number; correct: boolean; timeSpent: number }>>([]);
  const touchStartX = useRef(0);

  const currentQuestion = questions[currentIndex];
  currentQuestionRef.current = currentQuestion;

  const totalQuestions = questions.length;
  const progress = finished ? 100 : ((currentIndex + 1) / totalQuestions) * 100;

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const handleSubmitAnswer = useCallback(
    (answer: boolean | null) => {
      const q = currentQuestionRef.current;
      if (!q) return;
      if (showResultRef.current) return;
      stopTimer();
      const timeSpent = Math.round((Date.now() - questionStartTime.current) / 1000);
      const correct = answer === q.correctAnswer;
      setSelectedAnswer(answer);
      setShowResult(true);
      showResultRef.current = true;

      const record = { questionId: q.id, correct, timeSpent };
      setAnswers((prev) => [...prev, record]);
      answersRef.current = [...answersRef.current, record];
    },
    [stopTimer],
  );

  const handleSubmitAnswerRef = useRef(handleSubmitAnswer);
  handleSubmitAnswerRef.current = handleSubmitAnswer;

  useEffect(() => {
    if (finished) return;

    setTimeLeft(TRAINING_TIME_PER_QUESTION);
    setSelectedAnswer(null);
    setShowResult(false);
    showResultRef.current = false;
    questionStartTime.current = Date.now();
    stopTimer();

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          stopTimer();
          handleSubmitAnswerRef.current(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => stopTimer();
  }, [currentIndex, stopTimer, finished]);

  const handleNext = () => {
    if (currentIndex < totalQuestions - 1) {
      setCurrentIndex((prev) => prev + 1);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const handleFinish = async () => {
    stopTimer();
    const currentAnswers = answersRef.current;
    const totalCorrect = currentAnswers.filter((a) => a.correct).length;
    const percentage = Math.round((totalCorrect / totalQuestions) * 100);
    const passed = percentage >= 70;

    const finalResult: ExamResult = {
      score: totalCorrect,
      totalQuestions,
      percentage,
      wrong: totalQuestions - totalCorrect,
      passed,
      answers: currentAnswers.map((a) => ({
        questionId: a.questionId,
        userAnswer: null,
        correct: a.correct,
        timeSpent: a.timeSpent,
      })),
    };

    setResult(finalResult);
    setFinished(true);
    setSaving(true);

    try {
      await createExamAttempt({
        data: {
          examType,
          score: totalCorrect,
          totalQuestions,
          percentage,
          startedAt: startedAt.toISOString(),
          completedAt: new Date().toISOString(),
        },
      });
      qc.invalidateQueries({ queryKey: ["attempts"] });
    } catch {
      // silent
    } finally {
      setSaving(false);
    }
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (finished) return;

      if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        handlePrev();
      } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        if (showResult) handleNext();
      } else if (e.key === "1" && !showResult) {
        handleSubmitAnswer(true);
      } else if (e.key === "2" && !showResult) {
        handleSubmitAnswer(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentIndex, showResult, finished]);

  // Touch/swipe navigation
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    const minSwipe = 50;

    if (Math.abs(diff) > minSwipe) {
      if (diff > 0) {
        if (showResult) handleNext();
      } else {
        handlePrev();
      }
    }
  };

  const timeUrgent = timeLeft <= 5;
  const totalCorrect = answers.filter((a) => a.correct).length;

  const t = (ar: string, en: string) => (language === "ar" ? ar : en);

  const isLastQuestion = currentIndex === totalQuestions - 1;

  // Result Screen
  if (finished && result) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div
          className="overflow-hidden rounded-3xl p-8 text-white shadow-[var(--shadow-soft)]"
          style={{ background: "var(--gradient-hero)" }}
        >
          <div className="mb-4 flex justify-center">
            {result.passed ? (
              <Trophy className="h-16 w-16 text-[var(--gold)]" />
            ) : (
              <XCircle className="h-16 w-16 text-red-300" />
            )}
          </div>

          <h1 className="font-display text-3xl font-bold text-center">
            {t("نتيجة التدريب", "Training Result")}
          </h1>

          <div className="mt-6 text-center">
            <div className="text-6xl font-bold text-[var(--gold)]">{result.percentage}%</div>
            <p className="mt-2 text-white/70">
              {result.score} {t("من", "of")} {result.totalQuestions} {t("سؤال", "questions")}
            </p>
            <p className="text-xs text-white/50 mt-1">
              {examType === "kata" ? "Kata" : "Kumite"} {t("امتحان", "Exam")}
            </p>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-4">
            <div className="rounded-xl bg-white/10 p-4 text-center">
              <div className="text-2xl font-bold">{result.score}</div>
              <div className="text-xs text-white/70">{t("صحيح", "Correct")}</div>
            </div>
            <div className="rounded-xl bg-white/10 p-4 text-center">
              <div className="text-2xl font-bold">{result.wrong}</div>
              <div className="text-xs text-white/70">{t("خطأ", "Wrong")}</div>
            </div>
          </div>

          {saving && (
            <p className="text-center text-sm text-white/60 mt-4">
              {t("جاري حفظ النتيجة...", "Saving result...")}
            </p>
          )}
        </div>

        <div className="flex justify-center gap-4">
          <Button size="lg" variant="outline" onClick={onBack} className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            {t("العودة", "Back")}
          </Button>
        </div>
      </div>
    );
  }

  if (!currentQuestion) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <p className="text-muted-foreground">
          {t("جاري تحميل الأسئلة...", "Loading questions...")}
        </p>
      </div>
    );
  }

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="mx-auto max-w-3xl space-y-4"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <Button variant="ghost" size="sm" onClick={onBack} className="gap-2">
          <ArrowLeft className="h-4 w-4" />
          {t("رجوع", "Back")}
        </Button>
        <Badge variant="outline" className="text-sm font-medium px-3 py-1">
          <BookOpen className="h-3.5 w-3.5 mr-1.5" />
          {t("تدريب", "Training")}
        </Badge>
        <Button variant="outline" size="sm" onClick={handleFinish} className="gap-2 text-xs">
          {t("إنهاء", "Finish")}
        </Button>
      </div>

      {/* Progress */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            {t("السؤال", "Question")} {currentIndex + 1} {t("من", "of")} {totalQuestions}
          </span>
          <span className="font-semibold text-primary">
            {t("صحيح", "Correct")}: {totalCorrect}
          </span>
        </div>
        <Progress value={progress} className="h-2" />
      </div>

      {/* Timer */}
      <div
        className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-2 text-center ${
          timeUrgent
            ? "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/30"
            : "border-border bg-muted/50"
        }`}
      >
        <Clock
          className={`h-4 w-4 ${
            timeUrgent ? "text-red-500 animate-pulse" : "text-muted-foreground"
          }`}
        />
        <span
          className={`font-mono text-lg font-bold ${
            timeUrgent ? "text-red-600 dark:text-red-400" : "text-foreground"
          }`}
        >
          {timeLeft}s
        </span>
      </div>

      {/* Question Card */}
      <Card className="border-border shadow-[var(--shadow-soft)]">
        <CardContent className="p-6 md:p-8">
          <div className="mb-6 flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
              {currentIndex + 1}
            </div>
            <div className="pt-1 space-y-2">
              <p className="text-lg font-semibold leading-relaxed" dir="rtl" lang="ar">
                {currentQuestion.arabic}
              </p>
              <div className="h-px bg-border/50" />
              <p className="text-base text-muted-foreground leading-relaxed" dir="ltr" lang="en">
                {currentQuestion.english}
              </p>
            </div>
          </div>

          {/* Answer Buttons */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
            {currentQuestion.options.map((option, idx) => {
              const isCorrect =
                idx === 0 ? currentQuestion.correctAnswer : !currentQuestion.correctAnswer;
              const isSelected =
                selectedAnswer !== null &&
                ((idx === 0 && selectedAnswer === true) || (idx === 1 && selectedAnswer === false));
              let buttonClass = "h-20 text-lg font-bold border-2 transition-all duration-200 ";

              if (!showResult) {
                buttonClass += "hover:border-primary/50 hover:bg-primary/5";
              } else {
                if (isCorrect) {
                  buttonClass +=
                    "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400";
                } else if (isSelected) {
                  buttonClass +=
                    "border-red-500 bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400";
                } else {
                  buttonClass += "border-border opacity-50";
                }
              }

              return (
                <button
                  key={idx}
                  onClick={() => !showResult && handleSubmitAnswer(idx === 0 ? true : false)}
                  disabled={showResult}
                  className={buttonClass}
                >
                  {option}
                  {showResult && isCorrect && (
                    <CheckCircle2 className="mx-auto mt-1 h-5 w-5 text-emerald-500" />
                  )}
                  {showResult && isSelected && !isCorrect && (
                    <XCircle className="mx-auto mt-1 h-5 w-5 text-red-500" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Result / Explanation */}
          {showResult && (
            <div className="mt-6 space-y-4 rounded-xl border p-5">
              <div className="flex items-center gap-2">
                {selectedAnswer === currentQuestion.correctAnswer ? (
                  <>
                    <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {t("إجابة صحيحة! ✅", "Correct Answer! ✅")}
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-5 w-5 text-red-500" />
                    <span className="font-bold text-red-600 dark:text-red-400">
                      {t("إجابة خاطئة", "Wrong Answer")}
                    </span>
                  </>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <h4 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
                    <HelpCircle className="h-4 w-4" />
                    {t("الشرح", "Explanation")}
                  </h4>
                  <div className="space-y-2">
                    <p className="text-sm leading-relaxed" dir="rtl" lang="ar">
                      {currentQuestion.explanation}
                    </p>
                    <div className="h-px bg-border/30" />
                    <p
                      className="text-sm text-muted-foreground leading-relaxed"
                      dir="ltr"
                      lang="en"
                    >
                      {currentQuestion.english}
                    </p>
                  </div>
                </div>

                <div>
                  <h4 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
                    <FileText className="h-4 w-4" />
                    {t("المرجع", "Reference")}
                  </h4>
                  <Badge variant="secondary" className="text-xs">
                    {t("المادة", "Article")} {currentQuestion.reference.article} &mdash;{" "}
                    {t("صفحة", "Page")} {currentQuestion.reference.page}
                  </Badge>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Navigation */}
      <div className="flex items-center justify-between gap-4">
        <Button
          variant="outline"
          onClick={handlePrev}
          disabled={currentIndex === 0}
          className="gap-2"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("السابق", "Previous")}
        </Button>

        {showResult ? (
          isLastQuestion ? (
            <Button
              onClick={handleFinish}
              className="gap-2"
              style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
            >
              <CheckCircle2 className="h-4 w-4" />
              {t("إنهاء التدريب", "Finish Training")}
            </Button>
          ) : (
            <Button onClick={handleNext} className="gap-2">
              {t("التالي", "Next")}
              <ArrowRight className="h-4 w-4" />
            </Button>
          )
        ) : (
          <Button variant="ghost" disabled className="text-muted-foreground">
            {t("اختر إجابة للمتابعة", "Select an answer to continue")}
          </Button>
        )}
      </div>
    </div>
  );
}
