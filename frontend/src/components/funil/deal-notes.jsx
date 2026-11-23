import { StickyNote, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { isRetryable, notify } from "@/lib/notify.js";
import { UserAvatar } from "@/components/user-avatar";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth.jsx";
import { formatDateTime, formatRelative } from "@/lib/format.js";
import { NOTE_MAX, canDeleteNote, noteText, sortNotes } from "@/lib/notes.js";
import { useAddNote, useDeleteNote, useNotes } from "@/lib/queries.js";
import { cn } from "@/lib/utils";

/** Anotações do negócio: escrever (Ctrl+Enter salva), listar e apagar (autor ou supervisor). */
export function DealNotes({ dealId, canEdit }) {
  const { t } = useTranslation("funil");
  const { me } = useAuth();
  const { data, isPending, isError, error, refetch } = useNotes(dealId);
  const add = useAddNote(dealId, me);
  const remove = useDeleteNote(dealId);
  const [text, setText] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [deleting, setDeleting] = useState(null);
  const notes = data ? sortNotes(data) : [];

  function submit() {
    const value = noteText(text);
    if (!value) return;
    setFieldError("");
    setText(""); // otimista: a nota já aparece na lista; se a API recusar, o texto volta
    add.mutate(value, {
      onSuccess: () => toast.success(t("toasts.noteAdded")),
      onError: (e) => {
        setText(value);
        setFieldError(e.fieldErrors.text || e.message);
      },
    });
  }

  return (
    <div className="flex flex-col gap-5">
      {canEdit && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label htmlFor="note-text" className="text-sm font-medium">
            {t("notes.add")}
          </label>
          <Textarea
            id="note-text"
            value={text}
            maxLength={NOTE_MAX}
            rows={3}
            placeholder={t("notes.placeholder")}
            aria-invalid={!!fieldError || undefined}
            aria-describedby={fieldError ? "note-error" : "note-hint"}
            onChange={(e) => {
              setText(e.target.value);
              setFieldError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                submit();
              }
            }}
          />
          {fieldError ? (
            <p id="note-error" role="alert" className="text-sm text-destructive">{fieldError}</p>
          ) : (
            <p id="note-hint" className="text-xs text-muted-foreground coarse:hidden">{t("notes.hint")}</p>
          )}
          <Button type="submit" size="sm" className="self-end" disabled={!noteText(text)}>
            {t("notes.save")}
          </Button>
        </form>
      )}

      {isPending && (
        <div className="flex flex-col gap-3" role="status" aria-label={t("notes.loading")}>
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      )}
      {isError && (
        <p className="text-sm text-destructive">
          {error.message}{" "}
          <button type="button" className="underline" onClick={() => refetch()}>
            {t("board.retry")}
          </button>
        </p>
      )}
      {data && notes.length === 0 && (
        <Empty className="p-4">
          <EmptyHeader>
            <EmptyMedia variant="icon"><StickyNote /></EmptyMedia>
            <EmptyTitle>{t("notes.empty.title")}</EmptyTitle>
            <EmptyDescription>{t("notes.empty.description")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {notes.length > 0 && (
        <ul className="flex flex-col gap-3" aria-label={t("notes.list")}>
          {notes.map((note) => (
            <li key={note.id} className={cn("flex gap-3 rounded-lg border bg-card p-3 transition-opacity", note.pending && "opacity-60")} aria-busy={note.pending || undefined}>
              <UserAvatar me={{ avatar: note.author?.avatar, name: note.author?.name || "?" }} className="size-8 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{note.author?.name || t("notes.unknownAuthor")}</span>
                  <time dateTime={note.created_at} title={formatDateTime(note.created_at)}>{formatRelative(note.created_at)}</time>
                </p>
                <p className="mt-1 text-sm break-words whitespace-pre-wrap">{note.text}</p>
              </div>
              {canDeleteNote(note, me) && !note.pending && (
                <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 text-muted-foreground hover:text-destructive" aria-label={t("notes.delete")} onClick={() => setDeleting(note)}>
                  <Trash2 />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("notes.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription className="line-clamp-4 break-words">{deleting?.text}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("actions.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => {
                const id = deleting.id;
                setDeleting(null);
                remove.mutate(id, { onError: (e) => notify.error(e.message, { retry: isRetryable(e) ? () => remove.mutate(id) : undefined }) });
              }}
            >
              {t("notes.confirmDelete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}