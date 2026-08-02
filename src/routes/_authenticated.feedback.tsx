import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/lib/use-session";
import { toast } from "sonner";
import { MessageSquare, MessageCircle } from "lucide-react";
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
      {/* Hero */}
      <div
        className="overflow-hidden rounded-3xl p-8 text-white shadow-[var(--shadow-soft)] md:p-10"
        style={{ background: "var(--gradient-hero)" }}
      >
        <div className="flex items-center gap-4">
          <div className="flex-shrink-0 rounded-2xl bg-white/15 p-4">
            <MessageSquare className="h-8 w-8 text-[var(--gold)]" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-bold md:text-4xl">Feedback</h1>
            <p className="mt-1 text-white/80">
              Your voice helps shape a better learning experience.
            </p>
          </div>
        </div>
      </div>

      {/* Quote */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--shadow-soft)] md:p-8">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="rounded-full bg-muted p-3">
            <MessageCircle className="h-6 w-6 text-primary" />
          </div>
          <blockquote className="font-display text-lg italic text-primary md:text-xl">
            "Every rule you master brings you closer to truth. Every question you ask deepens your
            understanding."
          </blockquote>
          <p className="text-sm text-muted-foreground">— Karate Learning Platform</p>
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
            <Button
              type="submit"
              disabled={submitting}
              className="bg-primary text-primary-foreground"
            >
              {submitting ? "Sending..." : "Submit"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
