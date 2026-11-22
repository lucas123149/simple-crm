import { Mail } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AvatarCard } from "@/components/perfil/avatar-card";
import { PasswordField } from "@/components/perfil/password-field";
import { StrengthMeter } from "@/components/perfil/strength-meter";
import { UserAvatar } from "@/components/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { useAuth } from "@/lib/auth.jsx";
import { passwordStrength } from "@/lib/profile.js";
import { useChangeEmail, useChangePassword, useSaveName } from "@/lib/profile-queries.js";

function Card({ id, title, description, children }) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5" aria-labelledby={id}>
      <div>
        <h2 id={id} className="text-base font-semibold">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/** Campo com rótulo e erro ligados por id (acessível). */
function F({ id, label, error, hint, children }) {
  return (
    <Field data-invalid={!!error || undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children}
      {hint && !error && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </Field>
  );
}
const described = (id, error, hint) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);

function SubmitButton({ pending, children, ...props }) {
  return (
    <Button type="submit" disabled={pending} {...props}>
      {pending && <Spinner />}
      {children}
    </Button>
  );
}

function NameCard({ me }) {
  const { t } = useTranslation("perfil");
  const uid = useId();
  const [first, setFirst] = useState(me.first_name ?? "");
  const [last, setLast] = useState(me.last_name ?? "");
  const [errors, setErrors] = useState({});
  const save = useSaveName();
  const dirty = first.trim() !== (me.first_name ?? "") || last.trim() !== (me.last_name ?? "");

  function submit(event) {
    event.preventDefault();
    setErrors({});
    save.mutate(
      { first_name: first.trim(), last_name: last.trim() },
      {
        onSuccess: (m) => {
          setFirst(m?.first_name ?? first.trim());
          setLast(m?.last_name ?? last.trim());
          toast.success(t("name.saved"));
        },
        onError: (e) => {
          setErrors(e.fieldErrors);
          if (!Object.keys(e.fieldErrors).length) toast.error(e.message);
        },
      },
    );
  }

  return (
    <Card id={`${uid}-name`} title={t("name.title")} description={t("name.description")}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FieldGroup className="grid gap-4 sm:grid-cols-2">
          <F id={`${uid}-first`} label={t("name.first")} error={errors.first_name}>
            <Input id={`${uid}-first`} value={first} onChange={(e) => setFirst(e.target.value)} autoComplete="given-name" maxLength={150} aria-invalid={!!errors.first_name || undefined} aria-describedby={described(`${uid}-first`, errors.first_name)} />
          </F>
          <F id={`${uid}-last`} label={t("name.last")} error={errors.last_name}>
            <Input id={`${uid}-last`} value={last} onChange={(e) => setLast(e.target.value)} autoComplete="family-name" maxLength={150} aria-invalid={!!errors.last_name || undefined} aria-describedby={described(`${uid}-last`, errors.last_name)} />
          </F>
        </FieldGroup>
        <div>
          <SubmitButton pending={save.isPending} disabled={save.isPending || !dirty}>
            {t("name.save")}
          </SubmitButton>
        </div>
      </form>
    </Card>
  );
}

function EmailCard({ me }) {
  const { t } = useTranslation("perfil");
  const uid = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const change = useChangeEmail();

  function submit(event) {
    event.preventDefault();
    const next = {};
    if (!email.trim()) next.email = t("email.required");
    if (!password) next.current_password = t("password.currentRequired");
    setErrors(next);
    if (Object.keys(next).length) return;
    change.mutate(
      { email: email.trim(), current_password: password },
      {
        onSuccess: () => {
          setEmail("");
          setPassword("");
          toast.success(t("email.saved"));
        },
        onError: (e) => {
          setErrors(e.fieldErrors);
          if (!Object.keys(e.fieldErrors).length) toast.error(e.message);
        },
      },
    );
  }

  return (
    <Card id={`${uid}-email`} title={t("email.title")} description={t("email.description", { email: me.email || "—" })}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FieldGroup>
          <F id={`${uid}-new`} label={t("email.new")} error={errors.email}>
            <InputGroup>
              <InputGroupAddon>
                <Mail />
              </InputGroupAddon>
              <InputGroupInput id={`${uid}-new`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="nome@empresa.com" aria-invalid={!!errors.email || undefined} aria-describedby={described(`${uid}-new`, errors.email)} />
            </InputGroup>
          </F>
          <F id={`${uid}-pw`} label={t("password.current")} error={errors.current_password}>
            <PasswordField id={`${uid}-pw`} value={password} onChange={setPassword} autoComplete="current-password" invalid={!!errors.current_password} describedBy={described(`${uid}-pw`, errors.current_password)} />
          </F>
        </FieldGroup>
        <div>
          <SubmitButton pending={change.isPending}>{t("email.submit")}</SubmitButton>
        </div>
      </form>
    </Card>
  );
}

function PasswordCard({ me }) {
  const { t } = useTranslation("perfil");
  const uid = useId();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState({});
  const change = useChangePassword();
  const strength = passwordStrength(next, [me.username, me.email?.split("@")[0]]);

  function submit(event) {
    event.preventDefault();
    const found = {};
    if (!current) found.current_password = t("password.currentRequired");
    if (!next) found.new_password = t("password.newRequired");
    else if (!strength.longEnough) found.new_password = t("password.tooShort");
    if (confirm !== next) found.confirm = t("password.mismatch");
    setErrors(found);
    if (Object.keys(found).length) return;
    change.mutate(
      { current_password: current, new_password: next },
      {
        onSuccess: () => {
          setCurrent("");
          setNext("");
          setConfirm("");
          toast.success(t("password.saved")); // 204: a sessão continua, sem novo login
        },
        onError: (e) => {
          setErrors(e.fieldErrors);
          if (!Object.keys(e.fieldErrors).length) toast.error(e.message);
        },
      },
    );
  }

  return (
    <Card id={`${uid}-pwcard`} title={t("password.title")} description={t("password.description")}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <FieldGroup>
          <F id={`${uid}-cur`} label={t("password.current")} error={errors.current_password}>
            <PasswordField id={`${uid}-cur`} value={current} onChange={setCurrent} autoComplete="current-password" invalid={!!errors.current_password} describedBy={described(`${uid}-cur`, errors.current_password)} />
          </F>
          <F id={`${uid}-new`} label={t("password.new")} error={errors.new_password} hint={t("password.hint")}>
            <PasswordField id={`${uid}-new`} value={next} onChange={setNext} autoComplete="new-password" invalid={!!errors.new_password} describedBy={[described(`${uid}-new`, errors.new_password, true), next && `${uid}-meter`].filter(Boolean).join(" ")} />
            <StrengthMeter score={strength.score} id={`${uid}-meter`} />
          </F>
          <F id={`${uid}-conf`} label={t("password.confirm")} error={errors.confirm}>
            <PasswordField id={`${uid}-conf`} value={confirm} onChange={setConfirm} autoComplete="new-password" invalid={!!errors.confirm} describedBy={described(`${uid}-conf`, errors.confirm)} />
          </F>
        </FieldGroup>
        <div>
          <SubmitButton pending={change.isPending}>{t("password.submit")}</SubmitButton>
        </div>
      </form>
    </Card>
  );
}

export function PerfilPage() {
  const { t } = useTranslation(["perfil", "common"]);
  const { me } = useAuth();
  const roles = Object.entries(me.roles).filter(([, on]) => on).map(([key]) => key);
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <header className="flex items-center gap-4">
        <UserAvatar me={me} className="size-14 text-lg" />
        <div className="min-w-0">
          <h2 className="truncate text-xl font-semibold tracking-tight">{me.name}</h2>
          <p className="truncate text-sm text-muted-foreground">{me.email || `@${me.username}`}</p>
          {me.supervisor?.name && <p className="truncate text-sm text-muted-foreground">{t("supervisor", { name: me.supervisor.name })}</p>}
          <div className="mt-1 flex flex-wrap gap-1">
            {roles.map((role) => (
              <Badge key={role} variant="secondary">
                {t(`roles.${role}`, { ns: "common" })}
              </Badge>
            ))}
          </div>
        </div>
      </header>
      <div className="grid gap-4 lg:grid-cols-2">
        <AvatarCard me={me} />
        <NameCard key={`${me.first_name}|${me.last_name}`} me={me} />
        <EmailCard me={me} />
        <PasswordCard me={me} />
      </div>
    </div>
  );
}
