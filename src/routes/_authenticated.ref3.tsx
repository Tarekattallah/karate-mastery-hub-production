import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/ref3")({
  component: () => (
    <RulesPage
      title="Kumite Competition Rules"
      description="Official Kumite Competition Rules — reference edition for study and examination."
      pdfUrl="/files/ref3.pdf"
      downloadName="Kumite-Competition-Rules.pdf"
      fileSizeKb={2178}
    />
  ),
});