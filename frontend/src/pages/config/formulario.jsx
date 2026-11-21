import { ClipboardList, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ChipsEditor } from "@/components/config/chips-editor";
import { ConfirmDelete } from "@/components/config/confirm-delete";
import { EditSheet } from "@/components/config/edit-sheet";
import { PipelinePicker, usePickedPipeline } from "@/components/config/pipeline-picker";
import { SortableList } from "@/components/config/sortable-list";
import { EmptyState, ListSkeleton, LoadError, SectionHeader } from "@/components/config/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDeleteFormField, useReorder, useSaveFormField } from "@/lib/config-queries.js";
import { byOrder, nextOrder, reorderPatches } from "@/lib/config.js";
import { usePipelines } from "@/lib/queries.js";

const TYPES = ["text", "number", "date", "select", "bool"];
const blank = { label: "", type: "text", options: [], required: false };

export default function FormularioSection() {
  const { t } = useTranslation("config");
  const query = usePipelines();
  const { pipeline, setPipeline } = usePickedPipeline(query.data);
  const save = useSaveFormField();
  const remove = useDeleteFormField();
  const reorder = useReorder("form_fields");
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(blank);
  const [errors, setErrors] = useState({});
  const [deleting, setDeleting] = useState(null);

  const fields = pipeline ? byOrder(pipeline.form_fields) : [];
  const openSheet = (field) => {
    setEditing(field);
    setDraft(field.id ? { label: field.label, type: field.type, options: field.options ?? [], required: field.required } : blank);
    setErrors({});
  };
  const set = (name, value) => {
    setDraft((d) => ({ ...d, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };

  function submit() {
    const found = {};
    if (!draft.label.trim()) found.label = t("form.labelRequired");
    if (draft.type === "select" && draft.options.length === 0) found.options = t("form.optionsRequired");
    setErrors(found);
    if (Object.keys(found).length) return;
    const body = {
      label: draft.label.trim(),
      type: draft.type,
      required: draft.required,
      ...(draft.type === "select" ? { options: draft.options } : {}),
      ...(editing.id ? {} : { pipeline: pipeline.id, order: nextOrder(fields) }),
    };
    save.mutate(
      { id: editing.id, body },
      {
        onSuccess: () => {
          toast.success(editing.id ? t("form.saved") : t("form.created"));
          setEditing(null);
        },
        onError: (e) => (Object.keys(e.fieldErrors).length ? setErrors(e.fieldErrors) : toast.error(e.message)),
      },
    );
  }

  function onReorder(orderedIds) {
    const patches = reorderPatches(fields, orderedIds);
    if (!patches.length) return;
    reorder.mutate({ pipelineId: pipeline.id, orderedIds, patches }, { onError: () => toast.error(t("sort.failed")) });
  }

  return (
    <>
      <SectionHeader title={t("form.title")} description={t("form.description")}>
        {query.data?.length > 0 && <PipelinePicker pipelines={query.data} value={pipeline?.id} onChange={setPipeline} />}
        {pipeline && (
          <Button onClick={() => openSheet({})}>
            <Plus />
            {t("form.new")}
          </Button>
        )}
      </SectionHeader>

      {query.isPending ? (
        <ListSkeleton />
      ) : query.isError ? (
        <LoadError onRetry={() => query.refetch()} />
      ) : !pipeline ? (
        <EmptyState icon={ClipboardList} title={t("pipelines.emptyTitle")} text={t("pipelines.emptyText")} />
      ) : fields.length === 0 ? (
        <EmptyState icon={ClipboardList} title={t("form.emptyTitle")} text={t("form.emptyText")} action={<Button onClick={() => openSheet({})}><Plus />{t("form.new")}</Button>} />
      ) : (
        <SortableList
          items={fields}
          label={(f) => f.label}
          onReorder={onReorder}
          renderItem={(f) => (
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="truncate font-medium">{f.label}</span>
                <Badge variant="secondary">{t(`form.types.${f.type}`)}</Badge>
                {f.required && <Badge variant="outline">{t("form.required")}</Badge>}
              </div>
              <p className="truncate text-xs text-muted-foreground">
                <code className="font-mono">{f.key}</code>
                {f.type === "select" && f.options?.length > 0 && <> · {f.options.join(", ")}</>}
              </p>
            </div>
          )}
          renderActions={(f) => (
            <div className="flex items-center">
              <Button variant="ghost" size="icon" className="size-8" onClick={() => openSheet(f)} aria-label={t("form.edit", { name: f.label })}>
                <Pencil />
              </Button>
              <Button variant="ghost" size="icon" className="size-8 text-destructive hover:text-destructive" onClick={() => { remove.reset(); setDeleting(f); }} aria-label={t("form.delete", { name: f.label })}>
                <Trash2 />
              </Button>
            </div>
          )}
        />
      )}

      <EditSheet open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? t("form.editTitle") : t("form.new")} onSubmit={submit} pending={save.isPending}>
        <Field data-invalid={!!errors.label || undefined}>
          <FieldLabel htmlFor="ff-label">{t("form.label")}</FieldLabel>
          <Input id="ff-label" value={draft.label} maxLength={100} autoFocus onChange={(e) => set("label", e.target.value)} aria-invalid={!!errors.label || undefined} aria-describedby={errors.label ? "ff-label-error" : undefined} />
          {errors.label && <FieldError id="ff-label-error">{errors.label}</FieldError>}
        </Field>
        {editing?.id && (
          <Field>
            <FieldLabel htmlFor="ff-key">{t("form.key")}</FieldLabel>
            <Input id="ff-key" value={editing.key} readOnly className="font-mono" />
            <FieldDescription>{t("form.keyHint")}</FieldDescription>
          </Field>
        )}
        <Field data-invalid={!!errors.type || undefined}>
          <FieldLabel htmlFor="ff-type">{t("form.type")}</FieldLabel>
          <Select value={draft.type} onValueChange={(v) => set("type", v)}>
            <SelectTrigger id="ff-type" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {t(`form.types.${type}`)}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          {errors.type && <FieldError>{errors.type}</FieldError>}
        </Field>
        {draft.type === "select" && (
          <Field data-invalid={!!errors.options || undefined}>
            <FieldLabel htmlFor="ff-options">{t("form.options")}</FieldLabel>
            <ChipsEditor id="ff-options" value={draft.options} onChange={(v) => set("options", v)} invalid={!!errors.options} describedBy={errors.options ? "ff-options-error" : undefined} placeholder={t("form.optionsPlaceholder")} />
            {errors.options && <FieldError id="ff-options-error">{errors.options}</FieldError>}
          </Field>
        )}
        <Field orientation="horizontal">
          <Checkbox id="ff-required" checked={draft.required} onCheckedChange={(v) => set("required", v === true)} />
          <FieldLabel htmlFor="ff-required" className="font-normal">{t("form.requiredLabel")}</FieldLabel>
        </Field>
        <FieldDescription>{t("form.pipelineHint", { name: pipeline?.name })}</FieldDescription>
      </EditSheet>

      <ConfirmDelete
        target={deleting}
        title={t("form.deleteTitle", { name: deleting?.label })}
        description={t("form.deleteText")}
        onConfirm={() => remove.mutate(deleting.id, { onSuccess: () => { toast.success(t("form.deleted", { name: deleting.label })); setDeleting(null); } })}
        onClose={() => setDeleting(null)}
        pending={remove.isPending}
        error={remove.error}
      />
    </>
  );
}
