import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/references/para-karate-kata")({
  component: () => (
    <RulesPage
      title="WORLD KARATE FEDERATION PARA KARATE KATA COMPETITION RULES"
      description="Official Para Karate Kata Competition Rules — adapted regulations for Para Karate athletes."
      pdfUrl="/files/ref6.pdf"
      downloadName="Para-Karate-Kata-Competition-Rules.pdf"
      fileSizeKb={1826}
    />
  ),
});
