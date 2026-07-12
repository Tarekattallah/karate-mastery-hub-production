import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/ref2")({
  component: () => (
    <RulesPage
      title="Kumite Competition Rules"
      description="Official Kumite Competition Rules — English edition for referees and judges."
      pdfUrl="/files/ref2.pdf"
      downloadName="Kumite-Competition-Rules.pdf"
      fileSizeKb={4560}
    />
  ),
});