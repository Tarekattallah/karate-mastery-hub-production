import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/ref5")({
  component: () => (
    <RulesPage
      title="Para Karate Kata Competition Rules"
      description="Official Para Karate Kata Competition Rules — adapted regulations for Para Karate athletes."
      pdfUrl="/files/ref5.pdf"
      downloadName="Para-Karate-Kata-Competition-Rules.pdf"
      fileSizeKb={1826}
    />
  ),
});