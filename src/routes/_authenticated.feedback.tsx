import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/lib/use-session";
import { toast } from "sonner";
import avatar from "@/assets/111.jpg";
import { submitFeedback } from "@/lib/api/feedback";

export const Route = createFileRoute("/_authenticated/feedback")({
  component: FeedbackPage,
});

function FeedbackPage() {
  const { user } = useSession();
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const trimmed = message.trim();
    if (trimmed.length < 3) {
      toast.error("Please write a longer message");
      return;
    }
    if (trimmed.length > 2000) {
      toast.error("Message must be under 2000 characters");
      return;
    }
    setSubmitting(true);
    try {
      await submitFeedback({ data: { message: trimmed } });
      toast.success("Thanks for your feedback!");
      setMessage("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <h1 className="font-display text-3xl font-bold text-primary md:text-4xl">Feedback</h1>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] md:p-8">
        <div className="flex flex-col items-center gap-6 md:flex-row md:items-center md:gap-8">
          <img
            src={avatar}
            alt="Altarek Mohamed Alsaied Tawfiek"
            className="w-[120px] rounded-full border-4 border-[var(--gold)] object-cover shadow-md md:w-[180px]"
          />

          <div className="text-center md:text-left">
            <h2 className="font-display text-2xl font-bold text-primary md:text-3xl">
              Altarek Mohamed Alsaied Tawfiek
            </h2>
            <a
              href="tel:+201061258009"
              className="mt-1 inline-block text-lg font-medium text-[var(--gold)] hover:underline"
            >
              +201061258009
            </a>

            <div className="mt-6 space-y-2">
              <p className="text-center font-display text-base leading-relaxed text-foreground md:text-left md:text-lg">
                Karate is measured not only by what we know, but by how deeply we understand it.
              </p>
              <p className="text-center font-display text-base leading-relaxed text-foreground md:text-left md:text-lg">
                This platform was not built to shorten the journey, but to bring greater clarity to every step along the way.
              </p>
              <p className="text-center font-display text-base font-semibold text-primary md:text-left md:text-lg">
                Rules are the foundation.
              </p>
              <p className="text-center font-display text-base font-semibold text-primary md:text-left md:text-lg">
                Understanding is a responsibility.
              </p>
              <p className="text-center font-display text-base font-semibold text-primary md:text-left md:text-lg">
                Excellence belongs to those who master the details.
              </p>
              <p className="text-center font-display text-base leading-relaxed text-foreground md:text-left md:text-lg">
                We do not simply prepare for the moment... We prepare to be worthy of it.
              </p>
            </div>

            <p className="mt-4 text-sm italic text-muted-foreground">
              Altarek Attallah - Karate Referee
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)]">
        <h3 className="font-display text-xl font-semibold text-primary">Send Feedback</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Tell us what could be better. Your thoughts help improve the platform.
        </p>

        <form onSubmit={submit} className="mt-4 space-y-4">
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write your feedback..."
            rows={6}
            maxLength={2000}
            className="resize-none"
          />
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">{message.length}/2000</span>
            <Button type="submit" disabled={submitting} className="bg-primary text-primary-foreground">
              {submitting ? "Sending..." : "Submit"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
