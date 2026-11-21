import { Globe, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/config/confirm-delete";
import { EditSheet } from "@/components/config/edit-sheet";
import { EmptyState, ListSkeleton, LoadError, SectionHeader } from "@/components/config/states";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useDeleteSource, useSaveSource } from "@/lib/config-queries.js";
import { useSources } from "@/lib/queries.js";

export default function OrigensSection() {
  const { t } = useTranslation("config");
  const query = useSources();
  const save = useSaveSource();
  const remove = useDeleteSource();
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(null);

  const openSheet = (source) => {
    setEditing(source);
    setName(source.name ?? "");
    setError("");
  };

  function submit() {
    if (!name.trim()) return setError(t("sources.nameRequired"));
    save.mutate(
      { id: editing.id, body: { name: name.trim() } },
      {
        onSuccess: () => {
          toast.success(editing.id ? t("sources.saved") : t("sources.created"));
          setEditing(null);
        },
        onError: (e) => (e.fieldErrors.name ? setError(e.fieldErrors.name) : toast.error(e.message)),
      },
    );
  }

  const sources = query.data ?? [];
  return (
    <>
      <SectionHeader title={t("sources.title")} description={t("sources.description")}>
        <Button onClick={() => openSheet({})}>
          <Plus />
          {t("sources.new")}
        </Button>
      </SectionHeader>

      {query.isPending ? (
        <ListSkeleton rows={3} />
      ) : query.isError ? (
        <LoadError onRetry={() => query.refetch()} />
      ) : sources.length === 0 ? (
        <EmptyState icon={Globe} title={t("sources.emptyTitle")} text={t("sources.emptyText")} action={<Button onClick={() => openSheet({})}><Plus />{t("sources.new")}</Button>} />
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {sources.map((s) => (
            <li key={s.id} className="flex items-center gap-2 rounded-lg border bg-card p-3">
              <Globe className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
              <Button variant="ghost" size="icon" className="size-8" onClick={() => openSheet(s)} aria-label={t("sources.edit", { name: s.name })}>
                <Pencil />
              </Button>
              <Button variant="ghost" size="icon" className="size-8 text-destructive hover:text-destructive" onClick={() => { remove.reset(); setDeleting(s); }} aria-label={t("sources.delete", { name: s.name })}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <EditSheet open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? t("sources.editTitle") : t("sources.new")} onSubmit={submit} pending={save.isPending}>
        <Field data-invalid={!!error || undefined}>
          <FieldLabel htmlFor="source-name">{t("fields.name")}</FieldLabel>
          <Input id="source-name" value={name} maxLength={80} autoFocus onChange={(e) => { setName(e.target.value); setError(""); }} aria-invalid={!!error || undefined} aria-describedby={error ? "source-name-error" : undefined} />
          {error && <FieldError id="source-name-error">{error}</FieldError>}
        </Field>
      </EditSheet>

      <ConfirmDelete
        target={deleting}
        title={t("sources.deleteTitle", { name: deleting?.name })}
        description={t("sources.deleteText")}
        onConfirm={() => remove.mutate(deleting.id, { onSuccess: () => { toast.success(t("sources.deleted", { name: deleting.name })); setDeleting(null); } })}
        onClose={() => setDeleting(null)}
        pending={remove.isPending}
        error={remove.error}
      />
    </>
  );
}
