import logo from "@/assets/wkf-logo.png";

export function Logo({ className = "h-12 w-12" }: { className?: string }) {
  return (
    <div
      className={`${className} grid place-items-center overflow-hidden rounded-full bg-white ring-2 ring-[var(--gold)]/40 shadow-md`}
    >
      <img src={logo} alt="EKF Logo" className="h-[85%] w-[85%] object-contain" />
    </div>
  );
}
