import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/kata-rules")({
  component: () => (
    <RulesPage
      emoji="🥋"
      title="Kata Rules"
      description="Study the official WKF Kata competition rules — 2026 edition."
      pdfUrl="/files/قــانـون الكــاتــا 2026.0.pdf"
    />
  ),
});
