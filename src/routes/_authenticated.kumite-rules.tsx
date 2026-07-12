import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/kumite-rules")({
  component: () => (
    <RulesPage
      emoji="🥊"
      title="Kumite Rules"
      description="Study the official WKF Kumite competition rules — 2026 edition."
      pdfUrl="/files/قــانـون الكـومـيتـيــه 2026.01-1.pdf"
    />
  ),
});
