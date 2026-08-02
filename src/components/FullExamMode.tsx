import { useState, useRef, useEffect, useCallback, memo } from "react";
import type { TouchEvent as ReactTouchEvent } from "react";
import { useLanguage } from "@/lib/language-provider";
import { useQueryClient } from "@tanstack/react-query";
import { createExamAttempt } from "@/lib/api/exam-attempts";
import type { Question, ExamType, ExamResult, AnswerRecord } from "@/lib/exam-types";
import { PASS_PERCENTAGE } from "@/lib/exam-types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  HelpCircle,
  FileText,
  Trophy,
  List,
  ChevronLeft,
  ChevronRight,
  Grid3X3,
  BarChart3,
  AlertCircle,
} from "lucide-react";

interface FullExamModeProps {
  questions: Question[];
  examType: ExamType;
  onBack: () => void;
}

export function FullExamMode({ questions, examType, onBack }: FullExamModeProps) {
  const { language } = useLanguage();
  const qc = useQueryClient();
  const t = (ar: string, en: string) => (language === "ar" ? ar : en);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [finished, setFinished] = useState(false);
  const [result, setResult] = useState<ExamResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [showReview, setShowReview] = useState(false);

  const totalQuestions = questions?.length ?? 0;
  const currentQuestion = totalQuestions > 0 ? questions[currentIndex] : undefined;
  const startedAt = useRef(new Date());
  const touchStartX = useRef(0);
  const touchStartY = useRef(0);

  const currentAnswered = answers.find((a) => a.questionId === currentQuestion?.id);
  const showResult = !!currentAnswered;
  const totalCorrect = answers.filter((a) => a.correct).length;
  const progress = totalQuestions > 0 ? ((currentIndex + 1) / totalQuestions) * 100 : 0;

  const handleSubmitAnswer = useCallback(
    (answer: boolean) => {
      if (showResult || !currentQuestion) return;
      const correct = answer === currentQuestion.correctAnswer;
      const record: AnswerRecord = {
        questionId: currentQuestion.id,
        userAnswer: answer,
        correct,
        timeSpent: 0,
      };
      setAnswers((prev) => [...prev, record]);
    },
    [currentQuestion, showResult],
  );

  const handleNext = useCallback(() => {
    if (currentIndex < totalQuestions - 1) {
      setCurrentIndex((prev) => prev + 1);
    }
  }, [currentIndex, totalQuestions]);

  const handlePrev = useCallback(() => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  }, [currentIndex]);

  const handleJumpTo = useCallback((index: number) => {
    setCurrentIndex(index);
    setNavOpen(false);
  }, []);

  const handleFinish = async () => {
    const totalCorrect = answers.filter((a) => a.correct).length;
    const percentage = Math.round((totalCorrect / totalQuestions) * 100);
    const passed = percentage >= PASS_PERCENTAGE;

    const finalResult: ExamResult = {
      score: totalCorrect,
      totalQuestions,
      percentage,
      wrong: totalQuestions - totalCorrect,
      passed,
      answers: answers.map((a) => ({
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
          startedAt: startedAt.current.toISOString(),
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
  }, [finished, handlePrev, handleNext, showResult, handleSubmitAnswer]);

  const handleTouchStart = (e: ReactTouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: ReactTouchEvent) => {
    const diffX = touchStartX.current - e.changedTouches[0].clientX;
    const diffY = touchStartY.current - e.changedTouches[0].clientY;
    const minSwipe = 50;

    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > minSwipe) {
      if (diffX > 0) {
        if (showResult) handleNext();
      } else {
        handlePrev();
      }
    }
  };

  if (totalQuestions === 0) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-2xl items-center justify-center">
        <div className="text-center space-y-4">
          <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
          <p className="text-red-500 font-semibold">
            {t("لا توجد أسئلة متاحة", "No questions available")}
          </p>
          <Button onClick={onBack} variant="outline" className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            {t("العودة", "Back")}
          </Button>
        </div>
      </div>
    );
  }

  if (finished && result) {
    if (showReview) {
      return (
        <div className="mx-auto max-w-4xl space-y-6 px-4 pb-8">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowReview(false)}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              {t("العودة للنتيجة", "Back to Result")}
            </Button>
            <h1 className="font-display text-xl font-bold">
              {t("مراجعة الإجابات", "Review Answers")}
            </h1>
          </div>

          <div className="space-y-4">
            {questions.map((q, idx) => {
              const answer = answers.find((a) => a.questionId === q.id);
              const statusColor = answer?.correct ? "emerald" : answer ? "red" : "amber";
              return (
                <Card
                  key={idx}
                  className={`border-l-4 ${
                    statusColor === "emerald"
                      ? "border-l-emerald-500"
                      : statusColor === "red"
                        ? "border-l-red-500"
                        : "border-l-amber-500"
                  } border-border shadow-[var(--shadow-soft)] transition-all hover:shadow-md`}
                >
                  <CardContent className="p-5">
                    <div className="flex items-start gap-3">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white shadow-sm ${
                          statusColor === "emerald"
                            ? "bg-emerald-500"
                            : statusColor === "red"
                              ? "bg-red-500"
                              : "bg-amber-500"
                        }`}
                      >
                        {idx + 1}
                      </div>
                      <div className="flex-1 min-w-0 space-y-3">
                        <div className="space-y-1">
                          <p
                            className="font-bold text-base leading-relaxed text-foreground"
                            dir="rtl"
                            lang="ar"
                          >
                            {q.arabic}
                          </p>
                          <p
                            className="text-sm text-muted-foreground leading-relaxed italic"
                            dir="ltr"
                            lang="en"
                          >
                            {q.english}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={
                              statusColor === "emerald"
                                ? "default"
                                : statusColor === "red"
                                  ? "destructive"
                                  : "secondary"
                            }
                            className="text-xs px-2 py-0.5"
                          >
                            {statusColor === "emerald" ? (
                              <CheckCircle2 className="h-3 w-3 mr-1" />
                            ) : statusColor === "red" ? (
                              <XCircle className="h-3 w-3 mr-1" />
                            ) : (
                              <AlertCircle className="h-3 w-3 mr-1" />
                            )}
                            {statusColor === "emerald"
                              ? t("إجابة صحيحة", "Correct")
                              : statusColor === "red"
                                ? t("إجابة خاطئة", "Wrong")
                                : t("لم يجب", "Unanswered")}
                          </Badge>

                          <Badge variant="outline" className="text-xs bg-background">
                            <FileText className="h-3 w-3 mr-1" />
                            {t("المادة", "Art.")} {q.reference.article}
                          </Badge>
                        </div>

                        <div className="rounded-xl bg-muted/40 p-4 text-sm leading-relaxed border border-border/50">
                          <div className="flex items-center gap-2 mb-2 text-primary font-semibold">
                            <HelpCircle className="h-4 w-4" />
                            {t("الشرح والتوضيح", "Explanation")}
                          </div>
                          <p className="text-foreground leading-relaxed" dir="rtl" lang="ar">
                            {q.explanation}
                          </p>
                        </div>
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
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-6 py-12 px-4 text-center">
        <div
          className="w-full overflow-hidden rounded-3xl p-8 sm:p-10 text-white shadow-[var(--shadow-soft)]"
          style={{ background: "var(--gradient-hero)" }}
        >
          <div className="mb-4 flex justify-center">
            {result.passed ? (
              <Trophy className="h-16 w-16 sm:h-20 sm:w-20 text-[var(--gold)]" />
            ) : (
              <XCircle className="h-16 w-16 sm:h-20 sm:w-20 text-red-300" />
            )}
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-bold">
            {result.passed
              ? t("تهانينا! لقد نجحت!", "Congratulations! You Passed!")
              : t("انتهى الامتحان", "Exam Completed")}
          </h1>

          <p className="mt-2 text-white/70 text-sm">
            {examType === "kata" ? "Kata" : "Kumite"} {t("امتحان شامل", "Full Exam")}
          </p>

          <div className="mt-6">
            <div className="text-5xl sm:text-6xl font-bold text-[var(--gold)]">
              {result.percentage}%
            </div>
            <p className="mt-2 text-white/70">
              {result.passed
                ? t("تم حفظ النتيجة في ملفك الشخصي.", "Your score has been saved to your profile.")
                : t(
                    `${PASS_PERCENTAGE}% مطلوب للنجاح. يمكنك المحاولة مرة أخرى.`,
                    `${PASS_PERCENTAGE}% required to pass. You can try again.`,
                  )}
            </p>
          </div>

          <div className="mt-8 grid grid-cols-3 gap-3 sm:gap-4">
            <div className="rounded-xl bg-white/10 p-4 sm:p-5 backdrop-blur-sm">
              <div className="text-2xl sm:text-3xl font-bold text-emerald-300">{result.score}</div>
              <div className="text-xs text-white/70">{t("صحيح", "Correct")}</div>
            </div>
            <div className="rounded-xl bg-white/10 p-4 sm:p-5 backdrop-blur-sm">
              <div className="text-2xl sm:text-3xl font-bold text-red-300">{result.wrong}</div>
              <div className="text-xs text-white/70">{t("خطأ", "Wrong")}</div>
            </div>
            <div className="rounded-xl bg-white/10 p-4 sm:p-5 backdrop-blur-sm">
              <div className="text-2xl sm:text-3xl font-bold text-white">
                {result.totalQuestions}
              </div>
              <div className="text-xs text-white/70">{t("إجمالي", "Total")}</div>
            </div>
          </div>

          {!result.passed && (
            <div className="mt-4 rounded-lg bg-red-500/20 p-3 text-sm text-red-200 border border-red-500/30">
              {t(
                `نحتاج ${PASS_PERCENTAGE}% للنجاح. الفرق:`,
                `Need ${PASS_PERCENTAGE}% to pass. Difference:`,
              )}{" "}
              <span className="font-bold">{Math.max(0, PASS_PERCENTAGE - result.percentage)}%</span>
            </div>
          )}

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
        </div>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center space-y-4">
          <AlertCircle className="h-12 w-12 mx-auto text-muted-foreground" />
          <p className="text-lg text-muted-foreground">
            {t("لا توجد أسئلة متاحة حالياً", "No questions available")}
          </p>
          <Button variant="outline" onClick={onBack}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            {t("العودة", "Go Back")}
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

  const NavigationGrid = memo(({ inSheet = false }: { inSheet?: boolean }) => (
    <div className={inSheet ? "p-2" : "p-3"}>
      <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-1.5">
        {questions.map((q, idx) => {
          const answer = answers.find((a) => a.questionId === q.id);
          let btnClass =
            "w-full aspect-square rounded-lg text-xs font-bold transition-all duration-150 border-2 flex items-center justify-center";

          if (idx === currentIndex) {
            btnClass += " border-primary bg-primary/10 text-primary ring-2 ring-primary/30";
          } else if (answer?.correct) {
            btnClass +=
              " border-emerald-400 bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400";
          } else if (answer && !answer.correct) {
            btnClass +=
              " border-red-400 bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-400";
          } else {
            btnClass +=
              " border-border bg-card text-muted-foreground hover:border-primary/50 hover:bg-primary/5";
          }

          return (
            <button
              key={idx}
              onClick={() => handleJumpTo(idx)}
              className={btnClass}
              title={`${t("سؤال", "Question")} ${idx + 1}`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>
    </div>
  ));

  return (
    <div
      className="mx-auto max-w-7xl px-2 sm:px-4 lg:px-6"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="flex gap-4 lg:gap-6">
        <div className="hidden lg:block w-56 xl:w-64 2xl:w-72 shrink-0">
          <div className="sticky top-4 rounded-xl border border-border bg-card shadow-[var(--shadow-soft)]">
            <div className="border-b border-border px-3 xl:px-4 py-3">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <Grid3X3 className="h-4 w-4" />
                {t("الأسئلة", "Questions")}
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                {answers.length}/{totalQuestions} {t("تم الإجابة", "answered")}
              </p>
            </div>
            <div
              className="overflow-y-auto max-h-[calc(100vh-12rem)]"
              style={{ overflowY: "auto" }}
            >
              <NavigationGrid />
            </div>
            <div className="border-t border-border p-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="inline-block w-3 h-3 rounded border-2 border-emerald-400 bg-emerald-50" />
                {t("صحيح", "Correct")}
                <span className="inline-block w-3 h-3 rounded border-2 border-red-400 bg-red-50 ml-2" />
                {t("خطأ", "Wrong")}
                <span className="inline-block w-3 h-3 rounded border-2 border-border bg-card ml-2" />
                {t("لم يجب", "Unanswered")}
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-3 sm:space-y-4 pb-8">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <Button variant="ghost" size="sm" onClick={onBack} className="gap-2 shrink-0">
              <ArrowLeft className="h-4 w-4" />
              {t("رجوع", "Back")}
            </Button>

            <Badge variant="secondary" className="text-sm font-medium px-3 py-1.5 gap-1.5">
              <BarChart3 className="h-3.5 w-3.5" />
              {t("صحيح", "Correct")}: {totalCorrect}/{totalQuestions}
            </Badge>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>
                {t("السؤال", "Question")} {currentIndex + 1} {t("من", "of")} {totalQuestions}
              </span>
              <span className="font-semibold text-primary">{Math.round(progress)}%</span>
            </div>
            <Progress value={progress} className="h-2" />
          </div>

          <Card className="border-border shadow-[var(--shadow-soft)]">
            <CardContent className="p-4 sm:p-6 md:p-8">
              <div className="mb-4 sm:mb-6 flex items-start gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                  {currentIndex + 1}
                </div>
                <div className="pt-1 space-y-2 flex-1">
                  <p
                    className="text-base sm:text-lg font-semibold leading-relaxed"
                    dir="rtl"
                    lang="ar"
                  >
                    {currentQuestion.arabic}
                  </p>
                  <div className="h-px bg-border/50" />
                  <p
                    className="text-sm sm:text-base text-muted-foreground leading-relaxed"
                    dir="ltr"
                    lang="en"
                  >
                    {currentQuestion.english}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                {currentQuestion.options.map((option, idx) => {
                  const isCorrect =
                    idx === 0 ? currentQuestion.correctAnswer : !currentQuestion.correctAnswer;
                  const isSelected =
                    currentAnswered != null &&
                    ((idx === 0 && currentAnswered.userAnswer === true) ||
                      (idx === 1 && currentAnswered.userAnswer === false));
                  let buttonClass =
                    "relative h-auto min-h-[3.5rem] sm:min-h-[5rem] text-base sm:text-lg font-bold border-2 transition-all duration-200 rounded-xl p-3 sm:p-4 flex flex-col items-center justify-center ";

                  if (!showResult) {
                    buttonClass +=
                      "hover:border-primary/50 hover:bg-primary/5 cursor-pointer border-border bg-card";
                  } else if (isCorrect) {
                    buttonClass +=
                      "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400";
                  } else if (isSelected) {
                    buttonClass +=
                      "border-red-500 bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400";
                  } else {
                    buttonClass += "border-border opacity-40 bg-card";
                  }

                  return (
                    <button
                      key={idx}
                      onClick={() => !showResult && handleSubmitAnswer(idx === 0 ? true : false)}
                      disabled={showResult}
                      className={buttonClass}
                    >
                      <span>{option}</span>
                      {showResult && isCorrect && (
                        <CheckCircle2 className="mt-1.5 h-5 w-5 text-emerald-500 shrink-0" />
                      )}
                      {showResult && isSelected && !isCorrect && (
                        <XCircle className="mt-1.5 h-5 w-5 text-red-500 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {showResult && currentAnswered && (
                <div className="mt-4 sm:mt-6 space-y-4 rounded-xl border p-4 sm:p-5">
                  <div className="flex items-center gap-2">
                    {currentAnswered.correct ? (
                      <>
                        <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {t("إجابة صحيحة! ✅", "Correct Answer! ✅")}
                        </span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-5 w-5 text-red-500 shrink-0" />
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
                      <p
                        className="text-sm leading-relaxed rounded-lg bg-muted/40 p-3 border border-border/50"
                        dir="rtl"
                        lang="ar"
                      >
                        {currentQuestion.explanation}
                      </p>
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

          <div className="flex items-center justify-between gap-4">
            <Button
              variant="outline"
              size="sm"
              onClick={handlePrev}
              disabled={currentIndex === 0}
              className="gap-2"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">{t("السابق", "Previous")}</span>
            </Button>

            <div className="flex items-center gap-2">
              <Sheet open={navOpen} onOpenChange={setNavOpen}>
                <SheetTrigger asChild>
                  <Button variant="outline" size="icon" className="lg:hidden">
                    <List className="h-4 w-4" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-[280px] sm:w-[320px]">
                  <SheetHeader>
                    <SheetTitle className="flex items-center gap-2">
                      <Grid3X3 className="h-4 w-4" />
                      {t("الأسئلة", "Questions")}
                      <span className="text-sm font-normal text-muted-foreground">
                        ({answers.length}/{totalQuestions})
                      </span>
                    </SheetTitle>
                  </SheetHeader>
                  <div className="mt-4">
                    <div
                      className="overflow-y-auto h-[calc(100vh-8rem)]"
                      style={{ overflowY: "auto" }}
                    >
                      <NavigationGrid inSheet />
                    </div>
                    <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="inline-block w-3 h-3 rounded border-2 border-emerald-400 bg-emerald-50" />
                      {t("صحيح", "Correct")}
                      <span className="inline-block w-3 h-3 rounded border-2 border-red-400 bg-red-50 ml-2" />
                      {t("خطأ", "Wrong")}
                      <span className="inline-block w-3 h-3 rounded border-2 border-border bg-card ml-2" />
                      {t("لم يجب", "Unanswered")}
                    </div>
                  </div>
                </SheetContent>
              </Sheet>

              <Button variant="outline" size="sm" onClick={handleFinish} className="gap-2">
                {t("إنهاء", "Finish")}
              </Button>
            </div>

            {showResult ? (
              currentIndex === totalQuestions - 1 ? (
                <Button
                  size="sm"
                  onClick={handleFinish}
                  className="gap-2"
                  style={{ backgroundColor: "var(--gold)", color: "var(--gold-foreground)" }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {t("إنهاء الامتحان", "Finish Exam")}
                </Button>
              ) : (
                <Button size="sm" onClick={handleNext} className="gap-2">
                  <span className="hidden sm:inline">{t("التالي", "Next")}</span>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              )
            ) : (
              <Button size="sm" variant="ghost" disabled className="text-muted-foreground">
                {t("اختر إجابة للمتابعة", "Select an answer")}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
