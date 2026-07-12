import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/references/guide-kata-rules")({
  component: () => (
    <RulesPage
      title="Guide for studying or teaching the WKF Kata Competition Rules"
      description="Comprehensive study and teaching guide for the WKF Kata Competition Rules."
      pdfUrl="/files/ref7.pdf"
      downloadName="WKF-Kata-Competition-Rules.pdf"
      fileSizeKb={1229}
    />
  ),
});
