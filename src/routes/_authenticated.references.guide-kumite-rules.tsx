import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/references/guide-kumite-rules")({
  component: () => (
    <RulesPage
      title="Guide for Studying or Teaching the Kumite Competition Rules"
      description="Comprehensive study and teaching guide for the Kumite Competition Rules."
      pdfUrl="/files/ref1.pdf"
      downloadName="Kumite-Competition-Rules-Guide.pdf"
      fileSizeKb={7232}
    />
  ),
});
