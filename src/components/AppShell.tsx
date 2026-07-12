import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  LayoutDashboard,
  BookOpen,
  Swords,
  ClipboardCheck,
  MessageSquare,
  User,
  LogOut,
  Menu,
  X,
  Shield,
  StickyNote,
  CalendarDays,
  ArrowLeft,
  Library,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { Logo } from "@/components/Logo";
import { CreditFooter } from "@/components/CreditFooter";

const baseNav = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/kata-rules", label: "Kata Rules", icon: BookOpen },
  { to: "/kumite-rules", label: "Kumite Rules", icon: Swords },
  { to: "/kata-exam", label: "Kata Exam", icon: ClipboardCheck },
  { to: "/kumite-exam", label: "Kumite Exam", icon: ClipboardCheck },
  { to: "/profile", label: "Profile", icon: User },
  { to: "/feedback", label: "Feedback", icon: MessageSquare },
  { to: "/notes", label: "Notes", icon: StickyNote },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
] as const;

const refNav = [
  { to: "/ref1", label: "WKF Kumite Rules", icon: Library },
  { to: "/ref2", label: "Kumite Rules (EN)", icon: Library },
  { to: "/ref3", label: "Kumite Rules (AR)", icon: Library },
  { to: "/ref4", label: "Kata Rules", icon: Library },
  { to: "/ref5", label: "Para Karate Kata", icon: Library },
] as const;

export function AppShell({
  children,
  userName,
  isAdmin = false,
  onLogout,
}: {
  children: React.ReactNode;
  userName: string;
  isAdmin?: boolean;
  onLogout?: () => void;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const navigate = useNavigate();
  const qc = useQueryClient();

  const handleLogout = async () => {
    await qc.cancelQueries();
    qc.clear();
    if (onLogout) onLogout();
    navigate({ to: "/auth", replace: true });
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      navigate({ to: "/dashboard" });
    }
  };

  const showBack = pathname !== "/dashboard" && pathname !== "/auth";

  const initials = userName
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "U";

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 transform border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform md:static md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-20 items-center gap-3 px-6">
          <Logo className="h-12 w-12" />
          <span className="font-display text-base font-bold">EKF Learning</span>
        </div>

        <nav className="mt-4 space-y-1 px-3 overflow-y-auto">
          {[...baseNav, ...(isAdmin ? [{ to: "/admin", label: "Admin", icon: Shield } as const] : [])].map((item) => {
            const Icon = item.icon;
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-[var(--gold)] text-[var(--gold-foreground)] shadow-[var(--shadow-gold)]"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}

          {/* References divider */}
          <div className="mt-4 mb-1 px-3">
            <p className="text-[10px] font-bold uppercase tracking-widest text-sidebar-foreground/40">References</p>
          </div>
          {refNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-[var(--gold)] text-[var(--gold-foreground)] shadow-[var(--shadow-gold)]"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}

          <button
            onClick={handleLogout}
            className="mt-4 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          >
            <LogOut className="h-4 w-4" /> Logout
          </button>
        </nav>
      </aside>

      {mobileOpen && (
        <button
          aria-label="Close menu"
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Navbar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur md:px-8">
          <div className="flex items-center gap-3">
            {showBack && (
              <Button
                variant="ghost"
                size="icon"
                onClick={handleBack}
                aria-label="Go back"
              >
                <ArrowLeft className="h-5 w-5" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
            <div className="hidden font-display text-sm font-semibold text-primary sm:block">
              Egyptian Karate Learning Platform
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <div className="text-sm font-semibold text-primary">{userName || (isAdmin ? "Admin" : "Referee")}</div>
              <div className="text-xs text-muted-foreground">{isAdmin ? "Administrator" : "Referee"}</div>
            </div>
            <Link to="/profile">
              <div className="grid h-9 w-9 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                {initials}
              </div>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
