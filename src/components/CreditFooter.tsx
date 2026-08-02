export function CreditFooter({ className = "" }: { className?: string }) {
  return (
    <div className={`text-center text-xs text-muted-foreground ${className}`}>
      <div>
        Built by <span className="font-semibold text-primary">Egyptian Karate Learning Team</span>
      </div>
      <div className="mt-1">Supporting WKF standards for Kata & Kumite education</div>
    </div>
  );
}
