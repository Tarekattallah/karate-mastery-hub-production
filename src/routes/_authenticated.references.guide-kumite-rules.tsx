import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/references/guide-kumite-rules")({
  component: () => (
    <RulesPage
      title="Guide for studying or teaching the WKF Kumite Competition Rules"
      description="Comprehensive study and teaching guide for the WKF Kumite Competition Rules."
      pdfUrl="/files/ref1.pdf"
      downloadName="WKF-Kumite-Competition-Rules.pdf"
      fileSizeKb={7232}
    />
  ),
});
