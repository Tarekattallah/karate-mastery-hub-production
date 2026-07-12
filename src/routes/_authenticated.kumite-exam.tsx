import { createFileRoute } from "@tanstack/react-router";
import { ExternalExamCard } from "@/components/ExternalExamCard";

export const Route = createFileRoute("/_authenticated/kumite-exam")({
  component: () => (
    <ExternalExamCard
      title="Kumite Exam"
      emoji="📕"
      url="https://tarekattallah.github.io/egyptian-karate-kumite-exam/"
      description="Official knowledge test on the WKF Kumite rules."
      questionCount={269}
    />
  ),
});
