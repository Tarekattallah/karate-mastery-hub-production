export function CreditFooter({ className = "" }: { className?: string }) {
  return (
    <div className={`text-center text-xs text-muted-foreground ${className}`}>
      <div>
        Built by{" "}
        <span className="font-semibold text-primary">Eng. Al-Tarek Attallah</span>
      </div>
      <div className="mt-1">
        <a href="tel:+201061258009" className="hover:text-[var(--gold-foreground)]">
          +20 106 125 8009
        </a>
      </div>
    </div>
  );
}
