import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { useSession } from "@/lib/use-session";
import {
  login,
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

const searchSchema = z.object({
  verify: z.enum(["otp"]).optional(),
  email: z.string().optional(),
});

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  component: AuthPage,
});

type VerifyStage = "otp" | "forgot" | "reset";

function AuthPage() {
  const navigate = useNavigate();
  const { verify: initialVerify, email: initialEmail } = Route.useSearch();
  const { session, setSession } = useSession();
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [verifyStage, setVerifyStage] = useState<VerifyStage | null>(
    initialVerify === "otp" ? "otp" : null,
  );
  const [pendingEmail, setPendingEmail] = useState(initialEmail ?? "");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [email, setEmail] = useState(initialEmail ?? "");
  const [password, setPassword] = useState("");
  const [resetPasswordValue, setResetPasswordValue] = useState("");
  const [resetConfirm, setResetConfirm] = useState("");

  useEffect(() => {
    if (session) navigate({ to: "/dashboard", replace: true });
  }, [session, navigate]);

  const validateEmail = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return "Email is required";
    const email = trimmed.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return "Please enter a valid email address";
    return "";
  };

  const validatePassword = (value: string) => {
    if (!value) return "Password is required";
    return "";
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

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    const emailError = validateEmail(email);
    const passwordError = validatePassword(password);
    if (emailError || passwordError) {
      toast.error(emailError || passwordError);
      return;
    }

    setLoading(true);
    try {
      const result = await login({
        data: { email: email.trim().toLowerCase(), password },
      });
      if (result.needsVerification) {
        setPendingEmail(email.trim().toLowerCase());
        setOtpCode("");
        setOtpSent(false);
        setVerifyStage("otp");
        toast.info("Please verify your email to continue.");
      } else if ((result as any).accessBlocked) {
        toast.info("Your account is waiting for administrator approval.");
        navigate({ to: "/verify-documents", replace: true });
      } else {
        toast.success("Welcome back!");
        navigate({ to: "/dashboard", replace: true });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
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
      setSession(result.user);
      if ((result as any).accessBlocked) {
        toast.info("Your account is waiting for administrator approval.");
        navigate({ to: "/verify-documents", replace: true });
      } else {
        toast.success("Email verified! Welcome");
        navigate({ to: "/dashboard", replace: true });
      }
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
    if (resetPasswordValue.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    if (
      !/[A-Z]/.test(resetPasswordValue) ||
      !/[a-z]/.test(resetPasswordValue) ||
      !/\d/.test(resetPasswordValue)
    ) {
      toast.error("Password must contain uppercase, lowercase, and a number.");
      return;
    }
    if (resetPasswordValue !== resetConfirm) {
      toast.error("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      await resetPassword({
        data: { email: pendingEmail, code: otpCode, password: resetPasswordValue },
      });
      toast.success("Password reset successfully. Please sign in.");
      setVerifyStage(null);
      setPendingEmail("");
      setOtpCode("");
      setResetPasswordValue("");
      setResetConfirm("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reset password.");
    } finally {
      setLoading(false);
    }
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
              password={resetPasswordValue}
              setPassword={setResetPasswordValue}
              confirm={resetConfirm}
              setConfirm={setResetConfirm}
              loading={loading}
              onSubmit={handleResetPassword}
              onBack={() => setVerifyStage("forgot")}
            />
          ) : (
            <>
              <h1 className="font-display text-3xl font-bold text-primary">Welcome back</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Sign in to continue your training.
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

              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>

                <div className="text-right">
                  <button
                    type="button"
                    className="text-xs font-medium text-primary hover:underline"
                    onClick={() => {
                      setPendingEmail(email.trim().toLowerCase());
                      setVerifyStage("forgot");
                    }}
                  >
                    Forgot password?
                  </button>
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-primary text-primary-foreground"
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Signing in...
                    </>
                  ) : (
                    "Sign in"
                  )}
                </Button>
              </form>

              <div className="mt-6 text-center text-sm text-muted-foreground">
                <p>
                  Don't have an account?{" "}
                  <Link to="/register" className="font-semibold text-primary hover:underline">
                    Create one
                  </Link>
                </p>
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
