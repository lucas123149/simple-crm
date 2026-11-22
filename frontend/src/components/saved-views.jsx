import { Bookmark, BookmarkPlus, Check, ChevronDown, ChevronUp, Pencil, Settings2, Trash2, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { MAX_NAME, activeView, canSaveView, cleanName, moveId, positionPatches } from "@/lib/saved-views.js";
import { useCreateView, useDeleteView, useRenameView, useReorderViews, useSavedViews } from "@/lib/saved-views-queries.js";

function SaveButton({ scope, query, views }) {
  const { t } = useTranslation();
  const create = useCreateView(scope);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  function submit(event) {
    event.preventDefault();
    const clean = cleanName(name);
    if (!clean) return setError(t("views.nameRequired"));
    create.mutate(
      { name: clean, query, position: views.length },
      {
        onSuccess: () => {
          toast.success(t("views.saved", { name: clean }));
          setOpen(false);
          setName("");
        },
        onError: (e) => setError(e.fieldErrors.name || e.fieldErrors.query || e.message),
      },
    );
  }
  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (next) { setName(""); setError(""); } }}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <BookmarkPlus />
          {t("views.save")}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        <form onSubmit={submit} className="flex flex-col gap-2" noValidate>
          <label htmlFor={`view-name-${scope}`} className="text-sm font-medium">{t("views.nameLabel")}</label>
          <Input id={`view-name-${scope}`} value={name} maxLength={MAX_NAME} autoFocus placeholder={t("views.namePlaceholder")} aria-invalid={!!error || undefined} aria-describedby={error ? `view-error-${scope}` : undefined} onChange={(e) => { setName(e.target.value); setError(""); }} />
          {error && <p id={`view-error-${scope}`} role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" size="sm" disabled={create.isPending}>{t("views.saveAction")}</Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

function ManageSheet({ scope, views, open, onClose }) {
  const { t } = useTranslation();
  const rename = useRenameView(scope);
  const remove = useDeleteView(scope);
  const reorder = useReorderViews(scope);
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState("");
  const [deleting, setDeleting] = useState(null);

  const move = (id, delta) => {
    const orderedIds = moveId(views, id, delta);
    const patches = positionPatches(views, orderedIds);
    if (patches.length) reorder.mutate({ orderedIds, patches }, { onError: () => toast.error(t("views.reorderFailed")) });
  };
  function commitRename(view) {
    const clean = cleanName(draft);
    if (!clean || clean === view.name) return setEditing(null);
    rename.mutate({ id: view.id, name: clean }, { onSuccess: () => { toast.success(t("views.renamed")); setEditing(null); }, onError: (e) => toast.error(e.fieldErrors.name || e.message) });
  }

  return (
    <>
      <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
        <SheetContent className="w-full gap-0 p-0 sm:max-w-sm">
          <SheetHeader className="border-b p-4 pr-12 text-left">
            <SheetTitle>{t("views.manageTitle")}</SheetTitle>
            <SheetDescription>{t("views.manageDescription")}</SheetDescription>
          </SheetHeader>
          <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-4">
            {views.length === 0 && <li className="text-sm text-muted-foreground">{t("views.none")}</li>}
            {views.map((view, index) => (
              <li key={view.id} className="flex items-center gap-1 rounded-lg border bg-card p-2">
                {editing === view.id ? (
                  <form className="flex min-w-0 flex-1 items-center gap-1" onSubmit={(e) => { e.preventDefault(); commitRename(view); }}>
                    <Input value={draft} maxLength={MAX_NAME} autoFocus aria-label={t("views.renameField")} className="h-8 min-w-0 flex-1" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setEditing(null))} />
                    <Button type="submit" variant="ghost" size="icon" className="size-8" aria-label={t("views.renameConfirm")}><Check /></Button>
                    <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={t("views.renameCancel")} onClick={() => setEditing(null)}><X /></Button>
                  </form>
                ) : (
                  <>
                    <span className="min-w-0 flex-1 truncate px-1 text-sm font-medium" title={view.name}>{view.name}</span>
                    <Button type="button" variant="ghost" size="icon" className="size-8" disabled={index === 0} aria-label={t("views.moveUp", { name: view.name })} onClick={() => move(view.id, -1)}><ChevronUp /></Button>
                    <Button type="button" variant="ghost" size="icon" className="size-8" disabled={index === views.length - 1} aria-label={t("views.moveDown", { name: view.name })} onClick={() => move(view.id, 1)}><ChevronDown /></Button>
                    <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={t("views.rename", { name: view.name })} onClick={() => { setEditing(view.id); setDraft(view.name); }}><Pencil /></Button>
                    <Button type="button" variant="ghost" size="icon" className="size-8 text-destructive hover:text-destructive" aria-label={t("views.delete", { name: view.name })} onClick={() => setDeleting(view)}><Trash2 /></Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </SheetContent>
      </Sheet>
      <AlertDialog open={!!deleting} onOpenChange={(next) => !next && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("views.deleteTitle", { name: deleting?.name })}</AlertDialogTitle>
            <AlertDialogDescription>{t("views.deleteText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={() => { const view = deleting; setDeleting(null); remove.mutate(view.id, { onSuccess: () => toast.success(t("views.deleted", { name: view.name })), onError: (e) => toast.error(e.message) }); }}>
              {t("views.confirmDelete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

const NONE = "__none";

/**
 * Filtros salvos de uma tela. `query` é a querystring dos filtros de agora; `onApply(query)` aplica uma vista
 * e `onClear()` limpa. Desktop: chips; celular: um select (cabe em 360 px).
 */
export function SavedViews({ scope, query, hasFilters, onApply, onClear }) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const { data: views = [], isPending, isError } = useSavedViews(scope);
  const [managing, setManaging] = useState(false);
  const active = activeView(views, query);
  if (isError) return null; // recurso opcional: sem ele a tela segue funcionando

  const showSave = canSaveView({ hasFilters, query, views });
  return (
    <div role="group" aria-label={t("views.label")} className="flex min-w-0 flex-wrap items-center gap-2" data-tour="saved-views">
      <Bookmark className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      {isMobile ? (
        views.length > 0 && (
          <Select value={active ? String(active.id) : NONE} onValueChange={(v) => { if (v === NONE) return onClear(); const view = views.find((x) => String(x.id) === v); if (view) onApply(view.query); }}>
            <SelectTrigger size="sm" className="min-w-0 flex-1" aria-label={t("views.label")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>{active ? t("views.clear") : t("views.pick")}</SelectItem>
              {views.map((v) => (
                <SelectItem key={v.id} value={String(v.id)}>{v.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )
      ) : (
        views.map((view) => (
          <Button key={view.id} type="button" size="sm" variant={active?.id === view.id ? "secondary" : "outline"} aria-pressed={active?.id === view.id} className="max-w-48" title={view.name} onClick={() => (active?.id === view.id ? onClear() : onApply(view.query))}>
            <span className="truncate">{view.name}</span>
          </Button>
        ))
      )}
      {isPending && <span className="text-xs text-muted-foreground" role="status">{t("loading")}</span>}
      {!isPending && views.length === 0 && !showSave && <span className="text-xs text-muted-foreground">{t("views.empty")}</span>}
      {showSave && <SaveButton scope={scope} query={query} views={views} />}
      {views.length > 0 && (
        <Button type="button" variant="ghost" size="sm" className="coarse:min-w-11" onClick={() => setManaging(true)} aria-label={t("views.manage")}>
          <Settings2 />
          <span className="hidden sm:inline">{t("views.manage")}</span>
        </Button>
      )}
      <ManageSheet scope={scope} views={views} open={managing} onClose={() => setManaging(false)} />
    </div>
  );
}