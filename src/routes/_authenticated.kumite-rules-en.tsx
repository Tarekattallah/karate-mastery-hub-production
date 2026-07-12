import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/kumite-rules-en")({
  component: () => (
    <RulesPage
      title="Kumite Competition Rules"
      description="Official English edition of the WKF Kumite competition rules — 2026."
      pdfUrl="/files/ref2.pdf"
      downloadName="Kumite-Competition-Rules.pdf"
      fileSizeKb={4560}
    />
  ),
});
