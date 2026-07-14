import { createFileRoute } from "@tanstack/react-router";
import { ExamEngine } from "@/components/ExamEngine";

export const Route = createFileRoute("/_authenticated/kumite-exam")({
  component: () => (
    <ExamEngine
      examType="kumite"
      title="Kumite Exam"
      emoji="📕"
      description="Official knowledge test on the WKF Kumite rules."
    />
  ),
});
