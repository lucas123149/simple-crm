import { Pencil, Plus, Tag, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ColorPicker } from "@/components/config/color-picker";
import { ConfirmDelete } from "@/components/config/confirm-delete";
import { EditSheet } from "@/components/config/edit-sheet";
import { EmptyState, ListSkeleton, LoadError, SectionHeader } from "@/components/config/states";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useDeleteTag, useSaveTag } from "@/lib/config-queries.js";
import { DEFAULT_COLOR } from "@/lib/config.js";
import { useTags } from "@/lib/queries.js";

export default function TagsSection() {
  const { t } = useTranslation("config");
  const query = useTags();
  const save = useSaveTag();
  const remove = useDeleteTag();
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState({ name: "", color: DEFAULT_COLOR });
  const [errors, setErrors] = useState({});
  const [deleting, setDeleting] = useState(null);

  const openSheet = (tag) => {
    setEditing(tag);
    setDraft({ name: tag.name ?? "", color: tag.color ?? DEFAULT_COLOR });
    setErrors({});
  };
  const set = (field, value) => {
    setDraft((d) => ({ ...d, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  function submit() {
    if (!draft.name.trim()) return setErrors({ name: t("tags.nameRequired") });
    save.mutate(
      { id: editing.id, body: { name: draft.name.trim(), color: draft.color } },
      {
        onSuccess: () => {
          toast.success(editing.id ? t("tags.saved") : t("tags.created"));
          setEditing(null);
        },
        onError: (e) => (Object.keys(e.fieldErrors).length ? setErrors(e.fieldErrors) : toast.error(e.message)),
      },
    );
  }

  const tags = query.data ?? [];
  return (
    <>
      <SectionHeader title={t("tags.title")} description={t("tags.description")}>
        <Button onClick={() => openSheet({})}>
          <Plus />
          {t("tags.new")}
        </Button>
      </SectionHeader>

      {query.isPending ? (
        <ListSkeleton rows={3} />
      ) : query.isError ? (
        <LoadError onRetry={() => query.refetch()} />
      ) : tags.length === 0 ? (
        <EmptyState icon={Tag} title={t("tags.emptyTitle")} text={t("tags.emptyText")} action={<Button onClick={() => openSheet({})}><Plus />{t("tags.new")}</Button>} />
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {tags.map((tag) => (
            <li key={tag.id} className="flex items-center gap-2 rounded-lg border bg-card p-3">
              <span className="min-w-0 flex-1">
                <span className="inline-flex max-w-full items-center gap-2 rounded-full border-2 px-3 py-1 text-sm font-medium" style={{ borderColor: tag.color }}>
                  <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: tag.color }} aria-hidden="true" />
                  <span className="truncate">{tag.name}</span>
                </span>
              </span>
              <Button variant="ghost" size="icon" className="size-8" onClick={() => openSheet(tag)} aria-label={t("tags.edit", { name: tag.name })}>
                <Pencil />
              </Button>
              <Button variant="ghost" size="icon" className="size-8 text-destructive hover:text-destructive" onClick={() => { remove.reset(); setDeleting(tag); }} aria-label={t("tags.delete", { name: tag.name })}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <EditSheet open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? t("tags.editTitle") : t("tags.new")} onSubmit={submit} pending={save.isPending}>
        <Field data-invalid={!!errors.name || undefined}>
          <FieldLabel htmlFor="tag-name">{t("fields.name")}</FieldLabel>
          <Input id="tag-name" value={draft.name} maxLength={50} autoFocus onChange={(e) => set("name", e.target.value)} aria-invalid={!!errors.name || undefined} aria-describedby={errors.name ? "tag-name-error" : undefined} />
          {errors.name && <FieldError id="tag-name-error">{errors.name}</FieldError>}
        </Field>
        <Field data-invalid={!!errors.color || undefined}>
          <FieldLabel htmlFor="tag-color">{t("fields.color")}</FieldLabel>
          <ColorPicker id="tag-color" value={draft.color} onChange={(v) => set("color", v)} label={t("fields.color")} />
          {errors.color && <FieldError>{errors.color}</FieldError>}
        </Field>
      </EditSheet>

      <ConfirmDelete
        target={deleting}
        title={t("tags.deleteTitle", { name: deleting?.name })}
        description={t("tags.deleteText")}
        onConfirm={() => remove.mutate(deleting.id, { onSuccess: () => { toast.success(t("tags.deleted", { name: deleting.name })); setDeleting(null); } })}
        onClose={() => setDeleting(null)}
        pending={remove.isPending}
        error={remove.error}
      />
    </>
  );
}
