import { Button } from "@/components/ui/button";
import { Download, ExternalLink } from "lucide-react";

export function RulesPage({
  emoji,
  title,
  description,
  pdfUrl,
}: {
  emoji: string;
  title: string;
  description: string;
  pdfUrl: string;
}) {
  const absoluteUrl = typeof window !== "undefined"
    ? new URL(pdfUrl, window.location.origin).toString()
    : pdfUrl;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 text-4xl">{emoji}</div>
          <h1 className="font-display text-3xl font-bold text-primary md:text-4xl">{title}</h1>
          <p className="mt-2 max-w-xl text-muted-foreground">{description}</p>
        </div>
        <div className="flex gap-2">
          <a href={absoluteUrl} target="_blank" rel="noreferrer">
            <Button variant="outline">
              <ExternalLink className="mr-2 h-4 w-4" /> Open PDF
            </Button>
          </a>
          <a href={pdfUrl} download>
            <Button className="bg-primary text-primary-foreground">
              <Download className="mr-2 h-4 w-4" /> Download
            </Button>
          </a>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
        {pdfUrl ? (
          <iframe
            src={absoluteUrl}
            title={title}
            className="h-[80vh] w-full"
          />
        ) : (
          <div className="grid h-[80vh] place-items-center text-muted-foreground">
            No PDF provided.
          </div>
        )}
      </div>
    </div>
  );
}
