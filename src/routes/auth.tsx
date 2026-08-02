import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { useSession } from "@/lib/use-session";
import {
  login,
  register,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  getGoogleAuthUrl,
} from "@/lib/api/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Logo } from "@/components/Logo";
import { CreditFooter } from "@/components/CreditFooter";
import { Loader2, CheckCircle2, Mail, KeyRound } from "lucide-react";

const searchSchema = z.object({ mode: z.enum(["login", "register"]).optional() });

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  component: AuthPage,
});

const REFEREE_GRADES = [
  "International / دولي",
  "Continental / قاري",
  "First Grade / درجة أولى",
  "Second Grade / درجة ثانية",
  "Third Grade / درجة ثالثة",
  "Regional Referee / حكم منطقة",
];

type AuthMode = "login" | "register";
type VerifyStage = "otp" | "forgot" | "reset";

function AuthPage() {
  const navigate = useNavigate();
  const { mode: initialMode } = Route.useSearch();
  const { session, setSession } = useSession();
  const [mode, setMode] = useState<AuthMode>(initialMode ?? "login");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [verifyStage, setVerifyStage] = useState<VerifyStage | null>(null);
  const [pendingEmail, setPendingEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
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

  const handleGoogleSignIn = async () => {
    if (googleLoading) return;
    setGoogleLoading(true);
    try {
      const result = await getGoogleAuthUrl();
      if (result.url) {
        window.location.href = result.url;
      } else {
        toast.error(result.error || "Google sign-in is not configured.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Google sign-in failed.");
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const fieldsToValidate =
      mode === "register"
        ? {
            fullName: form.fullName,
            email: form.email,
            password: form.password,
            confirm: form.confirm,
            governorate: form.governorate,
            refereeGrade: form.refereeGrade,
          }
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
    if (fieldsToValidate.refereeGrade !== undefined && !form.refereeGrade) {
      newErrors.refereeGrade = "Please choose your referee grade";
    }

    setErrors(newErrors);
    setTouched(
      Object.keys(fieldsToValidate).reduce(
        (acc, key) => ({ ...acc, [key]: true }),
        {} as Record<string, boolean>,
      ),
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
        if (result.needsVerification) {
          // Registration succeeded but email verification is required.
          setPendingEmail(form.email.trim().toLowerCase());
          setOtpCode("");
          setOtpSent(false);
          setVerifyStage("otp");
          toast.success("Account created! Check your email for a verification code.");
        } else {
          toast.success("Account created! Welcome");
          navigate({ to: "/dashboard", replace: true });
        }
      } else {
        const result = await login({
          data: { email: form.email.trim().toLowerCase(), password: form.password },
        });
        if (result.needsVerification) {
          // Login requires email verification before session can be issued.
          setPendingEmail(form.email.trim().toLowerCase());
          setOtpCode("");
          setOtpSent(false);
          setVerifyStage("otp");
          toast.info("Please verify your email to continue.");
        } else {
          toast.success("Welcome back!");
          navigate({ to: "/dashboard", replace: true });
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || !pendingEmail) return;
    if (!otpCode || otpCode.length < 4) {
      toast.error("Please enter the verification code.");
      return;
    }
    setLoading(true);
    try {
      const result = await verifyEmail({ data: { email: pendingEmail, code: otpCode } });
      // verifyEmail already issues the session cookie server-side.
      setSession(result.user);
      toast.success("Email verified! Welcome");
      navigate({ to: "/dashboard", replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (loading || !pendingEmail) return;
    setLoading(true);
    try {
      await resendVerification({ data: { email: pendingEmail } });
      setOtpSent(true);
      toast.success("A new verification code has been sent.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to resend code.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const emailError = validateEmail(pendingEmail);
    if (emailError) {
      toast.error(emailError);
      return;
    }
    setLoading(true);
    try {
      await forgotPassword({ data: { email: pendingEmail } });
      setVerifyStage("reset");
      toast.success("If that email exists, a reset code has been sent.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to request password reset.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const passwordError = validatePassword(form.password);
    if (passwordError) {
      toast.error(passwordError);
      return;
    }
    setLoading(true);
    try {
      await resetPassword({
        data: { email: pendingEmail, code: otpCode, password: form.password },
      });
      toast.success("Password reset successfully. Please sign in.");
      setVerifyStage(null);
      setPendingEmail("");
      setOtpCode("");
      setForm((f) => ({ ...f, password: "", confirm: "" }));
      setMode("login");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reset password.");
    } finally {
      setLoading(false);
    }
  };

  const inputClass = (field: string) =>
    `w-full rounded-md border px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 ${
      errors[field] && touched[field]
        ? "border-destructive focus-visible:ring-destructive"
        : "border-input focus-visible:ring-ring"
    }`;

  const requirements = [
    "At least 8 characters",
    "One uppercase letter (A-Z)",
    "One lowercase letter (a-z)",
    "One number (0-9)",
  ];

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrors({});
    setTouched({});
    setForm((f) => ({ ...f, password: "", confirm: "" }));
  };

  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <div
        className="hidden flex-col justify-between p-12 text-white md:flex"
        style={{ background: "var(--gradient-hero)" }}
      >
        <Link to="/" className="flex items-center gap-3">
          <Logo className="h-16 w-16" />
          <span className="font-display text-lg font-bold">Karate Learning</span>
        </Link>
        <div>
          <h2 className="font-display text-4xl font-bold leading-tight">
            The path of the referee begins with the rules.
          </h2>
          <p className="mt-4 text-white/70">
            Study, practice and pass the official referee and coach examinations.
          </p>
        </div>
        <div className="text-xs text-white/60">
          <div>© {new Date().getFullYear()} Karate Learning Platform</div>
          <div className="mt-2">
            Built by <span className="font-semibold text-white">the development team</span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex items-center gap-3 md:hidden">
            <Logo className="h-14 w-14" />
            <span className="font-display text-lg font-bold text-primary">Karate Learning</span>
          </div>

          {verifyStage === "otp" ? (
            <OtpStep
              email={pendingEmail}
              code={otpCode}
              setCode={setOtpCode}
              sent={otpSent}
              loading={loading}
              onVerify={handleVerifyOtp}
              onResend={handleResendOtp}
              onBack={() => setVerifyStage(null)}
            />
          ) : verifyStage === "forgot" ? (
            <ForgotStep
              email={pendingEmail}
              setEmail={setPendingEmail}
              loading={loading}
              onSubmit={handleForgotPassword}
              onBack={() => setVerifyStage(null)}
            />
          ) : verifyStage === "reset" ? (
            <ResetStep
              email={pendingEmail}
              code={otpCode}
              setCode={setOtpCode}
              password={form.password}
              setPassword={(v) => setForm((f) => ({ ...f, password: v }))}
              confirm={form.confirm}
              setConfirm={(v) => setForm((f) => ({ ...f, confirm: v }))}
              loading={loading}
              onSubmit={handleResetPassword}
              onBack={() => setVerifyStage("forgot")}
            />
          ) : (
            <>
              <h1 className="font-display text-3xl font-bold text-primary">
                {mode === "login" ? "Welcome back" : "Create your account"}
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {mode === "login"
                  ? "Sign in to continue your training."
                  : "Start learning in minutes."}
              </p>

              {/* Google sign-in */}
              <div className="mt-6">
                <Button
                  type="button"
                  variant="outline"
                  disabled={googleLoading}
                  onClick={handleGoogleSignIn}
                  className="w-full"
                >
                  {googleLoading ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.77.43 3.45 1.18 4.94l3.66-2.84z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
                      />
                    </svg>
                  )}
                  Continue with Google
                </Button>
              </div>

              <div className="my-6 flex items-center gap-3">
                <div className="h-px flex-1 bg-border" />
                <span className="text-xs text-muted-foreground">or</span>
                <div className="h-px flex-1 bg-border" />
              </div>

              {mode === "register" && (
                <div className="mb-4 rounded-lg border border-border bg-muted/50 p-3 text-xs text-muted-foreground">
                  <p className="font-semibold text-primary">Registration instructions:</p>
                  <ul className="mt-1 list-inside list-disc space-y-0.5">
                    <li>
                      Full name: 3-60 characters, letters only (Arabic/English), spaces, hyphens,
                      and apostrophes allowed.
                    </li>
                    <li>Email: any valid email address (e.g. name@gmail.com, name@yahoo.com).</li>
                    <li>Password: minimum 8 characters with uppercase, lowercase, and a number.</li>
                    <li>After registration, you will receive a verification code by email.</li>
                  </ul>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-2 space-y-4">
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
                        <span
                          key={req}
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700"
                        >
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
                      <Label htmlFor="governorate">Region / المنطقة</Label>
                      <Input
                        id="governorate"
                        value={form.governorate}
                        onChange={(e) => handleChange("governorate", e.target.value)}
                        onBlur={() => handleBlur("governorate")}
                        placeholder="e.g., Your region (optional)"
                        className={inputClass("governorate")}
                      />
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
                        {REFEREE_GRADES.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                      {touched.refereeGrade && errors.refereeGrade && (
                        <p className="text-xs text-destructive">{errors.refereeGrade}</p>
                      )}
                    </div>
                  </>
                )}

                {mode === "login" && (
                  <div className="text-right">
                    <button
                      type="button"
                      className="text-xs font-medium text-primary hover:underline"
                      onClick={() => {
                        setPendingEmail(form.email.trim().toLowerCase());
                        setVerifyStage("forgot");
                      }}
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-primary text-primary-foreground"
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Please wait...
                    </>
                  ) : mode === "login" ? (
                    "Sign in"
                  ) : (
                    "Create account"
                  )}
                </Button>
              </form>

              <div className="mt-6 text-center text-sm text-muted-foreground">
                {mode === "login" ? (
                  <p>
                    Don't have an account?{" "}
                    <button
                      className="font-semibold text-primary hover:underline"
                      onClick={() => switchMode("register")}
                    >
                      Create one
                    </button>
                  </p>
                ) : (
                  <p>
                    Already registered?{" "}
                    <button
                      className="font-semibold text-primary hover:underline"
                      onClick={() => switchMode("login")}
                    >
                      Sign in
                    </button>
                  </p>
                )}
              </div>
            </>
          )}

          <div className="mt-8 md:hidden">
            <CreditFooter />
          </div>
        </div>
      </div>
    </div>
  );
}

function OtpStep({
  email,
  code,
  setCode,
  sent,
  loading,
  onVerify,
  onResend,
  onBack,
}: {
  email: string;
  code: string;
  setCode: (v: string) => void;
  sent: boolean;
  loading: boolean;
  onVerify: (e: React.FormEvent) => void;
  onResend: () => void;
  onBack: () => void;
}) {
  return (
    <div>
      <div className="mx-auto mb-6 flex w-fit items-center gap-3">
        <Logo className="h-14 w-14" />
        <span className="font-display text-lg font-bold text-primary">Karate Learning</span>
      </div>
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2.5 text-primary">
          <Mail className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold text-primary">Verify your email</h1>
          <p className="text-sm text-muted-foreground">Enter the code we sent to {email}</p>
        </div>
      </div>

      <form onSubmit={onVerify} className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="otp">Verification code</Label>
          <Input
            id="otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
            placeholder="••••••"
            className="text-center text-2xl tracking-[0.5em]"
          />
          <p className="text-xs text-muted-foreground">6-digit code, expires in 10 minutes.</p>
        </div>

        <Button
          type="submit"
          disabled={loading || code.length < 4}
          className="w-full bg-primary text-primary-foreground"
        >
          {loading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <CheckCircle2 className="mr-2 h-4 w-4" />
          )}
          Verify &amp; Continue
        </Button>
      </form>

      <div className="mt-4 text-center text-sm">
        <span className="text-muted-foreground">Didn't receive it? </span>
        <button
          className="font-semibold text-primary hover:underline disabled:opacity-50"
          onClick={onResend}
          disabled={loading}
        >
          Resend code
        </button>
        {sent && <p className="mt-2 text-xs text-emerald-600">A new code has been sent.</p>}
      </div>

      <div className="mt-6 text-center">
        <button
          className="text-xs text-muted-foreground hover:text-primary hover:underline"
          onClick={onBack}
          disabled={loading}
        >
          ← Back
        </button>
      </div>
    </div>
  );
}

function ForgotStep({
  email,
  setEmail,
  loading,
  onSubmit,
  onBack,
}: {
  email: string;
  setEmail: (v: string) => void;
  loading: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onBack: () => void;
}) {
  return (
    <div>
      <div className="mx-auto mb-6 flex w-fit items-center gap-3">
        <Logo className="h-14 w-14" />
        <span className="font-display text-lg font-bold text-primary">Karate Learning</span>
      </div>
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2.5 text-primary">
          <KeyRound className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold text-primary">Forgot password</h1>
          <p className="text-sm text-muted-foreground">We'll email you a reset code.</p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="forgot-email">Email</Label>
          <Input
            id="forgot-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </div>
        <Button
          type="submit"
          disabled={loading}
          className="w-full bg-primary text-primary-foreground"
        >
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Send reset code
        </Button>
      </form>

      <div className="mt-6 text-center">
        <button
          className="text-xs text-muted-foreground hover:text-primary hover:underline"
          onClick={onBack}
          disabled={loading}
        >
          ← Back to sign in
        </button>
      </div>
    </div>
  );
}

function ResetStep({
  email,
  code,
  setCode,
  password,
  setPassword,
  confirm,
  setConfirm,
  loading,
  onSubmit,
  onBack,
}: {
  email: string;
  code: string;
  setCode: (v: string) => void;
  password: string;
  setPassword: (v: string) => void;
  confirm: string;
  setConfirm: (v: string) => void;
  loading: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onBack: () => void;
}) {
  const [error, setError] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
      setError("Password must contain uppercase, lowercase, and a number.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setError("");
    onSubmit(e);
  };

  return (
    <div>
      <div className="mx-auto mb-6 flex w-fit items-center gap-3">
        <Logo className="h-14 w-14" />
        <span className="font-display text-lg font-bold text-primary">Karate Learning</span>
      </div>
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2.5 text-primary">
          <KeyRound className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold text-primary">Reset password</h1>
          <p className="text-sm text-muted-foreground">For {email}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="reset-code">Reset code</Label>
          <Input
            id="reset-code"
            inputMode="numeric"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
            placeholder="••••••"
            className="text-center text-2xl tracking-[0.5em]"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reset-password">New password</Label>
          <Input
            id="reset-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reset-confirm">Confirm new password</Label>
          <Input
            id="reset-confirm"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="••••••••"
          />
        </div>
        {error && <p className="text-xs text-destructive">{error}</p>}

        <Button
          type="submit"
          disabled={loading}
          className="w-full bg-primary text-primary-foreground"
        >
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Reset password
        </Button>
      </form>

      <div className="mt-6 text-center">
        <button
          className="text-xs text-muted-foreground hover:text-primary hover:underline"
          onClick={onBack}
          disabled={loading}
        >
          ← Back
        </button>
      </div>
    </div>
  );
}
