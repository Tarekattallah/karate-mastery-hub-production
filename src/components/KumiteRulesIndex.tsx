import { useNavigate } from "@tanstack/react-router";
import { BookOpen, Languages } from "lucide-react";
import { Button } from "@/components/ui/button";

export function KumiteRulesIndex() {
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="flex items-start gap-4">
        <div
          className="flex-shrink-0 rounded-2xl p-4 text-white shadow-[var(--shadow-soft)]"
          style={{ background: "var(--gradient-hero)" }}
        >
          <Languages className="h-8 w-8" />
        </div>
        <div>
          <h1 className="font-display text-3xl font-bold text-primary md:text-4xl">
            Kumite Competition Rules
          </h1>
          <p className="mt-2 max-w-xl text-muted-foreground">
            Choose the language edition below to view or download the Kumite Competition Rules.
          </p>
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <button
          onClick={() => navigate({ to: "/kumite-rules-ar" })}
          className="group flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-6 text-left shadow-[var(--shadow-soft)] transition hover:border-primary"
        >
          <div
            className="flex h-14 w-14 items-center justify-center rounded-xl text-white shadow-md"
            style={{ background: "var(--gradient-hero)" }}
          >
            <BookOpen className="h-7 w-7" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-primary">العربية</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              النسخة العربية من قانون الكوميتيه
            </p>
          </div>
          <Button className="mt-2 bg-primary text-primary-foreground">
            Open Arabic Edition
          </Button>
        </button>

        <button
          onClick={() => navigate({ to: "/kumite-rules-en" })}
          className="group flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-6 text-left shadow-[var(--shadow-soft)] transition hover:border-primary"
        >
          <div
            className="flex h-14 w-14 items-center justify-center rounded-xl text-white shadow-md"
            style={{ background: "var(--gradient-hero)" }}
          >
            <BookOpen className="h-7 w-7" />
          </div>
          <div>
            <h2 className="font-display text-xl font-semibold text-primary">English</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Official English edition of the Kumite Competition Rules.
            </p>
          </div>
          <Button className="mt-2 bg-primary text-primary-foreground">
            Open English Edition
          </Button>
        </button>
      </div>
    </div>
  );
}
