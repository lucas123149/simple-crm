import { ListChecks, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ColorPicker } from "@/components/config/color-picker";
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
import { useDeleteStage, useReorder, useSaveStage } from "@/lib/config-queries.js";
import { DEFAULT_COLOR, byOrder, nextOrder, reorderPatches } from "@/lib/config.js";
import { usePipelines } from "@/lib/queries.js";

const blank = { name: "", color: DEFAULT_COLOR, allows_won: false, allows_lost: true };

export default function EtapasSection() {
  const { t } = useTranslation("config");
  const query = usePipelines();
  const { pipeline, setPipeline } = usePickedPipeline(query.data);
  const save = useSaveStage();
  const remove = useDeleteStage();
  const reorder = useReorder("stages");
  const [editing, setEditing] = useState(null); // null | {} novo | etapa
  const [draft, setDraft] = useState(blank);
  const [errors, setErrors] = useState({});
  const [deleting, setDeleting] = useState(null);

  const stages = pipeline ? byOrder(pipeline.stages) : [];
  const openSheet = (stage) => {
    setEditing(stage);
    setDraft(stage.id ? { name: stage.name, color: stage.color, allows_won: stage.allows_won, allows_lost: stage.allows_lost } : blank);
    setErrors({});
  };
  const set = (field, value) => {
    setDraft((d) => ({ ...d, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  function submit() {
    if (!draft.name.trim()) return setErrors({ name: t("stages.nameRequired") });
    const body = { ...draft, name: draft.name.trim(), ...(editing.id ? {} : { pipeline: pipeline.id, order: nextOrder(stages) }) };
    save.mutate(
      { id: editing.id, body },
      {
        onSuccess: () => {
          toast.success(editing.id ? t("stages.saved") : t("stages.created"));
          setEditing(null);
        },
        onError: (e) => (Object.keys(e.fieldErrors).length ? setErrors(e.fieldErrors) : toast.error(e.message)),
      },
    );
  }

  function onReorder(orderedIds) {
    const patches = reorderPatches(stages, orderedIds);
    if (!patches.length) return;
    reorder.mutate({ pipelineId: pipeline.id, orderedIds, patches }, { onError: () => toast.error(t("sort.failed")) });
  }

  return (
    <>
      <SectionHeader title={t("stages.title")} description={t("stages.description")}>
        {query.data?.length > 0 && <PipelinePicker pipelines={query.data} value={pipeline?.id} onChange={setPipeline} />}
        {pipeline && (
          <Button onClick={() => openSheet({})}>
            <Plus />
            {t("stages.new")}
          </Button>
        )}
      </SectionHeader>

      {query.isPending ? (
        <ListSkeleton />
      ) : query.isError ? (
        <LoadError onRetry={() => query.refetch()} />
      ) : !pipeline ? (
        <EmptyState icon={ListChecks} title={t("pipelines.emptyTitle")} text={t("pipelines.emptyText")} />
      ) : stages.length === 0 ? (
        <EmptyState icon={ListChecks} title={t("stages.emptyTitle")} text={t("stages.emptyText")} action={<Button onClick={() => openSheet({})}><Plus />{t("stages.new")}</Button>} />
      ) : (
        <SortableList
          items={stages}
          label={(s) => s.name}
          onReorder={onReorder}
          renderItem={(s) => (
            <div className="flex min-w-0 items-center gap-3">
              <span className="size-3.5 shrink-0 rounded-full border" style={{ backgroundColor: s.color }} aria-hidden="true" />
              <span className="truncate font-medium">{s.name}</span>
              <span className="hidden gap-1 sm:flex">
                {s.allows_won && <Badge variant="outline" className="border-success/50 text-success">{t("stages.won")}</Badge>}
                {s.allows_lost && <Badge variant="outline" className="border-destructive/40 text-destructive">{t("stages.lost")}</Badge>}
              </span>
            </div>
          )}
          renderActions={(s) => (
            <div className="flex items-center">
              <Button variant="ghost" size="icon" className="size-8" onClick={() => openSheet(s)} aria-label={t("stages.edit", { name: s.name })}>
                <Pencil />
              </Button>
              <Button variant="ghost" size="icon" className="size-8 text-destructive hover:text-destructive" onClick={() => { remove.reset(); setDeleting(s); }} aria-label={t("stages.delete", { name: s.name })}>
                <Trash2 />
              </Button>
            </div>
          )}
        />
      )}

      <EditSheet open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? t("stages.editTitle") : t("stages.new")} description={t("stages.sheetHint")} onSubmit={submit} pending={save.isPending}>
        <Field data-invalid={!!errors.name || undefined}>
          <FieldLabel htmlFor="stage-name">{t("fields.name")}</FieldLabel>
          <Input id="stage-name" value={draft.name} maxLength={100} autoFocus onChange={(e) => set("name", e.target.value)} aria-invalid={!!errors.name || undefined} aria-describedby={errors.name ? "stage-name-error" : undefined} />
          {errors.name && <FieldError id="stage-name-error">{errors.name}</FieldError>}
        </Field>
        <Field data-invalid={!!errors.color || undefined}>
          <FieldLabel htmlFor="stage-color">{t("fields.color")}</FieldLabel>
          <ColorPicker id="stage-color" value={draft.color} onChange={(v) => set("color", v)} label={t("fields.color")} />
          {errors.color && <FieldError>{errors.color}</FieldError>}
        </Field>
        <Field orientation="horizontal">
          <Checkbox id="stage-won" checked={draft.allows_won} onCheckedChange={(v) => set("allows_won", v === true)} />
          <FieldLabel htmlFor="stage-won" className="font-normal">{t("stages.allowsWon")}</FieldLabel>
        </Field>
        <Field orientation="horizontal">
          <Checkbox id="stage-lost" checked={draft.allows_lost} onCheckedChange={(v) => set("allows_lost", v === true)} />
          <FieldLabel htmlFor="stage-lost" className="font-normal">{t("stages.allowsLost")}</FieldLabel>
        </Field>
        <FieldDescription>{t("stages.sheetHint")}</FieldDescription>
      </EditSheet>

      <ConfirmDelete
        target={deleting}
        title={t("stages.deleteTitle", { name: deleting?.name })}
        description={t("stages.deleteText")}
        onConfirm={() => remove.mutate(deleting.id, { onSuccess: () => { toast.success(t("stages.deleted", { name: deleting.name })); setDeleting(null); } })}
        onClose={() => setDeleting(null)}
        pending={remove.isPending}
        error={remove.error}
      />
    </>
  );
}
