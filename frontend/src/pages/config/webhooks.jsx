import { Pencil, Plus, RotateCw, Trash2, Webhook } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/config/confirm-delete";
import { EditSheet } from "@/components/config/edit-sheet";
import { SecretField } from "@/components/config/secret-field";
import { EmptyState, ListSkeleton, LoadError, SectionHeader } from "@/components/config/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { useDeleteWebhook, useDeliveries, useResend, useSaveWebhook, useWebhooks } from "@/lib/config-queries.js";
import { WEBHOOK_EVENTS, eventKey, validateWebhookUrl } from "@/lib/config.js";
import { formatDateTime } from "@/lib/format.js";
import { cn } from "@/lib/utils";

const EMPTY = { url: "", description: "", events: [], active: true };

const STATE_STYLE = {
  entregue: "border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:text-emerald-400",
  pendente: "border-amber-600/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  falhou: "border-destructive/30 bg-destructive/10 text-destructive",
};

function StateBadge({ state }) {
  const { t } = useTranslation("config");
  return (
    <Badge variant="outline" className={cn("font-medium", STATE_STYLE[state])}>
      {t(`webhooks.state.${state}`, { defaultValue: state })}
    </Badge>
  );
}

export default function WebhooksSection() {
  const { t } = useTranslation("config");
  const query = useWebhooks();
  const save = useSaveWebhook();
  const remove = useDeleteWebhook();
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [deleting, setDeleting] = useState(null);

  const openSheet = (hook) => {
    setEditing(hook);
    setDraft({ ...EMPTY, ...hook, description: hook.description ?? "", events: hook.events ?? [] });
    setErrors({});
  };
  const set = (field, value) => {
    setDraft((d) => ({ ...d, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };
  const toggleEvent = (event, on) => set("events", on ? [...draft.events, event] : draft.events.filter((e) => e !== event));

  function submit() {
    const next = {};
    if (!validateWebhookUrl(draft.url)) next.url = t("webhooks.urlInvalid");
    if (draft.events.length === 0) next.events = t("webhooks.eventsRequired");
    if (Object.keys(next).length) return setErrors(next);
    const body = { url: draft.url.trim(), description: draft.description.trim(), events: WEBHOOK_EVENTS.filter((e) => draft.events.includes(e)), active: draft.active };
    save.mutate(
      { id: editing.id, body },
      {
        onSuccess: () => {
          toast.success(editing.id ? t("webhooks.saved") : t("webhooks.created"));
          setEditing(null);
        },
        onError: (e) => (Object.keys(e.fieldErrors).length ? setErrors(e.fieldErrors) : toast.error(e.message)),
      },
    );
  }

  const hooks = query.data ?? [];
  return (
    <>
      <SectionHeader title={t("webhooks.title")} description={t("webhooks.description")}>
        <Button onClick={() => openSheet({})}>
          <Plus />
          {t("webhooks.new")}
        </Button>
      </SectionHeader>

      {query.isPending ? (
        <ListSkeleton rows={2} />
      ) : query.isError ? (
        <LoadError onRetry={() => query.refetch()} />
      ) : hooks.length === 0 ? (
        <EmptyState icon={Webhook} title={t("webhooks.emptyTitle")} text={t("webhooks.emptyText")} action={<Button onClick={() => openSheet({})}><Plus />{t("webhooks.new")}</Button>} />
      ) : (
        <ul className="flex flex-col gap-3">
          {hooks.map((hook) => (
            <li key={hook.id} className="rounded-lg border bg-card p-4">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="break-all font-mono text-sm font-medium">{hook.url}</p>
                  {hook.description && <p className="mt-0.5 text-sm text-muted-foreground">{hook.description}</p>}
                </div>
                <Badge variant={hook.active ? "secondary" : "outline"} className="shrink-0">
                  {hook.active ? t("webhooks.active") : t("webhooks.inactive")}
                </Badge>
                <Button variant="ghost" size="icon" className="size-8 shrink-0" onClick={() => openSheet(hook)} aria-label={t("webhooks.edit", { name: hook.url })}>
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon" className="size-8 shrink-0 text-destructive hover:text-destructive" onClick={() => { remove.reset(); setDeleting(hook); }} aria-label={t("webhooks.delete", { name: hook.url })}>
                  <Trash2 />
                </Button>
              </div>
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={t("webhooks.events")}>
                {hook.events.map((event) => (
                  <li key={event}>
                    <Badge variant="outline" className="font-normal">{t(`webhooks.eventNames.${eventKey(event)}`, { defaultValue: event })}</Badge>
                  </li>
                ))}
              </ul>
              <div className="mt-3 max-w-md">
                <p className="mb-1 text-xs text-muted-foreground">{t("webhooks.secret")}</p>
                <SecretField value={hook.secret} label={t("webhooks.secret")} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <Deliveries hooks={hooks} />

      <EditSheet open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? t("webhooks.editTitle") : t("webhooks.new")} onSubmit={submit} pending={save.isPending}>
        <Field data-invalid={!!errors.url || undefined}>
          <FieldLabel htmlFor="hook-url">{t("webhooks.url")}</FieldLabel>
          <Input id="hook-url" type="url" inputMode="url" placeholder="https://" value={draft.url} maxLength={500} autoFocus onChange={(e) => set("url", e.target.value)} aria-invalid={!!errors.url || undefined} aria-describedby={errors.url ? "hook-url-error" : undefined} />
          {errors.url && <FieldError id="hook-url-error">{errors.url}</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="hook-description">{t("webhooks.descriptionLabel")}</FieldLabel>
          <Input id="hook-description" value={draft.description} maxLength={200} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <fieldset className="flex flex-col gap-2" aria-describedby={errors.events ? "hook-events-error" : undefined}>
          <legend className="mb-1 text-sm font-medium">{t("webhooks.events")}</legend>
          {WEBHOOK_EVENTS.map((event) => (
            <label key={event} className="flex cursor-pointer items-start gap-2 rounded-md border p-2.5 text-sm has-[:checked]:border-primary/50 has-[:checked]:bg-primary/5">
              <Checkbox className="mt-0.5" checked={draft.events.includes(event)} onCheckedChange={(on) => toggleEvent(event, on === true)} />
              <span>
                <span className="block font-medium">{t(`webhooks.eventNames.${eventKey(event)}`, { defaultValue: event })}</span>
                <code className="text-xs text-muted-foreground">{event}</code>
              </span>
            </label>
          ))}
          {errors.events && <FieldError id="hook-events-error">{errors.events}</FieldError>}
        </fieldset>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <Checkbox checked={draft.active} onCheckedChange={(on) => set("active", on === true)} />
          {t("webhooks.activeLabel")}
        </label>
        {editing?.id && (
          <Field>
            <FieldLabel htmlFor="hook-secret">{t("webhooks.secret")}</FieldLabel>
            <SecretField id="hook-secret" value={editing.secret} label={t("webhooks.secret")} />
            <FieldDescription>{t("webhooks.secretHint")}</FieldDescription>
          </Field>
        )}
      </EditSheet>

      <ConfirmDelete
        target={deleting}
        title={t("webhooks.deleteTitle")}
        description={t("webhooks.deleteText", { name: deleting?.url })}
        onConfirm={() => remove.mutate(deleting.id, { onSuccess: () => { toast.success(t("webhooks.deleted")); setDeleting(null); } })}
        onClose={() => setDeleting(null)}
        pending={remove.isPending}
        error={remove.error}
      />
    </>
  );
}

function Deliveries({ hooks }) {
  const { t } = useTranslation("config");
  const [endpoint, setEndpoint] = useState("all");
  const [success, setSuccess] = useState("all");
  const query = useDeliveries({ endpoint: endpoint === "all" ? "" : endpoint, success });
  const resend = useResend();
  const [resendingId, setResendingId] = useState(null);
  const rows = Array.isArray(query.data) ? query.data : (query.data?.results ?? []);
  const urlOf = (id) => hooks.find((h) => h.id === id)?.url ?? `#${id}`;

  function doResend(row) {
    setResendingId(row.id);
    resend.mutate(row.id, {
      onSuccess: () => toast.success(t("webhooks.resent")),
      onError: (e) => toast.error(e.message),
      onSettled: () => setResendingId(null),
    });
  }

  const ResendButton = ({ row }) => (
    <Button variant="outline" size="sm" disabled={resendingId === row.id} onClick={() => doResend(row)} aria-label={t("webhooks.resendFor", { event: row.event })}>
      {resendingId === row.id ? <Spinner /> : <RotateCw />}
      {t("webhooks.resend")}
    </Button>
  );

  return (
    <section className="mt-10" aria-labelledby="deliveries-title">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 id="deliveries-title" className="text-base font-semibold">{t("webhooks.deliveries")}</h3>
          <p className="text-sm text-muted-foreground">{t("webhooks.deliveriesHint")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select value={endpoint} onValueChange={setEndpoint}>
            <SelectTrigger className="w-full sm:w-56" aria-label={t("webhooks.filterEndpoint")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("webhooks.allEndpoints")}</SelectItem>
              {hooks.map((h) => (
                <SelectItem key={h.id} value={String(h.id)}>{h.url}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={success} onValueChange={setSuccess}>
            <SelectTrigger className="w-full sm:w-40" aria-label={t("webhooks.filterResult")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("webhooks.resultAll")}</SelectItem>
              <SelectItem value="true">{t("webhooks.resultOk")}</SelectItem>
              <SelectItem value="false">{t("webhooks.resultFail")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {query.isPending ? (
        <ListSkeleton rows={3} />
      ) : query.isError ? (
        <LoadError onRetry={() => query.refetch()} />
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t("webhooks.noDeliveries")}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((row) => (
              <li key={row.id} className="rounded-lg border bg-card p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{t(`webhooks.eventNames.${eventKey(row.event)}`, { defaultValue: row.event })}</span>
                  <StateBadge state={row.state} />
                </div>
                <p className="mt-1 break-all font-mono text-xs text-muted-foreground">{urlOf(row.endpoint)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatDateTime(row.created_at)} · {t("webhooks.attempts", { count: row.attempts })} · {t("webhooks.http")} {row.status_code ?? "—"}
                </p>
                <div className="mt-2"><ResendButton row={row} /></div>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-lg border md:block">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">{t("webhooks.colWhen")}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{t("webhooks.colEvent")}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{t("webhooks.colEndpoint")}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{t("webhooks.colStatus")}</th>
                  <th scope="col" className="px-3 py-2 font-medium">{t("webhooks.http")}</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">{t("webhooks.colAttempts")}</th>
                  <th scope="col" className="px-3 py-2"><span className="sr-only">{t("webhooks.resend")}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap px-3 py-2">{formatDateTime(row.created_at)}</td>
                    <td className="px-3 py-2">{t(`webhooks.eventNames.${eventKey(row.event)}`, { defaultValue: row.event })}</td>
                    <td className="max-w-56 truncate px-3 py-2 font-mono text-xs" title={urlOf(row.endpoint)}>{urlOf(row.endpoint)}</td>
                    <td className="px-3 py-2"><StateBadge state={row.state} /></td>
                    <td className="px-3 py-2 tabular-nums">{row.status_code ?? "—"}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{row.attempts}</td>
                    <td className="px-3 py-2 text-right"><ResendButton row={row} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
