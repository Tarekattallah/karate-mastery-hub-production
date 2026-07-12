import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/kata-rules-en")({
  component: () => (
    <RulesPage
      title="Kata Competition Rules"
      description="Official English edition of the WKF Kata competition rules — 2026."
      pdfUrl="/files/ref4.pdf"
      downloadName="Kata-Competition-Rules.pdf"
      fileSizeKb={820}
    />
  ),
});
