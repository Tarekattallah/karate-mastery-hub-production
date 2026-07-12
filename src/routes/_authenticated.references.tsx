import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { ReferencesIndex } from "@/components/ReferencesIndex";

function ReferencesLayout() {
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  if (pathname === "/references") {
    return <ReferencesIndex />;
  }
  return <Outlet />;
}

export const Route = createFileRoute("/_authenticated/references")({
  component: ReferencesLayout,
});
