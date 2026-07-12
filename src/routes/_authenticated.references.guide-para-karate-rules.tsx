import { createFileRoute } from "@tanstack/react-router";
import { RulesPage } from "@/components/RulesPage";

export const Route = createFileRoute("/_authenticated/references/guide-para-karate-rules")({
  component: () => (
    <RulesPage
      title="Guide for studying or teaching the WKF Para-Karate Competition Rules"
      description="Reference guide for the WKF Para-Karate Competition Rules."
      pdfUrl="/files/ref8.pdf"
      downloadName="WKF-Para-Karate-Competition-Rules.pdf"
      fileSizeKb={1826}
    />
  ),
});
