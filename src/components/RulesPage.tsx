import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Download, ExternalLink, BookOpen, Loader2, FileText } from "lucide-react";

export function RulesPage({
  title,
  description,
  pdfUrl,
  downloadName,
  fileSizeKb,
}: {
  emoji?: string;
  title: string;
  description: string;
  pdfUrl: string;
  downloadName?: string;
  fileSizeKb?: number;
}) {
  const [loading, setLoading] = useState(true);

  const absoluteUrl = typeof window !== "undefined"
    ? new URL(pdfUrl, window.location.origin).toString()
    : pdfUrl;

  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 4000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <div
            className="flex-shrink-0 rounded-2xl p-4 text-white shadow-[var(--shadow-soft)]"
            style={{ background: "var(--gradient-hero)" }}
          >
            <BookOpen className="h-8 w-8" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-bold text-primary md:text-4xl">{title}</h1>
            <p className="mt-2 max-w-xl text-muted-foreground">{description}</p>
            {fileSizeKb && (
              <span className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                <FileText className="h-3 w-3" />
                {fileSizeKb > 1024 ? `${(fileSizeKb / 1024).toFixed(1)} MB` : `${fileSizeKb} KB`}
              </span>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          <a href={absoluteUrl} target="_blank" rel="noreferrer">
            <Button variant="outline">
              <ExternalLink className="mr-2 h-4 w-4" /> Open PDF
            </Button>
          </a>
          <a href={pdfUrl} download={downloadName ?? true}>
            <Button className="bg-primary text-primary-foreground">
              <Download className="mr-2 h-4 w-4" /> Download
            </Button>
          </a>
        </div>
      </div>

      {/* PDF Viewer */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-soft)]">
        {pdfUrl ? (
          <>
            {loading && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-card">
                <div
                  className="flex h-16 w-16 items-center justify-center rounded-2xl text-white shadow-lg"
                  style={{ background: "var(--gradient-hero)" }}
                >
                  <BookOpen className="h-8 w-8" />
                </div>
                <div className="text-center">
                  <div className="flex items-center gap-2 font-display font-semibold text-primary">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading PDF...
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    This may take a moment for large files.
                  </p>
                </div>
                <div className="h-1.5 w-48 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full animate-pulse"
                    style={{ background: "var(--gradient-hero)", width: "60%" }}
                  />
                </div>
              </div>
            )}
            <iframe
              src={absoluteUrl}
              title={title}
              className="h-[70vh] w-full min-h-[480px] md:h-[85vh]"
              onLoad={() => setLoading(false)}
            />
          </>
        ) : (
          <div className="grid h-[80vh] place-items-center text-muted-foreground">
            No PDF provided.
          </div>
        )}
      </div>
    </div>
  );
}