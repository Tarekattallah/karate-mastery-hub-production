import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/kata-rules")({
  component: () => (
    <RulesPage
      title="Kata Competition Rules"
      description="Study the official WKF Kata competition rules — 2026 edition. This document covers all technical and judging regulations for Kata events."
      pdfUrl="/files/قــانـون الكــاتــا 2026.0.pdf"
      downloadName="WKF-Kata-Rules-2026.pdf"
      fileSizeKb={1229}
    />
  ),
});