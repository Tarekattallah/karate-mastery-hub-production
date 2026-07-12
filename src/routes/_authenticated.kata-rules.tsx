import { createFileRoute } from "@tanstack/react-router";
import { KataRulesIndex } from "@/components/KataRulesIndex";

export const Route = createFileRoute("/_authenticated/kata-rules")({
  component: () => <KataRulesIndex />,
});
