import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/ref1")({
  component: () => (
    <RulesPage
      title="WKF Kumite Competition Rules"
      description="Official WKF Kumite Competition Rules — comprehensive regulations for all Kumite events."
      pdfUrl="/files/ref1.pdf"
      downloadName="WKF-Kumite-Competition-Rules.pdf"
      fileSizeKb={7232}
    />
  ),
});