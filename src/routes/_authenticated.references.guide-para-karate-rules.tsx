import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/references/guide-para-karate-rules")({
  component: () => (
    <RulesPage
      title="Guide for Studying or Teaching the Para-Karate Competition Rules"
      description="Reference guide for the Para-Karate Competition Rules."
      pdfUrl="/files/ref8.pdf"
      downloadName="Para-Karate-Competition-Rules-Guide.pdf"
      fileSizeKb={1826}
    />
  ),
});
