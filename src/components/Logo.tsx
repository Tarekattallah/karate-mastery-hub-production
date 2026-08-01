export function Logo({ className = "h-16 w-16" }: { className?: string }) {
  return (
    <img
      src="/favicon.png"
      alt="Logo"
      className={`${className} rounded-full shadow-md object-cover`}
    />
  );
}
