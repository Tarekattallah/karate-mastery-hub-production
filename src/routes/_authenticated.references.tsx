import { createFileRoute } from "@tanstack/react-router";
import { ReferencesIndex } from "@/components/ReferencesIndex";

export const Route = createFileRoute("/_authenticated/references")({
  component: () => <ReferencesIndex />,
});
