import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Clock,
  Trophy,
  AlertCircle,
  Play,
  Settings,
  Timer,
  HelpCircle,
  FileText,
} from "lucide-react";
import type { Question, ExamType, ExamResult, AnswerRecord } from "@/lib/exam-types";
import {
  SIMULATION_QUESTION_COUNT,
  SIMULATION_TIME_OPTIONS,
  PASS_PERCENTAGE,
} from "@/lib/exam-types";
import { useLanguage } from "@/lib/language-provider";
import { useQueryClient } from "@tanstack/react-query";
import { createExamAttempt } from "@/lib/api/exam-attempts";
import { shuffleQuestions } from "@/lib/questions-data";

interface SimulationModeProps {
  questions: Question[];
  examType: ExamType;
  onBack: () => void;
}

type Phase = "setup" | "exam" | "result";

export function SimulationMode({ questions, examType, onBack }: SimulationModeProps) {
  const { language } = useLanguage();
  const qc = useQueryClient();
  const [phase, setPhase] = useState<Phase>("setup");
  const [timePerQuestion, setTimePerQuestion] = useState<number>(15);
  const [examQuestions, setExamQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [result, setResult] = useState<ExamResult | null>(null);
  const [saving, setSaving] = useState(false);
  const startedAtRef = useRef(new Date());
  const [showReview, setShowReview] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const answerRef = useRef(false);

  const t = (ar: string, en: string) => (language === "ar" ? ar : en);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  function handleStartExam() {
    const shuffled = shuffleQuestions(questions).slice(0, SIMULATION_QUESTION_COUNT);
    startedAtRef.current = new Date();
    setExamQuestions(shuffled);
    setCurrentIndex(0);
    setTimeLeft(timePerQuestion);
    answerRef.current = false;
    answersRef.current = [];
    setAnswers([]);
    setShowReview(false);
    setPhase("exam");
  }

  useEffect(() => {
    if (phase !== "exam" || currentIndex >= examQuestions.length || examQuestions.length === 0)
      return;

    setTimeLeft(timePerQuestion);
    answerRef.current = false;
    stopTimer();

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          stopTimer();
          handleTimeUp();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => stopTimer();
  }, [phase, currentIndex, examQuestions.length]);

  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const answersRef = useRef<AnswerRecord[]>([]);
  const questionStartRef = useRef(Date.now());

  function handleTimeUp() {
    const timeSpent = Math.round((Date.now() - questionStartRef.current) / 1000);
    const record: AnswerRecord = {
      questionId: examQuestions[currentIndex].id,
      userAnswer: null,
      correct: false,
      timeSpent,
    };
    setAnswers((prev) => [...prev, record]);
    answersRef.current = [...answersRef.current, record];
    goToNext();
  }

  function handleAnswer(answer: boolean) {
    if (answerRef.current) return;
    answerRef.current = true;
    stopTimer();
    const timeSpent = Math.round((Date.now() - questionStartRef.current) / 1000);
    const correct = answer === examQuestions[currentIndex].correctAnswer;
    const record: AnswerRecord = {
      questionId: examQuestions[currentIndex].id,
      userAnswer: answer,
      correct,
      timeSpent,
    };
    setAnswers((prev) => [...prev, record]);
    answersRef.current = [...answersRef.current, record];
    goToNext();
  }

  function goToNext() {
    if (currentIndex < examQuestions.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      questionStartRef.current = Date.now();
    } else {
      finishExam();
    }
  }

  async function finishExam() {
    stopTimer();
    const currentAnswers = answersRef.current;
    const totalQuestions = examQuestions.length;
    const score = currentAnswers.filter((a) => a.correct).length;
    const percentage = Math.round((score / totalQuestions) * 100);
    const passed = percentage >= PASS_PERCENTAGE;

    const finalResult: ExamResult = {
      score,
      totalQuestions,
      percentage,
      wrong: totalQuestions - score,
      passed,
      answers: currentAnswers,
    };

    setResult(finalResult);
    setSaving(true);

    try {
      await createExamAttempt({
        data: {
          examType,
          score,
          totalQuestions,
          percentage,
          startedAt: startedAtRef.current.toISOString(),
          completedAt: new Date().toISOString(),
        },
      });
      qc.invalidateQueries({ queryKey: ["attempts"] });
    } catch {
      // silent
    } finally {
      setSaving(false);
      setPhase("result");
    }
  }

  function handleEndEarly() {
    if (confirm(t("هل أنت متأكد من إنهاء الاختبار؟", "Are you sure you want to end the exam?"))) {
      finishExam();
    }
  }

  // Setup Phase
  if (phase === "setup") {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div
          className="overflow-hidden rounded-3xl p-8 text-white shadow-[var(--shadow-soft)]"
          style={{ background: "var(--gradient-hero)" }}
        >
          <div className="flex items-start gap-4">
            <div className="flex-shrink-0 rounded-2xl bg-white/15 p-4">
              <Timer className="h-10 w-10 text-[var(--gold)]" />
            </div>
            <div className="flex-1">
              <h1 className="font-display text-3xl font-bold md:text-4xl">
                {t("اختبار المحاكاة", "Simulation Exam")}
              </h1>
              <p className="mt-2 text-white/80">
                {t(
                  "محاكاة واقعية للاختبار الرسمي. أسئلة عشوائية ووقت محدد لكل سؤال.",
                  "Realistic simulation of the official exam. Random questions with a time limit per question.",
                )}
              </p>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Badge className="bg-white/15 text-white hover:bg-white/20">
              {SIMULATION_QUESTION_COUNT} {t("سؤال", "Questions")}
            </Badge>
            <Badge className="bg-white/15 text-white hover:bg-white/20">
              {timePerQuestion}s {t("لكل سؤال", "per question")}
            </Badge>
            <Badge className="bg-white/15 text-white hover:bg-white/20">
              {t("النجاح", "Pass")} {PASS_PERCENTAGE}%
            </Badge>
          </div>
        </div>

        <Card className="border-border shadow-[var(--shadow-soft)]">
          <CardContent className="p-6 space-y-6">
            <div className="flex items-start gap-3">
              <Settings className="h-5 w-5 text-primary mt-0.5" />
              <div>
                <h3 className="font-semibold text-lg">{t("إعدادات الاختبار", "Exam Settings")}</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  {t(
                    "اختر الوقت المخصص لكل سؤال. الأسئلة ستكون عشوائية من بنك الأسئلة.",
                    "Choose the time per question. Questions will be randomly selected from the question bank.",
                  )}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <label className="text-sm font-medium">
                {t("الوقت لكل سؤال:", "Time per question:")}
              </label>
              <div className="flex gap-3">
                {SIMULATION_TIME_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    onClick={() => setTimePerQuestion(opt)}
                    className={`flex-1 rounded-xl border-2 py-4 text-center font-bold text-lg transition-all ${
                      timePerQuestion === opt
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border hover:border-primary/50"
                    }`}
                  >
                    {opt} {t("ثانية", "seconds")}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
              <p className="text-sm font-semibold text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                {t(
                  "ملاحظة: بمجرد بدء الاختبار، لا يمكنك العودة إلى السؤال السابق. يمكنك إنهاء الاختبار في أي وقت.",
                  "Note: Once you start the exam, you cannot go back to the previous question. You can end the exam at any time.",
                )}
              </p>
            </div>

            <Button
              size="lg"
              onClick={handleStartExam}
              className="w-full text-base font-bold hover:opacity-90 sm:w-auto"
              style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
            >
              <Play className="mr-2 h-5 w-5" />
              {t("بدء الاختبار", "Start Exam")}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Exam Phase
  if (phase === "exam") {
    const currentQuestion = examQuestions[currentIndex];
    const progress = ((currentIndex + 1) / examQuestions.length) * 100;
    const timerUrgent = timeLeft <= 5;
    const timerCritical = timeLeft <= 3;

    if (!currentQuestion) return null;

    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-background">
        {/* Header */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-background/95 px-4 shadow-sm backdrop-blur md:px-6">
          <span className="font-display font-semibold text-primary">
            {t("اختبار المحاكاة", "Simulation")}
          </span>

          {/* Timer */}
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
            {timeLeft}s
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">
              {currentIndex + 1}/{examQuestions.length}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleEndEarly}
              className="text-xs text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              {t("إنهاء", "End")}
            </Button>
          </div>
        </div>

        {/* Progress */}
        <div className="h-1 bg-muted">
          <div
            className="h-full bg-primary transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Question Area */}
        <div className="flex-1 flex items-center justify-center p-4 md:p-8">
          <div className="w-full max-w-2xl space-y-8">
            <div className="text-center">
              <Badge variant="outline" className="mb-4">
                {t("السؤال", "Question")} {currentIndex + 1} {t("من", "of")} {examQuestions.length}
              </Badge>
              <div className="space-y-3">
                <p className="text-xl md:text-2xl font-bold leading-relaxed" dir="rtl" lang="ar">
                  {currentQuestion.arabic}
                </p>
                <div className="h-px bg-border/50" />
                <p
                  className="text-base md:text-lg text-muted-foreground leading-relaxed"
                  dir="ltr"
                  lang="en"
                >
                  {currentQuestion.english}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 md:gap-6">
              {currentQuestion.options.map((option, idx) => {
                const isTrue = idx === 0;
                return (
                  <button
                    key={idx}
                    onClick={() => handleAnswer(isTrue)}
                    disabled={answerRef.current}
                    className="h-24 min-h-[4.5rem] sm:h-28 md:h-32 rounded-2xl border-2 border-border text-xl md:text-2xl font-bold transition-all duration-200 hover:border-primary hover:bg-primary/5 hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {option}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Result Phase
  if (phase === "result" && result) {
    if (showReview) {
      return (
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowReview(false)}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              {t("النتيجة", "Result")}
            </Button>
            <Badge variant="outline" className="text-sm">
              {t("مراجعة الإجابات", "Answer Review")}
            </Badge>
          </div>

          <div className="space-y-4">
            {result.answers.map((answer, idx) => {
              const q = examQuestions.find((eq) => eq.id === answer.questionId);
              if (!q) return null;

              return (
                <Card
                  key={idx}
                  className={`border-l-4 ${
                    answer.correct ? "border-l-emerald-500" : "border-l-red-500"
                  } border-border shadow-[var(--shadow-soft)]`}
                >
                  <CardContent className="p-5">
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${
                          answer.correct ? "bg-emerald-500" : "bg-red-500"
                        }`}
                      >
                        {idx + 1}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="space-y-1.5">
                          <p className="font-semibold text-sm leading-relaxed" dir="rtl" lang="ar">
                            {q.arabic}
                          </p>
                          <p
                            className="text-xs text-muted-foreground leading-relaxed"
                            dir="ltr"
                            lang="en"
                          >
                            {q.english}
                          </p>
                        </div>

                        <div className="mt-2 flex flex-wrap gap-2">
                          <Badge
                            variant="outline"
                            className={`text-xs ${
                              answer.correct
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-400"
                                : "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/20 dark:text-red-400"
                            }`}
                          >
                            {answer.correct ? (
                              <>
                                <CheckCircle2 className="h-3 w-3 mr-1" />
                                {t("صحيح", "Correct")}
                              </>
                            ) : (
                              <>
                                <XCircle className="h-3 w-3 mr-1" />
                                {t("خطأ", "Wrong")}
                              </>
                            )}
                          </Badge>

                          {!answer.correct && answer.userAnswer !== null && (
                            <Badge variant="secondary" className="text-xs">
                              {t("إجابتك:", "Your answer:")}{" "}
                              {answer.userAnswer ? q.options[0] : q.options[1]}
                            </Badge>
                          )}

                          <Badge variant="secondary" className="text-xs">
                            <FileText className="h-3 w-3 mr-1" />
                            {t("المادة", "Art.")} {q.reference.article}
                          </Badge>
                        </div>

                        {!answer.correct && (
                          <div className="mt-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground leading-relaxed">
                            <span className="font-semibold">{t("الشرح:", "Explanation:")}</span>{" "}
                            <span lang="ar" dir="rtl">
                              {q.explanation}
                            </span>
                            <br />
                            <span className="text-muted-foreground" lang="en" dir="ltr">
                              {q.english}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <div className="flex justify-center gap-4">
            <Button
              size="lg"
              variant="outline"
              onClick={() => setShowReview(false)}
              className="gap-2"
            >
              <ArrowLeft className="h-5 w-5" />
              {t("العودة للنتيجة", "Back to Result")}
            </Button>
          </div>
        </div>
      );
    }

    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-6 py-12 text-center">
        <div
          className="w-full overflow-hidden rounded-3xl p-10 text-white shadow-[var(--shadow-soft)]"
          style={{ background: "var(--gradient-hero)" }}
        >
          <div className="mb-4 flex justify-center">
            {result.passed ? (
              <Trophy className="h-16 w-16 text-[var(--gold)]" />
            ) : (
              <XCircle className="h-16 w-16 text-red-300" />
            )}
          </div>

          <h1 className="font-display text-3xl font-bold">
            {result.passed
              ? t("تهانينا! لقد نجحت!", "Congratulations! You Passed!")
              : t("انتهى الاختبار", "Exam Completed")}
          </h1>

          <p className="mt-2 text-white/70 text-sm">
            {examType === "kata" ? "Kata" : "Kumite"} {t("امتحان", "Exam")}
          </p>

          <div className="mt-6">
            <div className="text-6xl font-bold text-[var(--gold)]">{result.percentage}%</div>
            <p className="mt-2 text-white/70">
              {result.passed
                ? t("تم حفظ النتيجة في ملفك الشخصي.", "Your score has been saved to your profile.")
                : t(
                    `${PASS_PERCENTAGE}% مطلوب للنجاح. يمكنك المحاولة مرة أخرى.`,
                    `${PASS_PERCENTAGE}% required to pass. You can try again.`,
                  )}
            </p>
          </div>

          <div className="mt-8 grid grid-cols-3 gap-4">
            <div className="rounded-xl bg-white/10 p-4">
              <div className="text-2xl font-bold">{result.score}</div>
              <div className="text-xs text-white/70">{t("صحيح", "Correct")}</div>
            </div>
            <div className="rounded-xl bg-white/10 p-4">
              <div className="text-2xl font-bold">{result.wrong}</div>
              <div className="text-xs text-white/70">{t("خطأ", "Wrong")}</div>
            </div>
            <div className="rounded-xl bg-white/10 p-4">
              <div className="text-2xl font-bold">{result.totalQuestions}</div>
              <div className="text-xs text-white/70">{t("إجمالي", "Total")}</div>
            </div>
          </div>

          {saving && (
            <p className="mt-4 text-sm text-white/60">
              {t("جاري حفظ النتيجة...", "Saving result...")}
            </p>
          )}
        </div>

        <div className="flex flex-wrap justify-center gap-4">
          <Button
            size="lg"
            variant="outline"
            onClick={() => setShowReview(true)}
            className="gap-2 border-2 font-semibold"
          >
            <HelpCircle className="h-5 w-5" />
            {t("مراجعة الإجابات", "Review Answers")}
          </Button>
          <Button
            size="lg"
            variant="outline"
            onClick={onBack}
            className="gap-2 border-2 font-semibold"
          >
            <ArrowLeft className="h-5 w-5" />
            {t("العودة", "Back")}
          </Button>
          <Button
            size="lg"
            onClick={handleStartExam}
            className="gap-2 hover:opacity-90 font-semibold"
            style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
          >
            <Play className="h-5 w-5" />
            {t("إعادة الاختبار", "Retake Exam")}
          </Button>
        </div>
      </div>
    );
  }

  return null;
}
