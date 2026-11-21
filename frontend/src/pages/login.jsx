import { AlertCircle, Eye, EyeOff, LockKeyhole, UserRound } from "lucide-react";
import { m } from "motion/react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useLocation, useNavigate } from "react-router";
import { LanguageButton } from "@/components/language-menu";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { brand } from "@/config/brand.js";
import { useAuth } from "@/lib/auth.jsx";

const PITCH = [
  { key: "pitchNew", color: "bg-slate-300", deals: ["Maria · 300", "Pedro · 500"] },
  { key: "pitchProposal", color: "bg-amber-300", deals: ["Ana · Pro"] },
  { key: "pitchWon", color: "bg-emerald-300", deals: ["Carlos · 1G"] },
];

function BrandPanel() {
  const { t } = useTranslation("auth");
  return (
    <aside className="relative hidden flex-col justify-between overflow-hidden bg-linear-to-br from-brand-from to-brand-to p-10 text-white lg:flex">
      <Logo textClassName="text-white" />
      <div className="relative z-10 flex flex-col gap-8">
        <div className="flex max-w-md flex-col gap-3">
          <h2 className="text-4xl leading-tight font-semibold tracking-tight text-balance">
            {t("pitchTitle")}
          </h2>
          <p className="text-base text-white/80">{t("pitchText")}</p>
        </div>
        <div className="flex gap-3" aria-hidden="true">
          {PITCH.map((column, c) => (
            <m.div
              key={column.key}
              className="flex w-36 flex-col gap-2 rounded-xl bg-white/10 p-2.5 ring-1 ring-white/20 backdrop-blur-sm"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + c * 0.1, duration: 0.4, ease: "easeOut" }}
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-white">
                <span className={`size-2 rounded-full ${column.color}`} />
                {t(column.key)}
              </div>
              {column.deals.map((deal, d) => (
                <m.div
                  key={deal}
                  className="rounded-lg bg-white/90 px-2.5 py-2 text-xs font-medium text-slate-800 shadow-sm"
                  animate={{ y: [0, -3, 0] }}
                  transition={{ duration: 4, repeat: Infinity, delay: c * 0.5 + d * 0.8, ease: "easeInOut" }}
                >
                  {deal}
                </m.div>
              ))}
            </m.div>
          ))}
        </div>
      </div>
      {brand.loginFooter ? <p className="relative z-10 text-sm text-white/80">{brand.loginFooter}</p> : <span />}
      <div className="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full bg-white/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-white/10 blur-3xl" />
    </aside>
  );
}

export function LoginPage() {
  const { t } = useTranslation("auth");
  const { status, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [shakes, setShakes] = useState(0);
  const userRef = useRef(null);
  const passwordRef = useRef(null);

  if (status === "authed") return <Navigate to={location.state?.from || "/funil"} replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    const missing = {};
    if (!username.trim()) missing.username = t("usernameRequired");
    if (!password) missing.password = t("passwordRequired");
    setFieldErrors(missing);
    setFormError("");
    if (missing.username) return userRef.current?.focus();
    if (missing.password) return passwordRef.current?.focus();

    setBusy(true);
    try {
      await signIn(username.trim(), password);
      navigate(location.state?.from || "/funil", { replace: true });
    } catch (error) {
      setFormError(error.message || t("genericError"));
      setFieldErrors(error.status === 400 ? { username: " ", password: " ", ...error.fieldErrors } : {});
      setShakes((n) => n + 1);
      setPassword("");
      passwordRef.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <BrandPanel />
      <main className="relative flex flex-col items-center justify-center px-5 py-10">
        <div className="absolute top-4 right-4 flex items-center gap-1">
          <LanguageButton />
          <ThemeToggle />
        </div>
        <m.div
          className="flex w-full max-w-sm flex-col gap-8"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
        >
          <Logo className="lg:hidden" />
          <div className="flex flex-col gap-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">{t("welcome")}</h1>
            <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
            {formError && (
              <m.div
                key={shakes}
                animate={{ x: [0, -8, 8, -5, 5, 0] }}
                transition={{ duration: 0.4 }}
              >
                <Alert variant="destructive" role="alert">
                  <AlertCircle />
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              </m.div>
            )}
            <FieldGroup>
              <Field data-invalid={!!fieldErrors.username || undefined}>
                <FieldLabel htmlFor="username">{t("username")}</FieldLabel>
                <InputGroup>
                  <InputGroupAddon>
                    <UserRound />
                  </InputGroupAddon>
                  <InputGroupInput
                    id="username"
                    ref={userRef}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    autoFocus
                    aria-invalid={!!fieldErrors.username || undefined}
                    aria-describedby={fieldErrors.username?.trim() ? "username-error" : undefined}
                    disabled={busy}
                  />
                </InputGroup>
                {fieldErrors.username?.trim() && <FieldError id="username-error">{fieldErrors.username}</FieldError>}
              </Field>
              <Field data-invalid={!!fieldErrors.password || undefined}>
                <FieldLabel htmlFor="password">{t("password")}</FieldLabel>
                <InputGroup>
                  <InputGroupAddon>
                    <LockKeyhole />
                  </InputGroupAddon>
                  <InputGroupInput
                    id="password"
                    ref={passwordRef}
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    aria-invalid={!!fieldErrors.password || undefined}
                    aria-describedby={fieldErrors.password?.trim() ? "password-error" : undefined}
                    disabled={busy}
                  />
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-xs"
                      aria-label={showPassword ? t("hidePassword") : t("showPassword")}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((v) => !v)}
                    >
                      {showPassword ? <EyeOff /> : <Eye />}
                    </InputGroupButton>
                  </InputGroupAddon>
                </InputGroup>
                {fieldErrors.password?.trim() && <FieldError id="password-error">{fieldErrors.password}</FieldError>}
              </Field>
            </FieldGroup>
            <Button type="submit" size="lg" disabled={busy} className="w-full">
              {busy && <Spinner data-icon="inline-start" />}
              {busy ? t("submitting") : t("submit")}
            </Button>
          </form>
        </m.div>
      </main>
    </div>
  );
}
