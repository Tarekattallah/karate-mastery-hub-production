import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/references/guide-judging-system")({
  component: () => (
    <RulesPage
      title="Guide for studying or teaching the WKF 2 Judges 1 Referee & 1 Kansa Judging System"
      description="Reference guide for the WKF 2 Judges 1 Referee & 1 Kansa Judging System."
      pdfUrl="/files/ref3.pdf"
      downloadName="WKF-Judging-System-Guide.pdf"
      fileSizeKb={2178}
    />
  ),
});
