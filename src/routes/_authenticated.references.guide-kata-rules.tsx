import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/references/guide-kata-rules")({
  component: () => (
    <RulesPage
      title="Guide for Studying or Teaching the Kata Competition Rules"
      description="Comprehensive study and teaching guide for the Kata Competition Rules."
      pdfUrl="/files/ref7.pdf"
      downloadName="Kata-Competition-Rules-Guide.pdf"
      fileSizeKb={1229}
    />
  ),
});
