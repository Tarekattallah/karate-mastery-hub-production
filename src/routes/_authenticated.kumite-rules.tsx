import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/kumite-rules")({
  component: () => (
    <RulesPage
      title="Kumite Competition Rules"
      description="Study the official WKF Kumite competition rules — 2026 edition. This document covers all technical and judging regulations for Kumite events."
      pdfUrl="/files/قــانـون الكـومـيتـيــه 2026.01-1.pdf"
      downloadName="WKF-Kumite-Rules-2026.pdf"
      fileSizeKb={2255}
    />
  ),
});