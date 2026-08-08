import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useSession } from "@/lib/use-session";
import { register } from "@/lib/api/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Logo } from "@/components/Logo";
import { CreditFooter } from "@/components/CreditFooter";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/register")({
  component: RefereeRegisterPage,
});

const REFEREE_GRADES = Array.from({ length: 10 }, (_, i) => `Dan ${i + 1} / دان ${i + 1}`);

const GOVERNORATES = [
  "Cairo / القاهرة",
  "Giza / الجيزة",
  "Alexandria / الإسكندرية",
  "Qalyubia / القليوبية",
  "Sharqia / الشرقية",
  "Dakahlia / الدقهلية",
  "Beheira / البحيرة",
  "Kafr El Sheikh / كفر الشيخ",
  "Gharbia / الغربية",
  "Monufia / المنوفية",
  "Damietta / دمياط",
  "Port Said / بورسعيد",
  "Ismailia / الإسماعيلية",
  "Suez / السويس",
  "North Sinai / شمال سيناء",
  "South Sinai / جنوب سيناء",
  "Beni Suef / بني سويف",
  "Faiyum / الفيوم",
  "Minya / المنيا",
  "Asyut / أسيوط",
  "Sohag / سوهاج",
  "Qena / قنا",
  "Luxor / الأقصر",
  "Aswan / أسوان",
  "Red Sea / البحر الأحمر",
  "New Valley / الوادي الجديد",
  "Matrouh / مطروح",
];

function RefereeRegisterPage() {
  const navigate = useNavigate();
  const { session } = useSession();
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    confirm: "",
    fileNumber: "",
    birthDate: "",
    belt: "Black",
    refereeGrade: "",
    region: "",
    cardSeason: "",
    renewalDate: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (session) navigate({ to: "/dashboard", replace: true });
  }, [session, navigate]);

  const validateField = (name: string, value: string) => {
    switch (name) {
      case "fullName":
        if (!value.trim()) return "Full name is required";
        if (value.trim().length < 3) return "Full name must be at least 3 characters";
        return "";
      case "email":
        if (!value.trim()) return "Email is required";
        if (!value.endsWith("@gmail.com")) return "Only Gmail addresses are allowed";
        return "";
      case "password":
        if (!value) return "Password is required";
        if (value.length < 8) return "Password must be at least 8 characters";
        if (!/[A-Z]/.test(value)) return "Password must contain at least one uppercase letter";
        if (!/[a-z]/.test(value)) return "Password must contain at least one lowercase letter";
        if (!/\d/.test(value)) return "Password must contain at least one number";
        return "";
      case "confirm":
        if (!value) return "Please confirm your password";
        if (value !== form.password) return "Passwords do not match";
        return "";
      case "fileNumber":
        if (!value.trim()) return "File number is required";
        return "";
      case "birthDate":
        if (!value) return "Birth date is required";
        return "";
      case "belt":
        return "";
      case "refereeGrade":
        if (!value) return "Referee grade is required";
        return "";
      case "region":
        return "";
      case "cardSeason":
        if (!value.trim()) return "Card season is required";
        return "";
      case "renewalDate":
        if (!value) return "Renewal date is required";
        return "";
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

    const fieldsToValidate = {
      fullName: form.fullName,
      email: form.email,
      password: form.password,
      confirm: form.confirm,
      fileNumber: form.fileNumber,
      birthDate: form.birthDate,
      belt: form.belt,
      refereeGrade: form.refereeGrade,
      region: form.region,
      cardSeason: form.cardSeason,
      renewalDate: form.renewalDate,
    };

    const newErrors: Record<string, string> = {};
    Object.entries(fieldsToValidate).forEach(([key, value]) => {
      newErrors[key] = validateField(key, value);
    });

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
      const result = await register({
        data: {
          fullName: form.fullName.trim(),
          email: form.email.trim().toLowerCase(),
          password: form.password,
          confirm: form.confirm,
          fileNumber: form.fileNumber.trim(),
          birthDate: form.birthDate,
          belt: form.belt,
          refereeGrade: form.refereeGrade,
          region: form.region.trim(),
          cardSeason: form.cardSeason.trim(),
          renewalDate: form.renewalDate,
        },
      });

      if (result.needsVerification) {
        toast.success(
          (result as { emailConfigured?: boolean }).emailConfigured === false
            ? "Account setup started. Check the server console for your verification code."
            : "Account setup started! Check your email for a verification code.",
        );
        navigate({
          to: "/auth",
          search: { verify: "otp", email: form.email.trim().toLowerCase() },
        });
      } else {
        toast.success("Account created! Please verify your email.");
        navigate({
          to: "/auth",
          search: { verify: "otp", email: form.email.trim().toLowerCase() },
        });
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
      errors[field] && touched[field]
        ? "border-destructive focus-visible:ring-destructive"
        : "border-input focus-visible:ring-ring"
    }`;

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
            Join the referee community.
          </h2>
          <p className="mt-4 text-white/70">
            Register as a certified Egyptian Karate Federation referee and start your verification
            process.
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
        <div className="w-full max-w-2xl">
          <div className="mb-6 flex items-center gap-3 md:hidden">
            <Logo className="h-14 w-14" />
            <span className="font-display text-lg font-bold text-primary">Karate Learning</span>
          </div>

          <h1 className="font-display text-3xl font-bold text-primary">Referee Registration</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Create your account and start the verification process. All fields are required.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fullName">Full Name</Label>
                <Input
                  id="fullName"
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

              <div className="space-y-1.5">
                <Label htmlFor="email">Gmail Address</Label>
                <Input
                  id="email"
                  type="email"
                  value={form.email}
                  onChange={(e) => handleChange("email", e.target.value)}
                  onBlur={() => handleBlur("email")}
                  placeholder="you@gmail.com"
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
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirm">Confirm Password</Label>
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
                <Label htmlFor="fileNumber">File Number</Label>
                <Input
                  id="fileNumber"
                  value={form.fileNumber}
                  onChange={(e) => handleChange("fileNumber", e.target.value)}
                  onBlur={() => handleBlur("fileNumber")}
                  placeholder="e.g., EKF-2024-001"
                  className={inputClass("fileNumber")}
                />
                {touched.fileNumber && errors.fileNumber && (
                  <p className="text-xs text-destructive">{errors.fileNumber}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="birthDate">Date of Birth</Label>
                <Input
                  id="birthDate"
                  type="date"
                  value={form.birthDate}
                  onChange={(e) => handleChange("birthDate", e.target.value)}
                  onBlur={() => handleBlur("birthDate")}
                  className={inputClass("birthDate")}
                />
                {touched.birthDate && errors.birthDate && (
                  <p className="text-xs text-destructive">{errors.birthDate}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="belt">Belt (Black only for referees)</Label>
                <Input
                  id="belt"
                  value={form.belt}
                  readOnly
                  className="w-full rounded-md border border-input bg-muted px-3 py-2 text-sm text-muted-foreground ring-offset-background"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="refereeGrade">Referee Grade</Label>
                <select
                  id="refereeGrade"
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

              <div className="space-y-1.5">
                <Label htmlFor="region">Region (Governorate — optional)</Label>
                <select
                  id="region"
                  value={form.region}
                  onChange={(e) => handleChange("region", e.target.value)}
                  onBlur={() => handleBlur("region")}
                  className={inputClass("region")}
                >
                  <option value="">— Select governorate (optional) —</option>
                  {GOVERNORATES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cardSeason">Card Season</Label>
                <Input
                  id="cardSeason"
                  value={form.cardSeason}
                  onChange={(e) => handleChange("cardSeason", e.target.value)}
                  onBlur={() => handleBlur("cardSeason")}
                  placeholder="e.g., 2024-2025"
                  className={inputClass("cardSeason")}
                />
                {touched.cardSeason && errors.cardSeason && (
                  <p className="text-xs text-destructive">{errors.cardSeason}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="renewalDate">Card Renewal Date</Label>
                <Input
                  id="renewalDate"
                  type="date"
                  value={form.renewalDate}
                  onChange={(e) => handleChange("renewalDate", e.target.value)}
                  onBlur={() => handleBlur("renewalDate")}
                  className={inputClass("renewalDate")}
                />
                {touched.renewalDate && errors.renewalDate && (
                  <p className="text-xs text-destructive">{errors.renewalDate}</p>
                )}
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="w-full bg-primary text-primary-foreground"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Creating account...
                </>
              ) : (
                "Create Account"
              )}
            </Button>
          </form>

          <div className="mt-6 text-center text-sm text-muted-foreground">
            <p>
              Already have an account?{" "}
              <Link to="/auth" className="font-semibold text-primary hover:underline">
                Sign in
              </Link>
            </p>
          </div>

          <div className="mt-8 md:hidden">
            <CreditFooter />
          </div>
        </div>
      </div>
    </div>
  );
}
