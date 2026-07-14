import { createFileRoute } from "@tanstack/react-router";
import { ExamEngine } from "@/components/ExamEngine";

export const Route = createFileRoute("/_authenticated/kata-exam")({
  component: () => (
    <ExamEngine
      examType="kata"
      title="Kata Exam"
      emoji="📘"
      description="Official knowledge test on the WKF Kata rules."
    />
  ),
});
