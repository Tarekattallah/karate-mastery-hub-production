import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { useSession } from "@/lib/use-session";
import { login, register } from "@/lib/api/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Logo } from "@/components/Logo";
import { CreditFooter } from "@/components/CreditFooter";

const searchSchema = z.object({ mode: z.enum(["login", "register"]).optional() });

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  component: AuthPage,
});

const GOVERNORATES = [
  "Cairo","Giza","Alexandria","Qalyubia","Sharqia","Dakahlia","Beheira","Kafr El Sheikh",
  "Gharbia","Monufia","Damietta","Port Said","Ismailia","Suez","North Sinai","South Sinai",
  "Beni Suef","Faiyum","Minya","Asyut","Sohag","Qena","Luxor","Aswan","Red Sea","New Valley","Matrouh",
];

const REFEREE_GRADES = [
  "International / دولي",
  "Continental / قاري",
  "First Grade / درجة أولى",
  "Second Grade / درجة ثانية",
  "Third Grade / درجة ثالثة",
  "Regional Referee / حكم منطقة",
];

function AuthPage() {
  const navigate = useNavigate();
  const { mode: initialMode } = Route.useSearch();
  const { session, signIn } = useSession();
  const [mode, setMode] = useState<"login" | "register">(initialMode ?? "login");
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    confirm: "",
    governorate: "",
    refereeGrade: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (session) navigate({ to: "/dashboard", replace: true });
  }, [session, navigate]);

  const normalizeSpaces = (value: string) => value.replace(/\s+/g, " ").trim();

  const validateName = (value: string) => {
    const trimmed = normalizeSpaces(value);
    if (!trimmed) return "Full name is required";
    if (trimmed.length < 3) return "Full name must be at least 3 characters";
    if (trimmed.length > 60) return "Full name must be 60 characters or less";
    if (/^\s+$/.test(value)) return "Full name cannot contain only spaces";
    if (/\d/.test(trimmed)) return "Full name cannot contain numbers";
    if (/[^\p{L}\p{M} '\-’]/u.test(trimmed)) return "Full name contains unsupported characters";
    return "";
  };

  const validateEmail = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return "Email is required";
    const email = trimmed.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return "Please enter a valid email address";
    if (/\.\./.test(email.split("@")[0] || "")) return "Email contains invalid formatting";
    if (/^@/.test(email)) return "Email is missing a local part";
    if (email.endsWith("@")) return "Email is missing a domain";
    if (!email.includes("@")) return "Email must include @";
    return "";
  };

  const validatePassword = (value: string) => {
    if (!value) return "Password is required";
    if (value.length < 8) return "Password must be at least 8 characters";
    if (!/[A-Z]/.test(value)) return "Password must contain at least one uppercase letter";
    if (!/[a-z]/.test(value)) return "Password must contain at least one lowercase letter";
    if (!/\d/.test(value)) return "Password must contain at least one number";
    if (/^\d+$/.test(value)) return "Password cannot contain only numbers";
    if (/^[A-Za-z]+$/.test(value)) return "Password cannot contain only letters";
    return "";
  };

  const validateConfirm = (value: string) => {
    if (!value) return "Please confirm your password";
    if (value !== form.password) return "Passwords do not match";
    return "";
  };

  const validateField = (name: string, value: string) => {
    switch (name) {
      case "fullName":
        return validateName(value);
      case "email":
        return validateEmail(value);
      case "password":
        return validatePassword(value);
      case "confirm":
        return validateConfirm(value);
      default:
        return "";
    }
  };

  const handleBlur = (name: string) => {
    setTouched((t) => ({ ...t, [name]: true }));
    setErrors((e) => ({ ...e, [name]: validateField(name, form[name as keyof typeof form]) }));
  };

  const handleChange = (name: string, value: string) => {
    setForm((f) => ({ ...f, [name]: value }));
    if (touched[name]) {
      setErrors((e) => ({ ...e, [name]: validateField(name, value) }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const fieldsToValidate = mode === "register"
      ? { fullName: form.fullName, email: form.email, password: form.password, confirm: form.confirm, governorate: form.governorate, refereeGrade: form.refereeGrade }
      : { email: form.email, password: form.password };

    const newErrors: Record<string, string> = {};

    if (fieldsToValidate.fullName !== undefined) {
      newErrors.fullName = validateName(fieldsToValidate.fullName);
    }
    if (fieldsToValidate.email !== undefined) {
      newErrors.email = validateEmail(fieldsToValidate.email);
    }
    if (fieldsToValidate.password !== undefined) {
      newErrors.password = validatePassword(fieldsToValidate.password);
    }
    if (fieldsToValidate.confirm !== undefined) {
      newErrors.confirm = validateConfirm(fieldsToValidate.confirm);
    }
    if (fieldsToValidate.governorate !== undefined && !form.governorate) {
      newErrors.governorate = "Please choose your governorate";
    }
    if (fieldsToValidate.refereeGrade !== undefined && !form.refereeGrade) {
      newErrors.refereeGrade = "Please choose your referee grade";
    }

    setErrors(newErrors);
    setTouched(
      Object.keys(fieldsToValidate).reduce((acc, key) => ({ ...acc, [key]: true }), {} as Record<string, boolean>)
    );

    if (Object.values(newErrors).some((err) => err)) return;

    setLoading(true);
    try {
      if (mode === "register") {
        const trimmedName = normalizeSpaces(form.fullName);
        const result = await register({
          data: {
            fullName: trimmedName,
            email: form.email.trim().toLowerCase(),
            password: form.password,
            confirm: form.confirm,
            governorate: form.governorate,
            refereeGrade: form.refereeGrade,
          },
        });
        toast.success("Account created! Welcome");
        navigate({ to: "/dashboard", replace: true });
      } else {
        const result = await login({ data: { email: form.email.trim().toLowerCase(), password: form.password } });
        toast.success("Welcome back!");
        navigate({ to: "/dashboard", replace: true });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const inputClass = (field: string) =>
    `w-full rounded-md border px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 ${
      errors[field] && touched[field] ? "border-destructive focus-visible:ring-destructive" : "border-input focus-visible:ring-ring"
    }`;

  const requirements = [
    "At least 8 characters",
    "One uppercase letter (A-Z)",
    "One lowercase letter (a-z)",
    "One number (0-9)",
  ];

  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <div
        className="hidden flex-col justify-between p-12 text-white md:flex"
        style={{ background: "var(--gradient-hero)" }}
      >
        <Link to="/" className="flex items-center gap-3">
          <Logo className="h-14 w-14" />
          <span className="font-display text-lg font-bold">EKF Learning</span>
        </Link>
        <div>
          <h2 className="font-display text-4xl font-bold leading-tight">
            The path of the referee begins with the rules.
          </h2>
          <p className="mt-4 text-white/70">
            Study, practice and pass the official Egyptian Karate Federation examinations.
          </p>
        </div>
        <div className="text-xs text-white/60">
          <div>© {new Date().getFullYear()} EKF Learning Platform</div>
          <div className="mt-2">
            Built by <span className="font-semibold text-white">Eng. Al-Tarek Attallah</span> · +20 106 125 8009
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex items-center gap-2 md:hidden">
            <Logo className="h-12 w-12" />
            <span className="font-display text-base font-bold text-primary">EKF Learning</span>
          </div>
          <h1 className="font-display text-3xl font-bold text-primary">
            {mode === "login" ? "Welcome back" : "Create your account"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === "login" ? "Sign in to continue your training." : "Start learning in minutes."}
          </p>

          {mode === "register" && (
            <div className="mt-4 rounded-lg border border-border bg-muted/50 p-3 text-xs text-muted-foreground">
              <p className="font-semibold text-primary">Registration instructions:</p>
              <ul className="mt-1 list-inside list-disc space-y-0.5">
                <li>Full name: 3-60 characters, letters only (Arabic/English), spaces, hyphens, and apostrophes allowed.</li>
                <li>Email: any valid email address (e.g. name@gmail.com, name@yahoo.com).</li>
                <li>Password: minimum 8 characters with uppercase, lowercase, and a number.</li>
                <li>After registration, you will be logged in automatically.</li>
              </ul>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === "register" && (
              <div className="space-y-1.5">
                <Label htmlFor="name">Full name</Label>
                <Input
                  id="name"
                  value={form.fullName}
                  onChange={(e) => handleChange("fullName", e.target.value)}
                  onBlur={() => handleBlur("fullName")}
                  placeholder="Ahmed Hassan"
                  className={inputClass("fullName")}
                />
                {touched.fullName && errors.fullName && (
                  <p className="text-xs text-destructive">{errors.fullName}</p>
                )}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={form.email}
                onChange={(e) => handleChange("email", e.target.value)}
                onBlur={() => handleBlur("email")}
                placeholder="you@example.com"
                className={inputClass("email")}
              />
              {touched.email && errors.email && (
                <p className="text-xs text-destructive">{errors.email}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={form.password}
                onChange={(e) => handleChange("password", e.target.value)}
                onBlur={() => handleBlur("password")}
                placeholder="••••••••"
                className={inputClass("password")}
              />
              {touched.password && errors.password && (
                <p className="text-xs text-destructive">{errors.password}</p>
              )}
              {mode === "register" && form.password && !errors.password && (
                <div className="mt-1 flex flex-wrap gap-2">
                  {requirements.map((req) => (
                    <span key={req} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                      ✓ {req}
                    </span>
                  ))}
                </div>
              )}
            </div>
            {mode === "register" && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="confirm">Confirm password</Label>
                  <Input
                    id="confirm"
                    type="password"
                    value={form.confirm}
                    onChange={(e) => handleChange("confirm", e.target.value)}
                    onBlur={() => handleBlur("confirm")}
                    placeholder="••••••••"
                    className={inputClass("confirm")}
                  />
                  {touched.confirm && errors.confirm && (
                    <p className="text-xs text-destructive">{errors.confirm}</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="governorate">Governorate / المحافظة</Label>
                  <select
                    id="governorate"
                    value={form.governorate}
                    onChange={(e) => handleChange("governorate", e.target.value)}
                    onBlur={() => handleBlur("governorate")}
                    className={inputClass("governorate")}
                  >
                    <option value="">— Select governorate —</option>
                    {GOVERNORATES.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                  {touched.governorate && errors.governorate && (
                    <p className="text-xs text-destructive">{errors.governorate}</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="grade">Referee grade / درجة الحكم</Label>
                  <select
                    id="grade"
                    value={form.refereeGrade}
                    onChange={(e) => handleChange("refereeGrade", e.target.value)}
                    onBlur={() => handleBlur("refereeGrade")}
                    className={inputClass("refereeGrade")}
                  >
                    <option value="">— Select grade —</option>
                    {REFEREE_GRADES.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                  {touched.refereeGrade && errors.refereeGrade && (
                    <p className="text-xs text-destructive">{errors.refereeGrade}</p>
                  )}
                </div>
              </>
            )}

            <Button type="submit" disabled={loading} className="w-full bg-primary text-primary-foreground">
              {loading ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}
            </Button>
          </form>

          <div className="mt-6 text-center text-sm text-muted-foreground">
            {mode === "login" ? (
              <p>Don't have an account?{" "}
                <button className="font-semibold text-primary hover:underline"
                  onClick={() => setMode("register")}>Create one</button>
              </p>
            ) : (
              <p>Already registered?{" "}
                <button className="font-semibold text-primary hover:underline"
                  onClick={() => setMode("login")}>Sign in</button>
              </p>
            )}
          </div>

          <div className="mt-8 md:hidden">
            <CreditFooter />
          </div>
        </div>
      </div>
    </div>
  );
}
