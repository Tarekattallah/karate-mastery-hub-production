import { createFileRoute } from "@tanstack/react-router";
import { ExternalExamCard } from "@/components/ExternalExamCard";

export const Route = createFileRoute("/_authenticated/kata-exam")({
  component: () => (
    <ExternalExamCard
      title="Kata Exam"
      emoji="📘"
      url="https://tarekattallah.github.io/egyptian-karate-kata-exam/"
      description="Official knowledge test on the WKF Kata rules."
      questionCount={137}
    />
  ),
});
