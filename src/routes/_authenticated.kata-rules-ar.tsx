import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/kata-rules-ar")({
  component: () => (
    <RulesPage
      title="Kata Competition Rules"
      description="Official WKF Kata competition rules — Arabic edition 2026."
      pdfUrl="/files/قــانـون الكــاتــا 2026.0.pdf"
      downloadName="WKF-Kata-Rules-2026.pdf"
      fileSizeKb={1229}
    />
  ),
});
