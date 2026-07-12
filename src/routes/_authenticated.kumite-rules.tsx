import { createFileRoute } from "@tanstack/react-router";
import { KumiteRulesIndex } from "@/components/KumiteRulesIndex";

export const Route = createFileRoute("/_authenticated/kumite-rules")({
  component: () => <KumiteRulesIndex />,
});
