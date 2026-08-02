export function Logo({ className = "h-16 w-16" }: { className?: string }) {
  return <img src="/ekf-logo-v2.png" alt="EKF Logo" className={`${className} object-contain`} />;
}
