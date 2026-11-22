import { Mail, Phone } from "lucide-react";
import { useTranslation } from "react-i18next";
import i18n from "i18next";
import { ContactPicker } from "@/components/funil/contact-picker";
import { MoneyInput } from "@/components/funil/money-input";
import { TagInput } from "@/components/funil/tag-input";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { currencySymbol } from "@/lib/format.js";
import { PHONE_EXAMPLE, defaultDdi, normalizePhone } from "@/lib/phone.js";

const NONE = "__none";

function F({ id, label, error, required, hint, className, children }) {
  return (
    <Field data-invalid={!!error || undefined} className={className}>
      <FieldLabel htmlFor={id}>
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </FieldLabel>
      {children}
      {hint && !error && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </Field>
  );
}

const inv = (error, id) => ({ "aria-invalid": !!error || undefined, "aria-describedby": error ? `${id}-error` : undefined });

export function DetailsFields({ draft, set, errors, readOnly, stages, users, sources, campaigns = [], ownerLock = null, tags, tagColors, onStageChange, stageBusy }) {
  const { t } = useTranslation("funil");
  const symbol = currencySymbol();
  return (
    <FieldGroup className="grid gap-4 sm:grid-cols-2">
      <F id="deal-title" label={t("deal.fields.title")} required error={errors.title} className="sm:col-span-2">
        <Input id="deal-title" value={draft.title} maxLength={200} onChange={(e) => set("title", e.target.value)} disabled={readOnly} {...inv(errors.title, "deal-title")} />
      </F>

      <F id="deal-contact" label={t("deal.fields.contact")} error={errors.contact}>
        <ContactPicker id="deal-contact" value={draft.contact} name={draft.contact_name} disabled={readOnly} invalid={!!errors.contact} onChange={(id, name) => { set("contact", id); set("contact_name", name); }} />
      </F>

      <F id="deal-stage" label={t("deal.fields.stage")} required error={errors.stage}>
        <Select value={String(draft.stage ?? "")} onValueChange={(v) => onStageChange(Number(v))} disabled={readOnly || stageBusy}>
          <SelectTrigger id="deal-stage" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {stages.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  <span className="size-2 rounded-full" style={{ backgroundColor: s.color }} aria-hidden="true" />
                  {s.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </F>

      <F id="deal-value" label={t("deal.fields.value")} error={errors.value}>
        <InputGroup>
          <InputGroupAddon>
            <InputGroupText>{symbol}</InputGroupText>
          </InputGroupAddon>
          <MoneyInput id="deal-value" value={draft.value} onValueChange={(v) => set("value", v)} disabled={readOnly} className="tabular-nums" {...inv(errors.value, "deal-value")} />
        </InputGroup>
      </F>

      <F id="deal-recurring" label={t("deal.fields.recurringValue")} error={errors.recurring_value}>
        <InputGroup>
          <InputGroupAddon>
            <InputGroupText>{symbol}</InputGroupText>
          </InputGroupAddon>
          <MoneyInput id="deal-recurring" value={draft.recurring_value} onValueChange={(v) => set("recurring_value", v)} disabled={readOnly} className="tabular-nums" {...inv(errors.recurring_value, "deal-recurring")} />
          <InputGroupAddon align="inline-end">
            <InputGroupText>{t("card.perMonth")}</InputGroupText>
          </InputGroupAddon>
        </InputGroup>
      </F>

      <F id="deal-phone" label={t("deal.fields.phone")} error={errors.phone} hint={t("deal.fields.phoneHint", { example: PHONE_EXAMPLE })}>
        <InputGroup>
          <InputGroupAddon>
            <Phone />
          </InputGroupAddon>
          <InputGroupInput id="deal-phone" type="tel" inputMode="tel" placeholder={PHONE_EXAMPLE} autoComplete="tel" value={draft.phone} onChange={(e) => set("phone", e.target.value)} onBlur={() => draft.phone.trim() && set("phone", normalizePhone(draft.phone, defaultDdi(i18n.resolvedLanguage)))} disabled={readOnly} {...inv(errors.phone, "deal-phone")} />
        </InputGroup>
      </F>

      <F id="deal-email" label={t("deal.fields.email")} error={errors.email}>
        <InputGroup>
          <InputGroupAddon>
            <Mail />
          </InputGroupAddon>
          <InputGroupInput id="deal-email" type="email" value={draft.email} onChange={(e) => set("email", e.target.value)} disabled={readOnly} {...inv(errors.email, "deal-email")} />
        </InputGroup>
      </F>

      <F id="deal-source" label={t("deal.fields.source")} error={errors.source}>
        <Input id="deal-source" list="deal-sources" value={draft.source} maxLength={100} onChange={(e) => set("source", e.target.value)} disabled={readOnly} placeholder={t("deal.sourcePlaceholder")} {...inv(errors.source, "deal-source")} />
        <datalist id="deal-sources">
          {sources.map((s) => (
            <option key={s.id} value={s.name} />
          ))}
        </datalist>
      </F>

      <F id="deal-campaign" label={t("deal.fields.campaign")} error={errors.campaign}>
        <Select value={draft.campaign || NONE} onValueChange={(v) => set("campaign", v === NONE ? "" : v)} disabled={readOnly}>
          <SelectTrigger id="deal-campaign" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value={NONE}>{t("deal.noCampaign")}</SelectItem>
              {/* campanha ligada que não veio na lista (ex.: lista ainda carregando) continua selecionável */}
              {draft.campaign && !campaigns.some((c) => c.code === draft.campaign) && <SelectItem value={draft.campaign}>{draft.campaign}</SelectItem>}
              {campaigns.map((c) => (
                <SelectItem key={c.id} value={c.code}>
                  {c.name}
                  {!c.active && <span className="text-xs text-muted-foreground">({t("deal.campaignInactive")})</span>}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </F>

      <F id="deal-owner" label={t("deal.fields.owner")} error={errors.owner} hint={ownerLock ? t("deal.ownerLocked") : undefined}>
        <Select value={ownerLock ? String(ownerLock.id) : draft.owner ? String(draft.owner) : NONE} onValueChange={(v) => set("owner", v === NONE ? null : Number(v))} disabled={readOnly || !!ownerLock}>
          <SelectTrigger id="deal-owner" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {!ownerLock && <SelectItem value={NONE}>{t("deal.unassigned")}</SelectItem>}
              {(ownerLock ? users.filter((u) => u.id === ownerLock.id) : users).map((u) => (
                <SelectItem key={u.id} value={String(u.id)}>
                  {u.name || u.username}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </F>

      <F id="deal-tags" label={t("deal.fields.tags")} error={errors.tags} className="sm:col-span-2">
        <TagInput id="deal-tags" value={draft.tags} onChange={(v) => set("tags", v)} suggestions={tags} colors={tagColors} disabled={readOnly} invalid={!!errors.tags} />
      </F>
    </FieldGroup>
  );
}

/** Campos do formulário do funil (`form_fields`), com obrigatórios marcados. */
export function PipelineFormFields({ fields, data, set, errors, readOnly }) {
  const { t } = useTranslation("funil");
  const ordered = [...fields].sort((a, b) => a.order - b.order);
  if (!ordered.length) return <p className="text-sm text-muted-foreground">{t("deal.form.empty")}</p>;

  return (
    <FieldGroup className="grid gap-4 sm:grid-cols-2">
      {ordered.map((f) => {
        const id = `ff-${f.key}`;
        const value = data[f.key] ?? "";
        const error = errors[f.key];
        const common = { id, disabled: readOnly, ...inv(error, id) };
        let control;
        if (f.type === "select") {
          control = (
            <Select value={value === "" ? undefined : String(value)} onValueChange={(v) => set(f.key, v)} disabled={readOnly}>
              <SelectTrigger id={id} className="w-full" aria-invalid={!!error || undefined}>
                <SelectValue placeholder={t("deal.form.choose")} />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {f.options.map((o) => (
                    <SelectItem key={o} value={o}>
                      {o}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          );
        } else if (f.type === "bool") {
          control = (
            <div className="flex items-center gap-2 pt-1">
              <Checkbox id={id} checked={!!data[f.key]} onCheckedChange={(v) => set(f.key, v === true)} disabled={readOnly} />
              <span className="text-sm text-muted-foreground">{t("deal.form.yes")}</span>
            </div>
          );
        } else {
          control = <Input {...common} type={f.type === "number" ? "number" : f.type === "date" ? "date" : "text"} value={value} onChange={(e) => set(f.key, e.target.value)} />;
        }
        return (
          <F key={f.key} id={id} label={f.label} required={f.required} error={error}>
            {control}
          </F>
        );
      })}
    </FieldGroup>
  );
}
