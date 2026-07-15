import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  BookOpen,
  Target,
  Clock,
  AlertCircle,
  ShieldCheck,
  GraduationCap,
  Swords,
  Loader2,
  FileStack,
} from "lucide-react";
import { useLanguage } from "@/lib/language-provider";
import { loadQuestions } from "@/lib/questions-data";
import { TrainingMode } from "./TrainingMode";
import { SimulationMode } from "./SimulationMode";
import { FullExamMode } from "./FullExamMode";
import type { Question, ExamType } from "@/lib/exam-types";
import { TRAINING_TIME_PER_QUESTION, SIMULATION_QUESTION_COUNT } from "@/lib/exam-types";

interface ExamEngineProps {
  examType: ExamType;
  title: string;
  description: string;
  emoji: string;
}

export function ExamEngine({ examType, title, description, emoji }: ExamEngineProps) {
  const { language } = useLanguage();
  const [phase, setPhase] = useState<"menu" | "training" | "simulation" | "full">("menu");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const t = (ar: string, en: string) => (language === "ar" ? ar : en);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    loadQuestions(examType)
      .then((qs) => {
        if (!cancelled) {
          setQuestions(qs);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [examType]);

  const handleBack = useCallback(() => {
    setPhase("menu");
  }, []);

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-2xl items-center justify-center">
        <div className="text-center space-y-4">
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-primary" />
          <p className="text-muted-foreground">
            {t("جاري تحميل الأسئلة...", "Loading questions...")}
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-2xl items-center justify-center">
        <div className="text-center space-y-4">
          <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
          <p className="text-red-500 font-semibold">
            {t("فشل في تحميل الأسئلة", "Failed to load questions")}
          </p>
          <p className="text-sm text-muted-foreground">{error}</p>
          <Button
            className="w-full gap-2"
            variant="outline"
            onClick={() => window.location.reload()}
          >
            {t("إعادة المحاولة", "Retry")}
          </Button>
        </div>
      </div>
    );
  }

  if (phase === "training") {
    return <TrainingMode questions={questions} examType={examType} onBack={handleBack} />;
  }

  if (phase === "simulation") {
    return <SimulationMode questions={questions} examType={examType} onBack={handleBack} />;
  }

  if (phase === "full") {
    return <FullExamMode questions={questions} examType={examType} onBack={handleBack} />;
  }

  // Menu Phase
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div
        className="overflow-hidden rounded-3xl p-8 text-white shadow-[var(--shadow-soft)]"
        style={{ background: "var(--gradient-hero)" }}
      >
        <div className="flex items-start gap-4">
          <div className="flex-shrink-0 rounded-2xl bg-white/15 p-4 text-4xl">{emoji}</div>
          <div className="flex-1">
            <h1 className="font-display text-3xl font-bold md:text-4xl">{title}</h1>
            <p className="mt-2 text-white/80">{description}</p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Badge className="bg-white/15 text-white hover:bg-white/20">
            {questions.length} {t("سؤال", "Questions")}
          </Badge>
          <Badge className="bg-white/15 text-white hover:bg-white/20">
            <Clock className="h-3 w-3 mr-1" />
            {t("تدريب: 20ث/سؤال", "Training: 20s/question")}
          </Badge>
          <Badge className="bg-white/15 text-white hover:bg-white/20">
            <Target className="h-3 w-3 mr-1" />
            {t("محاكاة: 30 سؤال", "Simulation: 30 questions")}
          </Badge>
        </div>
      </div>

      {/* Mode Selection */}
      <div className="grid gap-6 md:grid-cols-3">
        {/* Training Mode */}
        <Card
          className="group cursor-pointer border-border shadow-[var(--shadow-soft)] transition-all duration-300 hover:shadow-lg hover:-translate-y-1"
          onClick={() => setPhase("training")}
        >
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-blue-100 p-3 dark:bg-blue-950/50">
                <BookOpen className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <h3 className="font-display text-xl font-bold text-primary">
                  {t("وضع التدريب", "Training Mode")}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {t("تعلم وتمرن على جميع الأسئلة", "Learn and practice all questions")}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm">
                <Badge variant="secondary" className="text-xs">
                  {questions.length} {t("سؤال", "questions")}
                </Badge>
                <Badge variant="secondary" className="text-xs">
                  {TRAINING_TIME_PER_QUESTION}s {t("لكل سؤال", "per question")}
                </Badge>
              </div>
              <ul className="space-y-1.5 text-sm text-muted-foreground">
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  {t(
                    "عرض الإجابة والشرح والمرجع فوراً",
                    "Show answer, explanation & reference instantly",
                  )}
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  {t("التنقل بين الأسئلة بحرية", "Navigate freely between questions")}
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  {t("جميع الأسئلة بالترتيب", "All questions in order")}
                </li>
              </ul>
            </div>

            <Button className="w-full gap-2" variant="outline" onClick={() => setPhase("training")}>
              <GraduationCap className="h-4 w-4" />
              {t("ابدأ التدريب", "Start Training")}
            </Button>
          </CardContent>
        </Card>

        {/* Simulation Mode */}
        <Card
          className="group cursor-pointer border-border shadow-[var(--shadow-soft)] transition-all duration-300 hover:shadow-lg hover:-translate-y-1"
          onClick={() => setPhase("simulation")}
        >
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-amber-100 p-3 dark:bg-amber-950/50">
                <Swords className="h-6 w-6 text-amber-600 dark:text-amber-400" />
              </div>
              <div>
                <h3 className="font-display text-xl font-bold text-primary">
                  {t("اختبار المحاكاة", "Simulation Exam")}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {t("اختبر نفسك في ظروف واقعية", "Test yourself in realistic conditions")}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm">
                <Badge variant="secondary" className="text-xs">
                  {SIMULATION_QUESTION_COUNT} {t("سؤال", "questions")}
                </Badge>
                <Badge variant="secondary" className="text-xs">
                  {t("10 أو 15 ثانية", "10 or 15 seconds")}
                </Badge>
              </div>
              <ul className="space-y-1.5 text-sm text-muted-foreground">
                <li className="flex items-center gap-2">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
                  {t("أسئلة عشوائية في كل مرة", "Random questions each time")}
                </li>
                <li className="flex items-center gap-2">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
                  {t("لا يمكن العودة للسؤال السابق", "No going back to previous questions")}
                </li>
                <li className="flex items-center gap-2">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
                  {t("يتم حفظ النتيجة تلقائياً", "Score is saved automatically")}
                </li>
              </ul>
            </div>

            <Button
              className="w-full gap-2"
              variant="outline"
              onClick={() => setPhase("simulation")}
            >
              <Target className="h-4 w-4" />
              {t("ابدأ الاختبار", "Start Exam")}
            </Button>
          </CardContent>
        </Card>

        <Card
          className="group cursor-pointer border-border shadow-[var(--shadow-soft)] transition-all duration-300 hover:shadow-lg hover:-translate-y-1"
          onClick={() => setPhase("full")}
        >
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-emerald-100 p-3 dark:bg-emerald-950/50">
                <FileStack className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <h3 className="font-display text-xl font-bold text-primary">
                  {t("الامتحان الشامل", "Full Exam")}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {t("جميع الأسئلة مع التنقل الحر", "All questions with free navigation")}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm">
                <Badge variant="secondary" className="text-xs">
                  {questions.length} {t("سؤال", "questions")}
                </Badge>
                <Badge variant="secondary" className="text-xs">
                  {t("حرية التنقل", "Free navigation")}
                </Badge>
              </div>
              <ul className="space-y-1.5 text-sm text-muted-foreground">
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  {t("التنقل بين الأسئلة بحرية", "Navigate freely between questions")}
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  {t("لوحة تنقل سريع للأسئلة", "Quick navigation grid")}
                </li>
                <li className="flex items-center gap-2">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  {t("عرض الإجابة والشرح والمرجع", "Show answer, explanation & reference")}
                </li>
              </ul>
            </div>

            <Button className="w-full gap-2" variant="outline" onClick={() => setPhase("full")}>
              <FileStack className="h-4 w-4" />
              {t("ابدأ الامتحان", "Start Exam")}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
