import { CalendarDays, Link2, Megaphone, Pencil, Plus, Trash2, User } from "lucide-react";
import i18n from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { CampaignShare } from "@/components/config/campaign-share";
import { ConfirmDelete } from "@/components/config/confirm-delete";
import { EditSheet } from "@/components/config/edit-sheet";
import { EmptyState, ListSkeleton, LoadError, SectionHeader } from "@/components/config/states";
import { DatePicker } from "@/components/date-picker.jsx";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { app } from "@/config/app.js";
import { campaignStatus, slugify } from "@/lib/campaigns.js";
import { useDeleteCampaign, useSaveCampaign } from "@/lib/config-queries.js";
import { formatNumber } from "@/lib/format.js";
import { useCampaigns, useSources, useUsers } from "@/lib/queries.js";
import { cn } from "@/lib/utils";

await i18n.loadNamespaces("relatorios"); // o seletor de data usa este namespace

const NONE = "__none";
const EMPTY = { name: "", code: "", description: "", owner: null, source: null, valid_from: "", valid_until: "", max_uses: "", active: true };
const TONE = { live: "text-success", inactive: "text-muted-foreground", scheduled: "text-muted-foreground", expired: "text-destructive", exhausted: "text-destructive" };

const draftOf = (c) => ({ name: c.name ?? "", code: c.code ?? "", description: c.description ?? "", owner: c.owner ?? null, source: c.source ?? null, valid_from: c.valid_from ?? "", valid_until: c.valid_until ?? "", max_uses: c.max_uses == null ? "" : String(c.max_uses), active: c.active ?? true });

function payloadOf(d) {
  const max = d.max_uses.trim();
  return { name: d.name.trim(), code: d.code.trim(), description: d.description.trim(), owner: d.owner, source: d.source, valid_from: d.valid_from || null, valid_until: d.valid_until || null, max_uses: max === "" ? null : Number(max), active: d.active };
}

function Counter({ label, value }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums">{formatNumber(value)}</dd>
    </div>
  );
}

export default function CampanhasSection() {
  const { t, i18n: i18 } = useTranslation("config");
  const query = useCampaigns();
  const users = useUsers().data ?? [];
  const sources = useSources().data ?? [];
  const save = useSaveCampaign();
  const remove = useDeleteCampaign();
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(EMPTY);
  const [codeTouched, setCodeTouched] = useState(false);
  const [errors, setErrors] = useState({});
  const [deleting, setDeleting] = useState(null);
  const [sharing, setSharing] = useState(null);

  const date = (iso) => new Intl.DateTimeFormat(i18.resolvedLanguage).format(new Date(`${iso}T12:00:00`));
  const set = (key, value) => {
    setDraft((d) => ({ ...d, [key]: value, ...(key === "name" && !codeTouched && !editing?.id ? { code: slugify(value) } : {}) }));
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
  };
  const openSheet = (campaign) => {
    setEditing(campaign);
    setDraft(campaign.id ? draftOf(campaign) : EMPTY);
    setCodeTouched(!!campaign.id);
    setErrors({});
  };

  function submit() {
    const next = {};
    if (!draft.name.trim()) next.name = t("campaigns.nameRequired");
    if (!draft.code.trim()) next.code = t("campaigns.codeRequired");
    if (draft.max_uses.trim() !== "" && !/^\d+$/.test(draft.max_uses.trim())) next.max_uses = t("campaigns.maxUsesInvalid");
    if (draft.valid_from && draft.valid_until && draft.valid_until < draft.valid_from) next.valid_until = t("campaigns.rangeInvalid");
    setErrors(next);
    if (Object.keys(next).length) return;
    save.mutate(
      { id: editing.id, body: payloadOf(draft) },
      {
        onSuccess: () => {
          toast.success(editing.id ? t("campaigns.saved") : t("campaigns.created"));
          setEditing(null);
        },
        onError: (e) => (Object.keys(e.fieldErrors).length ? setErrors(e.fieldErrors) : toast.error(e.message)),
      },
    );
  }

  const campaigns = query.data ?? [];
  const newButton = (
    <Button onClick={() => openSheet({})}>
      <Plus />
      {t("campaigns.new")}
    </Button>
  );
  const err = (key) => errors[key];
  const aria = (key) => ({ "aria-invalid": !!err(key) || undefined, "aria-describedby": err(key) ? `camp-${key}-error` : undefined });

  return (
    <>
      <SectionHeader title={t("campaigns.title")} description={t("campaigns.description")}>
        {newButton}
      </SectionHeader>
      {!app.publicLeads && <p className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">{t("campaigns.publicOff")}</p>}

      {query.isPending ? (
        <ListSkeleton rows={3} />
      ) : query.isError ? (
        <LoadError onRetry={() => query.refetch()} />
      ) : campaigns.length === 0 ? (
        <EmptyState icon={Megaphone} title={t("campaigns.emptyTitle")} text={t("campaigns.emptyText")} action={newButton} />
      ) : (
        <ul className="flex flex-col gap-2">
          {campaigns.map((c) => {
            const status = campaignStatus(c);
            const owner = users.find((u) => u.id === c.owner)?.name;
            const source = sources.find((s) => s.id === c.source)?.name;
            return (
              <li key={c.id} className="flex flex-col gap-3 rounded-lg border bg-card p-3">
                <div className="flex items-start gap-2">
                  <Megaphone className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-medium break-words">{c.name}</span>
                      <Badge variant="outline" className={cn(TONE[status])}>{t(`campaigns.status.${status}`)}</Badge>
                    </div>
                    <code className="text-xs text-muted-foreground">{c.code}</code>
                  </div>
                  <div className="flex shrink-0 items-center">
                    {app.publicLeads && (
                      <Button variant="ghost" size="icon" className="size-8" onClick={() => setSharing(c)} aria-label={t("campaigns.shareAria", { name: c.name })}>
                        <Link2 />
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" className="size-8" onClick={() => openSheet(c)} aria-label={t("campaigns.edit", { name: c.name })}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon" className="size-8 text-destructive hover:text-destructive" onClick={() => { remove.reset(); setDeleting(c); }} aria-label={t("campaigns.delete", { name: c.name })}>
                      <Trash2 />
                    </Button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1"><User className="size-3.5" aria-hidden="true" />{owner ?? t("campaigns.noOwner")}</span>
                  <span>{t("campaigns.sourceLabel")}: {source ?? t("campaigns.noSource")}</span>
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="size-3.5" aria-hidden="true" />
                    {c.valid_from || c.valid_until ? t("campaigns.validity", { from: c.valid_from ? date(c.valid_from) : "…", to: c.valid_until ? date(c.valid_until) : "…" }) : t("campaigns.noValidity")}
                  </span>
                </div>
                <dl className="grid grid-cols-4 gap-2 border-t pt-2">
                  <div className="flex min-w-0 flex-col">
                    <dt className="text-xs text-muted-foreground">{t("campaigns.uses")}</dt>
                    <dd className="text-sm font-semibold tabular-nums">{c.max_uses == null ? `${formatNumber(c.leads)} / ∞` : `${formatNumber(c.leads)} / ${formatNumber(c.max_uses)}`}</dd>
                  </div>
                  <Counter label={t("campaigns.visits")} value={c.visits} />
                  <Counter label={t("campaigns.leads")} value={c.leads} />
                  <Counter label={t("campaigns.sales")} value={c.won} />
                </dl>
              </li>
            );
          })}
        </ul>
      )}

      <EditSheet open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? t("campaigns.editTitle") : t("campaigns.new")} onSubmit={submit} pending={save.isPending}>
        <Field data-invalid={!!err("name") || undefined}>
          <FieldLabel htmlFor="camp-name">{t("fields.name")}</FieldLabel>
          <Input id="camp-name" value={draft.name} maxLength={120} autoFocus onChange={(e) => set("name", e.target.value)} {...aria("name")} />
          {err("name") && <FieldError id="camp-name-error">{err("name")}</FieldError>}
        </Field>
        <Field data-invalid={!!err("code") || undefined}>
          <FieldLabel htmlFor="camp-code">{t("campaigns.code")}</FieldLabel>
          <Input id="camp-code" value={draft.code} maxLength={60} className="font-mono" autoCapitalize="none" spellCheck={false} onChange={(e) => { setCodeTouched(true); set("code", e.target.value); }} {...aria("code")} />
          {err("code") ? <FieldError id="camp-code-error">{err("code")}</FieldError> : <FieldDescription>{editing?.id ? t("campaigns.codeWarn") : t("campaigns.codeHint")}</FieldDescription>}
        </Field>
        <Field>
          <FieldLabel htmlFor="camp-description">{t("campaigns.descriptionField")}</FieldLabel>
          <Textarea id="camp-description" rows={2} value={draft.description} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!err("owner") || undefined}>
            <FieldLabel htmlFor="camp-owner">{t("campaigns.owner")}</FieldLabel>
            <Select value={draft.owner ? String(draft.owner) : NONE} onValueChange={(v) => set("owner", v === NONE ? null : Number(v))}>
              <SelectTrigger id="camp-owner" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>{t("campaigns.noOwner")}</SelectItem>
                {users.map((u) => <SelectItem key={u.id} value={String(u.id)}>{u.name || u.username}</SelectItem>)}
              </SelectContent>
            </Select>
            {err("owner") && <FieldError id="camp-owner-error">{err("owner")}</FieldError>}
          </Field>
          <Field data-invalid={!!err("source") || undefined}>
            <FieldLabel htmlFor="camp-source">{t("campaigns.source")}</FieldLabel>
            <Select value={draft.source ? String(draft.source) : NONE} onValueChange={(v) => set("source", v === NONE ? null : Number(v))}>
              <SelectTrigger id="camp-source" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>{t("campaigns.noSource")}</SelectItem>
                {sources.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {err("source") && <FieldError id="camp-source-error">{err("source")}</FieldError>}
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={!!err("valid_from") || undefined}>
            <FieldLabel htmlFor="camp-from">{t("campaigns.validFrom")}</FieldLabel>
            <DatePicker id="camp-from" label={t("campaigns.validFrom")} className="w-full" value={draft.valid_from} max={draft.valid_until} onChange={(v) => set("valid_from", v)} />
            {err("valid_from") && <FieldError id="camp-valid_from-error">{err("valid_from")}</FieldError>}
          </Field>
          <Field data-invalid={!!err("valid_until") || undefined}>
            <FieldLabel htmlFor="camp-until">{t("campaigns.validUntil")}</FieldLabel>
            <DatePicker id="camp-until" label={t("campaigns.validUntil")} className="w-full" value={draft.valid_until} min={draft.valid_from} onChange={(v) => set("valid_until", v)} />
            {err("valid_until") && <FieldError id="camp-valid_until-error">{err("valid_until")}</FieldError>}
          </Field>
        </div>
        <Field data-invalid={!!err("max_uses") || undefined}>
          <FieldLabel htmlFor="camp-max">{t("campaigns.maxUses")}</FieldLabel>
          <Input id="camp-max" type="number" inputMode="numeric" min={1} value={draft.max_uses} placeholder={t("campaigns.unlimited")} onChange={(e) => set("max_uses", e.target.value)} {...aria("max_uses")} />
          {err("max_uses") ? <FieldError id="camp-max_uses-error">{err("max_uses")}</FieldError> : <FieldDescription>{t("campaigns.maxUsesHint")}</FieldDescription>}
        </Field>
        <label htmlFor="camp-active" className="flex items-center gap-2 text-sm">
          <Checkbox id="camp-active" checked={draft.active} onCheckedChange={(v) => set("active", v === true)} />
          {t("campaigns.active")}
        </label>
      </EditSheet>

      <CampaignShare campaign={sharing} onClose={() => setSharing(null)} />

      <ConfirmDelete
        target={deleting}
        title={t("campaigns.deleteTitle", { name: deleting?.name })}
        description={t("campaigns.deleteText")}
        onConfirm={() => remove.mutate(deleting.id, { onSuccess: () => { toast.success(t("campaigns.deleted", { name: deleting.name })); setDeleting(null); } })}
        onClose={() => setDeleting(null)}
        pending={remove.isPending}
        error={remove.error}
      />
    </>
  );
}