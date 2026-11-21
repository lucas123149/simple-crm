import { Pencil, Plus, Trash2, Workflow } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/config/confirm-delete";
import { EditSheet } from "@/components/config/edit-sheet";
import { EmptyState, ListSkeleton, LoadError, SectionHeader } from "@/components/config/states";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useDeletePipeline, useSavePipeline } from "@/lib/config-queries.js";
import { formatDateTime } from "@/lib/format.js";
import { usePipelines } from "@/lib/queries.js";

export default function FunisSection() {
  const { t } = useTranslation("config");
  const query = usePipelines();
  const save = useSavePipeline();
  const remove = useDeletePipeline();
  const [editing, setEditing] = useState(null); // null fechado | {} novo | funil
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(null);

  const openSheet = (pipeline) => {
    setEditing(pipeline);
    setName(pipeline.name ?? "");
    setError("");
  };

  function submit() {
    if (!name.trim()) return setError(t("pipelines.nameRequired"));
    save.mutate(
      { id: editing.id, body: { name: name.trim() } },
      {
        onSuccess: () => {
          toast.success(editing.id ? t("pipelines.saved") : t("pipelines.created"));
          setEditing(null);
        },
        onError: (e) => (e.fieldErrors.name ? setError(e.fieldErrors.name) : toast.error(e.message)),
      },
    );
  }

  function confirmDelete() {
    remove.mutate(deleting.id, {
      onSuccess: () => {
        toast.success(t("pipelines.deleted", { name: deleting.name }));
        setDeleting(null);
      },
    });
  }

  const pipelines = query.data ?? [];
  return (
    <>
      <SectionHeader title={t("pipelines.title")} description={t("pipelines.description")}>
        <Button onClick={() => openSheet({})}>
          <Plus />
          {t("pipelines.new")}
        </Button>
      </SectionHeader>

      {query.isPending ? (
        <ListSkeleton rows={3} />
      ) : query.isError ? (
        <LoadError onRetry={() => query.refetch()} />
      ) : pipelines.length === 0 ? (
        <EmptyState icon={Workflow} title={t("pipelines.emptyTitle")} text={t("pipelines.emptyText")} action={<Button onClick={() => openSheet({})}><Plus />{t("pipelines.new")}</Button>} />
      ) : (
        <ul className="flex flex-col gap-2">
          {pipelines.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{p.name}</p>
                <p className="text-sm text-muted-foreground">
                  {t("pipelines.counts", { stages: p.stages.length, fields: p.form_fields.length })} · {t("pipelines.createdAt", { date: formatDateTime(p.created_at) })}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button asChild variant="outline" size="sm">
                  <Link to={`/configuracoes/etapas?funil=${p.id}`}>{t("pipelines.configure")}</Link>
                </Button>
                <Button variant="ghost" size="icon" onClick={() => openSheet(p)} aria-label={t("pipelines.rename", { name: p.name })}>
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => { remove.reset(); setDeleting(p); }} aria-label={t("pipelines.delete", { name: p.name })}>
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <EditSheet
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? t("pipelines.editTitle") : t("pipelines.new")}
        onSubmit={submit}
        pending={save.isPending}
      >
        <Field data-invalid={!!error || undefined}>
          <FieldLabel htmlFor="pipeline-name">{t("fields.name")}</FieldLabel>
          <Input id="pipeline-name" value={name} maxLength={100} autoFocus onChange={(e) => { setName(e.target.value); setError(""); }} aria-invalid={!!error || undefined} aria-describedby={error ? "pipeline-name-error" : undefined} />
          {error && <FieldError id="pipeline-name-error">{error}</FieldError>}
        </Field>
      </EditSheet>

      <ConfirmDelete
        target={deleting}
        title={t("pipelines.deleteTitle", { name: deleting?.name })}
        description={t("pipelines.deleteText")}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
        pending={remove.isPending}
        error={remove.error}
      />
    </>
  );
}
