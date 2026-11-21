import { AlertCircle, CheckCircle2, Send } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { LoadError, ListSkeleton, SectionHeader } from "@/components/config/states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { useEmailSettings, useSaveEmail, useTestEmail } from "@/lib/config-queries.js";
import { formatDateTime } from "@/lib/format.js";

const fromServer = (d) => ({
  enabled: !!d.enabled,
  backend: d.backend ?? "smtp",
  host: d.host ?? "",
  port: String(d.port ?? ""),
  security: d.security ?? "tls",
  username: d.username ?? "",
  password: "",
  clearPassword: false,
  from_name: d.from_name ?? "",
  from_email: d.from_email ?? "",
});

export default function EmailSection() {
  const { t } = useTranslation("config");
  const query = useEmailSettings();
  const [dirty, setDirty] = useState(false);
  return (
    <>
      <SectionHeader title={t("email.title")} description={t("email.description")} />
      {query.isPending ? (
        <ListSkeleton rows={4} />
      ) : query.isError ? (
        <LoadError onRetry={() => query.refetch()} />
      ) : (
        <div className="flex max-w-2xl flex-col gap-6">
          {/* o formulário remonta a cada salvamento; o bloco de teste não, para manter o destinatário e o resultado */}
          <EmailForm key={query.data.updated_at ?? "new"} settings={query.data} onDirtyChange={setDirty} />
          <TestBlock dirty={dirty} />
        </div>
      )}
    </>
  );
}

function EmailForm({ settings, onDirtyChange }) {
  const { t } = useTranslation("config");
  const save = useSaveEmail();
  const [form, setForm] = useState(() => fromServer(settings));
  const [errors, setErrors] = useState({});
  const id = useId();
  const initial = fromServer(settings);
  const dirty = Object.keys(initial).some((k) => initial[k] !== form[k]);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const smtp = form.backend === "smtp";
  const set = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  function submit(e) {
    e.preventDefault();
    const port = Number(form.port);
    if (smtp && form.port !== "" && !(Number.isInteger(port) && port >= 1 && port <= 65535)) return setErrors({ port: t("email.portInvalid") });
    const body = {
      enabled: form.enabled,
      backend: form.backend,
      host: form.host.trim(),
      security: form.security,
      username: form.username.trim(),
      from_name: form.from_name.trim(),
      from_email: form.from_email.trim(),
      ...(form.port !== "" && { port }),
      ...(form.clearPassword ? { password: "" } : form.password ? { password: form.password } : {}),
    };
    save.mutate(body, {
      onSuccess: () => toast.success(t("email.saved")),
      onError: (err) => (Object.keys(err.fieldErrors).length ? setErrors(err.fieldErrors) : toast.error(err.message)),
    });
  }

  const err = (field) => errors[field] && <FieldError id={`${id}-${field}-error`}>{errors[field]}</FieldError>;
  const a11y = (field) => ({ "aria-invalid": !!errors[field] || undefined, "aria-describedby": errors[field] ? `${id}-${field}-error` : undefined });

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3 text-sm">
        <span className="text-muted-foreground">{t("email.activeSource")}:</span>
        <Badge variant={settings.active_source === "database" ? "secondary" : "outline"}>{t(`email.sources.${settings.active_source}`, { defaultValue: settings.active_source })}</Badge>
        {settings.updated_at && <span className="ml-auto text-xs text-muted-foreground">{t("email.updatedAt", { date: formatDateTime(settings.updated_at) })}</span>}
      </div>
      {settings.active_source !== "database" && <p className="-mt-3 text-sm text-muted-foreground">{t(`email.sourceHint.${settings.active_source}`, { defaultValue: "" })}</p>}

      <form noValidate onSubmit={submit} className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5">
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
          <Checkbox checked={form.enabled} onCheckedChange={(on) => set("enabled", on === true)} />
          {t("email.enabled")}
        </label>

        <Field>
          <FieldLabel htmlFor={`${id}-backend`}>{t("email.mode")}</FieldLabel>
          <Select value={form.backend} onValueChange={(v) => set("backend", v)}>
            <SelectTrigger id={`${id}-backend`} className="w-full sm:w-72">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="smtp">{t("email.modeSmtp")}</SelectItem>
              <SelectItem value="console">{t("email.modeConsole")}</SelectItem>
            </SelectContent>
          </Select>
          {!smtp && <FieldDescription>{t("email.modeConsoleHint")}</FieldDescription>}
        </Field>

        {smtp && (
          <>
            <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
              <Field data-invalid={!!errors.host || undefined}>
                <FieldLabel htmlFor={`${id}-host`}>{t("email.host")}</FieldLabel>
                <Input id={`${id}-host`} value={form.host} placeholder="smtp.exemplo.com" autoCapitalize="off" spellCheck={false} onChange={(e) => set("host", e.target.value)} {...a11y("host")} />
                {err("host")}
              </Field>
              <Field data-invalid={!!errors.port || undefined}>
                <FieldLabel htmlFor={`${id}-port`}>{t("email.port")}</FieldLabel>
                <Input id={`${id}-port`} inputMode="numeric" value={form.port} placeholder="587" onChange={(e) => set("port", e.target.value.replace(/\D/g, "").slice(0, 5))} {...a11y("port")} />
                {err("port")}
              </Field>
            </div>
            <Field data-invalid={!!errors.security || undefined}>
              <FieldLabel htmlFor={`${id}-security`}>{t("email.security")}</FieldLabel>
              <Select value={form.security} onValueChange={(v) => set("security", v)}>
                <SelectTrigger id={`${id}-security`} className="w-full sm:w-72">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("email.securityNone")}</SelectItem>
                  <SelectItem value="tls">{t("email.securityTls")}</SelectItem>
                  <SelectItem value="ssl">{t("email.securitySsl")}</SelectItem>
                </SelectContent>
              </Select>
              {err("security")}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.username || undefined}>
                <FieldLabel htmlFor={`${id}-username`}>{t("email.username")}</FieldLabel>
                <Input id={`${id}-username`} value={form.username} autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => set("username", e.target.value)} {...a11y("username")} />
                {err("username")}
              </Field>
              <Field data-invalid={!!errors.password || undefined}>
                <FieldLabel htmlFor={`${id}-password`}>{t("email.password")}</FieldLabel>
                <Input
                  id={`${id}-password`}
                  type="password"
                  autoComplete="new-password"
                  value={form.password}
                  disabled={form.clearPassword}
                  placeholder={settings.has_password ? t("email.passwordKeep") : t("email.passwordEmpty")}
                  onChange={(e) => set("password", e.target.value)}
                  {...a11y("password")}
                />
                <FieldDescription>{settings.has_password ? t("email.passwordSet") : t("email.passwordNotSet")}</FieldDescription>
                {err("password")}
                {settings.has_password && (
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <Checkbox checked={form.clearPassword} onCheckedChange={(on) => setForm((f) => ({ ...f, clearPassword: on === true, password: "" }))} />
                    {t("email.passwordClear")}
                  </label>
                )}
              </Field>
            </div>
          </>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.from_name || undefined}>
            <FieldLabel htmlFor={`${id}-from_name`}>{t("email.fromName")}</FieldLabel>
            <Input id={`${id}-from_name`} value={form.from_name} onChange={(e) => set("from_name", e.target.value)} {...a11y("from_name")} />
            {err("from_name")}
          </Field>
          <Field data-invalid={!!errors.from_email || undefined}>
            <FieldLabel htmlFor={`${id}-from_email`}>{t("email.fromEmail")}</FieldLabel>
            <Input id={`${id}-from_email`} type="email" autoCapitalize="off" spellCheck={false} value={form.from_email} placeholder="crm@exemplo.com" onChange={(e) => set("from_email", e.target.value)} {...a11y("from_email")} />
            {err("from_email")}
          </Field>
        </div>

        <div className="flex items-center justify-end gap-3">
          {dirty && <span className="text-sm text-muted-foreground">{t("email.unsaved")}</span>}
          <Button type="submit" disabled={save.isPending || !dirty}>
            {save.isPending && <Spinner />}
            {t("actions.save")}
          </Button>
        </div>
      </form>
    </>
  );
}

function TestBlock({ dirty }) {
  const { t } = useTranslation("config");
  const test = useTestEmail();
  const [to, setTo] = useState("");
  const [toError, setToError] = useState("");
  const [result, setResult] = useState(null);
  const id = useId();

  function send(e) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(to.trim())) return setToError(t("email.toInvalid"));
    setResult(null);
    test.mutate(to.trim(), {
      onSuccess: (r) => {
        setResult({ ok: true, to: r.to ?? to.trim(), source: r.source });
        toast.success(t("email.testSent", { to: r.to ?? to.trim() }));
      },
      onError: (err) => {
        if (err.data?.to) return setToError(String(err.data.to));
        setResult({ ok: false, code: err.data?.code, message: err.message });
      },
    });
  }

  return (
    <section className="rounded-xl border bg-card p-4 sm:p-5" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="text-base font-semibold">{t("email.testTitle")}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{t("email.testHint")}</p>
      {dirty && (
        <Alert className="mt-3">
          <AlertCircle />
          <AlertDescription>{t("email.saveFirst")}</AlertDescription>
        </Alert>
      )}
      <form noValidate onSubmit={send} className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start">
        <Field data-invalid={!!toError || undefined} className="flex-1">
          <FieldLabel htmlFor={`${id}-to`} className="sr-only">{t("email.testTo")}</FieldLabel>
          <Input id={`${id}-to`} type="email" placeholder={t("email.testTo")} autoCapitalize="off" spellCheck={false} value={to} onChange={(e) => { setTo(e.target.value); setToError(""); }} aria-invalid={!!toError || undefined} aria-describedby={toError ? `${id}-to-error` : undefined} />
          {toError && <FieldError id={`${id}-to-error`}>{toError}</FieldError>}
        </Field>
        <Button type="submit" variant="outline" disabled={dirty || test.isPending}>
          {test.isPending ? <Spinner /> : <Send />}
          {t("email.testSend")}
        </Button>
      </form>
      {result && (
        <Alert className="mt-3" variant={result.ok ? "default" : "destructive"} role={result.ok ? "status" : "alert"}>
          {result.ok ? <CheckCircle2 /> : <AlertCircle />}
          <AlertTitle>{result.ok ? t("email.testOkTitle") : t("email.testFailTitle")}</AlertTitle>
          <AlertDescription>
            {result.ok ? t("email.testOkText", { to: result.to, source: t(`email.sources.${result.source}`, { defaultValue: result.source }) }) : result.message}
            {!result.ok && result.code && <code className="mt-1 block text-xs">{result.code}</code>}
          </AlertDescription>
        </Alert>
      )}
    </section>
  );
}
