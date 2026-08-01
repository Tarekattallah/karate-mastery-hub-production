export function CreditFooter({ className = "" }: { className?: string }) {
  return (
    <div className={`text-center text-xs text-muted-foreground ${className}`}>
      <div>
        Built by{" "}
        <span className="font-semibold text-primary">the development team</span>
      </div>
    </div>
  );
}
