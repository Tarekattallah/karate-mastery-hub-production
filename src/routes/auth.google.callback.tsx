import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { googleCallback } from "@/lib/api/auth";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { CreditFooter } from "@/components/CreditFooter";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";

const searchSchema = z.object({
  code: z.string().optional(),
  state: z.string().optional(),
  error: z.string().optional(),
});

export const Route = createFileRoute("/auth/google/callback")({
  validateSearch: searchSchema,
  component: GoogleCallbackPage,
});

function GoogleCallbackPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { code, state, error } = Route.useSearch();
  const [status, setStatus] = useState<"processing" | "success" | "error">("processing");
  const [message, setMessage] = useState("Completing your sign-in…");
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    if (error) {
      setStatus("error");
      setMessage("Google sign-in was cancelled or failed. Please try again.");
      return;
    }

    if (!code || !state) {
      setStatus("error");
      setMessage("Invalid sign-in response. Please try again.");
      return;
    }

    (async () => {
      try {
        const result = await googleCallback({ data: { code, state } });
        queryClient.setQueryData(["session"], result.user);
        queryClient.invalidateQueries({ queryKey: ["profile"] });
        if ((result as any).accessBlocked) {
          setStatus("success");
          setMessage("Your account is waiting for administrator approval.");
          setTimeout(() => {
            navigate({ to: "/verify-documents", replace: true });
          }, 600);
        } else {
          setStatus("success");
          setMessage(`Welcome, ${result.user.fullName}!`);
          setTimeout(() => {
            navigate({ to: "/dashboard", replace: true });
          }, 600);
        }
      } catch (err) {
        setStatus("error");
        setMessage(err instanceof Error ? err.message : "Google sign-in failed. Please try again.");
      }
    })();
  }, [code, state, error, navigate, queryClient]);

  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-sm text-center">
        <div className="mx-auto mb-6 flex w-fit items-center gap-3">
          <Logo className="h-14 w-14" />
          <span className="font-display text-lg font-bold text-primary">Karate Learning</span>
        </div>

        <div className="rounded-2xl border border-border bg-card p-8 shadow-[var(--shadow-soft)]">
          {status === "processing" && (
            <>
              <Loader2 className="mx-auto h-10 w-10 animate-spin text-primary" />
              <h1 className="mt-4 font-display text-xl font-bold text-primary">Signing you in</h1>
              <p className="mt-2 text-sm text-muted-foreground">{message}</p>
            </>
          )}

          {status === "success" && (
            <>
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <h1 className="mt-4 font-display text-xl font-bold text-primary">Success!</h1>
              <p className="mt-2 text-sm text-muted-foreground">{message}</p>
              <p className="mt-2 text-xs text-muted-foreground/70">
                Redirecting to your dashboard…
              </p>
            </>
          )}

          {status === "error" && (
            <>
              <XCircle className="mx-auto h-10 w-10 text-red-600" />
              <h1 className="mt-4 font-display text-xl font-bold text-primary">Sign-in failed</h1>
              <p className="mt-2 text-sm text-muted-foreground">{message}</p>
              <div className="mt-6 flex flex-col gap-2">
                <Button onClick={() => navigate({ to: "/auth", replace: true })} className="w-full">
                  Back to sign in
                </Button>
                <Link
                  to="/"
                  className="text-sm text-muted-foreground hover:text-primary hover:underline"
                >
                  Go to homepage
                </Link>
              </div>
            </>
          )}
        </div>

        <div className="mt-8">
          <CreditFooter />
        </div>
      </div>
    </div>
  );
}
