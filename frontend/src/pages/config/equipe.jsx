import { Users } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { EmptyState, ListSkeleton, LoadError, SectionHeader } from "@/components/config/states";
import { UserAvatar } from "@/components/user-avatar";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSaveSupervisor } from "@/lib/config-queries.js";
import { useUsers } from "@/lib/queries.js";
import { supervisorCandidates, supervisorId } from "@/lib/team.js";

const NONE = "__none";

/** Cada pessoa com o seu supervisor: o select salva na hora (PATCH só de `supervisor`). */
export default function EquipeSection() {
  const { t } = useTranslation("config");
  const query = useUsers();
  const save = useSaveSupervisor();
  const [errors, setErrors] = useState({}); // por usuário: a API recusa o próprio e ciclos (400)
  const [pendingId, setPendingId] = useState(null);

  function change(user, value) {
    setErrors((e) => ({ ...e, [user.id]: undefined }));
    setPendingId(user.id);
    save.mutate(
      { id: user.id, body: { supervisor: value === NONE ? null : Number(value) } },
      {
        onSuccess: () => toast.success(t("team.saved", { name: user.name || user.username })),
        onError: (e) => {
          const msg = e.fieldErrors?.supervisor;
          if (msg) setErrors((prev) => ({ ...prev, [user.id]: msg }));
          else toast.error(e.message);
        },
        onSettled: () => setPendingId(null),
      },
    );
  }

  const users = query.data ?? [];
  return (
    <>
      <SectionHeader title={t("team.title")} description={t("team.description")} />
      {query.isPending ? (
        <ListSkeleton rows={4} />
      ) : query.isError ? (
        <LoadError onRetry={() => query.refetch()} />
      ) : users.length === 0 ? (
        <EmptyState icon={Users} title={t("team.emptyTitle")} text={t("team.emptyText")} />
      ) : (
        <ul className="grid gap-2">
          {users.map((u) => {
            const error = errors[u.id];
            return (
              <li key={u.id} className="flex flex-col gap-3 rounded-lg border bg-card p-3 sm:flex-row sm:items-start">
                <div className="flex min-w-0 flex-1 items-center gap-3 sm:pt-1">
                  <UserAvatar me={u} className="size-9" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{u.name || u.username}</p>
                    <p className="truncate text-xs text-muted-foreground">@{u.username}</p>
                  </div>
                </div>
                <Field data-invalid={!!error || undefined} className="sm:w-64">
                  <FieldLabel htmlFor={`sup-${u.id}`} className="sr-only">{t("team.supervisorOf", { name: u.name || u.username })}</FieldLabel>
                  <Select value={supervisorId(u) ? String(supervisorId(u)) : NONE} onValueChange={(v) => change(u, v)} disabled={pendingId === u.id}>
                    <SelectTrigger id={`sup-${u.id}`} className="w-full" aria-invalid={!!error || undefined} aria-describedby={error ? `sup-${u.id}-error` : undefined}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value={NONE}>{t("team.none")}</SelectItem>
                        {supervisorCandidates(u, users).map((c) => (
                          <SelectItem key={c.id} value={String(c.id)}>{c.name || c.username}</SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  {error && <FieldError id={`sup-${u.id}-error`}>{error}</FieldError>}
                </Field>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}