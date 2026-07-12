import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/ref4")({
  component: () => (
    <RulesPage
      title="Kata Competition Rules"
      description="Official Kata Competition Rules — technical and judging regulations for Kata events."
      pdfUrl="/files/ref4.pdf"
      downloadName="Kata-Competition-Rules.pdf"
      fileSizeKb={820}
    />
  ),
});