import { Check, RotateCcw, SearchX, Trophy, XCircle } from "lucide-react";
import { m } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useBlocker, useLocation, useNavigate, useOutletContext, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";
import { useConfirm } from "@/components/confirm-provider.jsx";
import { isRetryable, notify } from "@/lib/notify.js";
import { DealNotes } from "@/components/funil/deal-notes";
import { DealTimeline } from "@/components/funil/deal-timeline";
import { DetailsFields, PipelineFormFields } from "@/components/funil/deal-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { PHONE_EXAMPLE, isValidPhone, normalizePhone } from "@/lib/phone.js";
import { useAuth } from "@/lib/auth.jsx";
import { ownerLocked } from "@/lib/roles.js";
import { draftFromDeal, emptyDraft, isDirty, missingRequired, splitErrors, toPayload } from "@/lib/deal-form.js";
import { formatDateTime } from "@/lib/format.js";
import { useDeal, useDealStatus, useMoveDeal, useSaveDeal, useCampaigns, useSources, useTags, useUsers } from "@/lib/queries.js";

const TABS = ["details", "form", "notes", "timeline"];

/** Brilho discreto ao ganhar (respeita reduced-motion via MotionConfig). */
function WinBurst() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <m.span className="absolute top-8 left-10 size-10 rounded-full bg-success/40" initial={{ scale: 0.2, opacity: 0.9 }} animate={{ scale: 12, opacity: 0 }} transition={{ duration: 1.1, ease: "easeOut" }} />
      <m.span className="absolute top-8 left-10 grid size-10 place-items-center rounded-full bg-success text-success-foreground" initial={{ scale: 0, opacity: 1 }} animate={{ scale: [0, 1.25, 1], opacity: [1, 1, 0] }} transition={{ duration: 1.4, times: [0, 0.3, 1] }}>
        <Trophy className="size-5" />
      </m.span>
    </div>
  );
}

function LosePopover({ open, onConfirm, pending, error, onOpenChange }) {
  const { t } = useTranslation("funil");
  const [reason, setReason] = useState("");
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="text-destructive hover:text-destructive">
          <XCircle data-icon="inline-start" />
          {t("actions.lose")}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm(reason.trim());
          }}
        >
          <label htmlFor="lose-reason" className="text-sm font-medium">
            {t("lose.reason")}
          </label>
          <Textarea id="lose-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("lose.placeholder")} rows={3} autoFocus aria-invalid={!!error || undefined} aria-describedby={error ? "lose-error" : undefined} />
          {error && (
            <p id="lose-error" role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" variant="destructive" size="sm" disabled={pending}>
            {pending && <Spinner data-icon="inline-start" />}
            {t("lose.confirm")}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

export default function DealSheet() {
  const { t } = useTranslation("funil");
  const { pipelineId, dealId } = useParams();
  const { pipeline, canEdit, tagColors } = useOutletContext();
  const navigate = useNavigate();
  const location = useLocation();
  const [search] = useSearchParams();
  const create = dealId === "novo";
  const stages = useMemo(() => [...pipeline.stages].sort((a, b) => a.order - b.order), [pipeline]);

  const dealQuery = useDeal(dealId);
  const deal = dealQuery.data;
  const users = useUsers().data ?? [];
  const { me } = useAuth();
  const ownerLock = ownerLocked(me) ? me : null; // vendedor puro: o negócio é sempre dele (a API recusa outro responsável)
  const tags = useTags().data ?? [];
  const sources = useSources().data ?? [];
  const campaigns = useCampaigns().data ?? [];
  const saveDeal = useSaveDeal();
  const moveDeal = useMoveDeal();
  const win = useDealStatus("win");
  const lose = useDealStatus("lose");
  const reopen = useDealStatus("reopen");

  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState(TABS.includes(search.get("tab")) ? search.get("tab") : "details");
  const [draft, setDraft] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formErrors, setFormErrors] = useState({});
  const [loseError, setLoseError] = useState("");
  const [loseOpen, setLoseOpen] = useState(false);
  const [burst, setBurst] = useState(0);
  const [stageBusy, setStageBusy] = useState(false);

  const original = useMemo(() => {
    if (create) return { ...emptyDraft(Number(search.get("stage")) || stages[0]?.id), owner: ownerLock?.id ?? null };
    return deal ? draftFromDeal(deal) : null;
  }, [create, deal, stages, search, ownerLock?.id]);
  const lastOriginal = useRef(null);
  useEffect(() => {
    if (!original) return;
    // Primeira carga, ou o servidor mudou e não há edição pendente: atualiza o rascunho.
    if (!draft || (lastOriginal.current && !isDirty(draft, lastOriginal.current))) setDraft(original);
    lastOriginal.current = original;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [original]);

  // Chegou do aviso de validação do kanban: marca os obrigatórios vazios e leva o foco ao primeiro.
  const focusKey = search.get("focus");
  const focused = useRef(false);
  useEffect(() => {
    if (!focusKey || focused.current || !draft || create) return;
    focused.current = true;
    const missing = missingRequired(pipeline.form_fields, draft.form_data);
    setFormErrors(Object.fromEntries(missing.map((k) => [k, t("errors.required")])));
    setTab("form");
    setTimeout(() => document.getElementById(`ff-${focusKey}`)?.focus(), 350);
  }, [focusKey, draft, create, pipeline.form_fields, t]);

  // Link com funil errado (ou negócio de outro funil): corrige a rota.
  useEffect(() => {
    if (deal && String(deal.pipeline) !== pipelineId) navigate(`/funil/${deal.pipeline}/negocios/${dealId}`, { replace: true });
  }, [deal, pipelineId, dealId, navigate]);

  const dirty = !!draft && !!lastOriginal.current && isDirty(draft, lastOriginal.current);
  const readOnly = !canEdit;
  const set = (field, value) => {
    setDraft((d) => ({ ...d, [field]: value }));
    setFieldErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));
  };
  const setForm = (key, value) => {
    setDraft((d) => ({ ...d, form_data: { ...d.form_data, [key]: value } }));
    setFormErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
  };

  // Alterações não salvas: diálogo do sistema (X, Esc, clique fora, voltar do navegador e do celular, links internos).
  // O fechamento da aba/recarga só aceita o aviso nativo do navegador (beforeunload), que não dá para personalizar.
  const confirm = useConfirm();
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;
  const allowLeave = useRef(false);
  const asking = useRef(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirtyRef.current && !allowLeave.current && currentLocation.pathname !== nextLocation.pathname);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const askDiscard = () =>
    confirm({
      title: t("deal.unsavedTitle"),
      description: t("deal.unsavedText"),
      cancelLabel: t("deal.keepEditing"),
      confirmLabel: t("deal.discard"),
      altLabel: t("deal.saveAndClose"),
      tone: "destructive",
    });

  useEffect(() => {
    if (blocker.state !== "blocked" || asking.current) return;
    asking.current = true;
    askDiscard()
      .then(async (answer) => {
        if (answer === "alt") {
          try {
            await save();
          } catch {
            return blocker.reset();
          }
        }
        if (answer === "cancel") return blocker.reset();
        allowLeave.current = true;
        blocker.proceed();
      })
      .finally(() => (asking.current = false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocker.state]);

  async function close(force = false) {
    if (!force && dirty) {
      if (asking.current) return;
      asking.current = true;
      const answer = await askDiscard();
      asking.current = false;
      if (answer === "cancel") return;
      if (answer === "alt") {
        try {
          await save();
        } catch {
          return; // erro já mostrado; continua editando
        }
        if (create) return; // criar já fecha sozinho
      }
    }
    allowLeave.current = true;
    setOpen(false);
    // Deixa a animação de saída rodar antes de trocar a rota.
    setTimeout(() => (location.key !== "default" ? navigate(-1) : navigate(`/funil/${pipelineId}`, { replace: true })), 180);
  }

  function showServerErrors(error) {
    const { fields, formData, detail } = splitErrors(error);
    setFieldErrors(fields);
    setFormErrors(formData);
    if (Object.keys(formData).length) setTab("form");
    else if (Object.keys(fields).length) setTab("details");
    notify.error(detail || (Object.keys(fields).length || Object.keys(formData).length ? t("errors.checkFields") : error.message), { retry: isRetryable(error) ? () => save().catch(() => {}) : undefined });
  }

  function validateLocal() {
    const errors = {};
    if (!draft.title.trim()) errors.title = t("errors.titleRequired");
    if (!isValidPhone(normalizePhone(draft.phone))) errors.phone = t("errors.phone", { example: PHONE_EXAMPLE });
    const missing = missingRequired(pipeline.form_fields, draft.form_data);
    const formMissing = Object.fromEntries(missing.map((k) => [k, t("errors.required")]));
    setFieldErrors(errors);
    setFormErrors(formMissing);
    if (missing.length) {
      setTab("form");
      toast.error(t("errors.fillForm"));
    } else if (errors.title || errors.phone) {
      setTab("details");
    }
    return !errors.title && !errors.phone && !missing.length;
  }

  function save() {
    if (!validateLocal()) return Promise.reject(new Error("local"));
    return saveDeal
      .mutateAsync({ id: create ? null : deal.id, body: toPayload(draft, { create }) })
      .then((saved) => {
        if (create) {
          toast.success(t("toasts.created"));
          close(true);
        } else {
          setDraft(draftFromDeal(saved));
          toast.success(t("toasts.saved"));
        }
        return saved;
      })
      .catch((error) => {
        if (error.message !== "local") showServerErrors(error);
        throw error;
      });
  }

  async function changeStage(stageId) {
    if (create) return set("stage", stageId);
    if (stageId === deal.stage) return;
    const previous = draft.stage;
    setStageBusy(true);
    set("stage", stageId);
    try {
      if (dirty) await save(); // o servidor valida o formulário já salvo
      await moveDeal.mutateAsync({ id: deal.id, stage: stageId });
      toast.success(t("toasts.moved", { stage: stages.find((s) => s.id === stageId)?.name }));
    } catch (error) {
      if (error.message !== "local") {
        setDraft((d) => ({ ...d, stage: previous }));
        const missing = missingRequired(pipeline.form_fields, draft.form_data);
        if (error.status === 400 && missing.length) {
          setFormErrors(Object.fromEntries(missing.map((k) => [k, t("errors.required")])));
          setTab("form");
        }
        if (error.message) toast.error(error.message);
      } else {
        setDraft((d) => ({ ...d, stage: previous }));
      }
    } finally {
      setStageBusy(false);
    }
  }

  const act = (mutation, body, onDone) =>
    mutation.mutate(
      { id: deal.id, body },
      { onSuccess: onDone, onError: (error) => (mutation === lose ? setLoseError(error.fieldErrors.reason || error.message) : toast.error(error.message)) },
    );

  const currentStage = deal && stages.find((s) => s.id === deal.stage);
  const status = deal?.status;
  const loading = !create && !deal && dealQuery.isPending;
  const failed = !create && !deal && dealQuery.isError;
  const formFields = pipeline.form_fields ?? [];
  const requiredPending = formFields.some((f) => f.required);

  return (
    <Sheet open={open} onOpenChange={(next) => !next && close()}>
      <SheetContent className="w-full gap-0 p-0 short:overflow-y-auto sm:max-w-2xl" aria-describedby="deal-description">
        <SheetHeader className="relative gap-2 border-b p-4 pr-12 text-left">
          {burst > 0 && <WinBurst key={burst} />}
          {loading ? (
            <>
              <SheetTitle className="sr-only">{t("deal.loading")}</SheetTitle>
              <Skeleton className="h-6 w-2/3" />
            </>
          ) : (
            <SheetTitle className="text-lg leading-snug break-words">{create ? t("deal.newTitle") : deal?.title || t("deal.notFound")}</SheetTitle>
          )}
          <SheetDescription id="deal-description" asChild>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span>{pipeline.name}</span>
              {currentStage && (
                <Badge variant="outline" className="gap-1.5">
                  <span className="size-1.5 rounded-full" style={{ backgroundColor: currentStage.color }} aria-hidden="true" />
                  {currentStage.name}
                </Badge>
              )}
              {status === "open" && <Badge variant="secondary">{t("status.open")}</Badge>}
              {status === "won" && <Badge className="bg-success text-success-foreground">{t("status.won")}</Badge>}
              {status === "lost" && <Badge variant="destructive">{t("status.lost")}</Badge>}
              {deal?.created_at && <span>{t("deal.createdAt", { date: formatDateTime(deal.created_at) })}</span>}
            </div>
          </SheetDescription>
          {status === "lost" && deal.lost_reason && <p className="text-sm text-muted-foreground">{t("deal.lostReason", { reason: deal.lost_reason })}</p>}

          {canEdit && deal && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {status === "open" && currentStage?.allows_won && (
                <Button
                  size="sm"
                  className="bg-success text-success-foreground hover:bg-success/90"
                  disabled={win.isPending || stageBusy}
                  onClick={() =>
                    act(win, undefined, () => {
                      setBurst((n) => n + 1);
                      toast.success(t("toasts.won"));
                    })
                  }
                >
                  {win.isPending ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" />}
                  {t("actions.win")}
                </Button>
              )}
              {status === "open" && currentStage?.allows_lost && (
                <LosePopover
                  open={loseOpen}
                  pending={lose.isPending}
                  error={loseError}
                  onOpenChange={(o) => {
                    setLoseOpen(o);
                    if (!o) setLoseError("");
                  }}
                  onConfirm={(reason) =>
                    act(lose, { reason }, () => {
                      setLoseOpen(false);
                      toast.success(t("toasts.lost"));
                    })
                  }
                />
              )}
              {status && status !== "open" && (
                <Button variant="outline" size="sm" disabled={reopen.isPending} onClick={() => act(reopen, undefined, () => toast.success(t("toasts.reopened")))}>
                  {reopen.isPending ? <Spinner data-icon="inline-start" /> : <RotateCcw data-icon="inline-start" />}
                  {t("actions.reopen")}
                </Button>
              )}
            </div>
          )}
        </SheetHeader>

        {failed && (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            {dealQuery.error.status === 404 ? <SearchX className="size-8 text-muted-foreground" aria-hidden="true" /> : null}
            {dealQuery.error.status === 404 && <p className="font-medium">{t("deal.notFound")}</p>}
            <p className="max-w-xs text-sm text-muted-foreground">{dealQuery.error.status === 404 ? t("deal.notFoundHint") : dealQuery.error.message}</p>
            <Button variant="outline" onClick={() => close(true)}>
              {t("actions.backToBoard")}
            </Button>
          </div>
        )}

        {!failed && (
          <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col gap-0 short:flex-none">
            <TabsList className="mx-4 mt-3 max-w-[calc(100%-2rem)] justify-start self-start overflow-x-auto [&>*]:shrink-0">
              <TabsTrigger value="details">{t("tabs.details")}</TabsTrigger>
              {formFields.length > 0 && (
                <TabsTrigger value="form">
                  {t("tabs.form")}
                  {Object.keys(formErrors).some((k) => formErrors[k]) && <span className="ml-1.5 size-2 rounded-full bg-destructive" aria-label={t("errors.hasErrors")} />}
                </TabsTrigger>
              )}
              {!create && <TabsTrigger value="notes">{t("tabs.notes")}</TabsTrigger>}
              {!create && <TabsTrigger value="timeline">{t("tabs.timeline")}</TabsTrigger>}
            </TabsList>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 short:flex-none short:overflow-visible">
              {loading || !draft ? (
                <div className="flex flex-col gap-4" aria-hidden="true">
                  {[0, 1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-9 w-full" />
                  ))}
                </div>
              ) : (
                <>
                  <TabsContent value="details">
                    <DetailsFields draft={draft} set={set} errors={fieldErrors} readOnly={readOnly} stages={stages} users={users} sources={sources} campaigns={campaigns} ownerLock={ownerLock} tags={tags} tagColors={tagColors} onStageChange={changeStage} stageBusy={stageBusy} />
                  </TabsContent>
                  <TabsContent value="form" className="flex flex-col gap-3">
                    {requiredPending && <p className="text-xs text-muted-foreground">{t("deal.form.hint")}</p>}
                    <PipelineFormFields fields={formFields} data={draft.form_data} set={setForm} errors={formErrors} readOnly={readOnly} />
                  </TabsContent>
                  {!create && (
                    <TabsContent value="notes">
                      <DealNotes dealId={dealId} canEdit={canEdit} />
                    </TabsContent>
                  )}
                  {!create && (
                    <TabsContent value="timeline">
                      <DealTimeline dealId={dealId} />
                    </TabsContent>
                  )}
                </>
              )}
            </div>
          </Tabs>
        )}

        {canEdit && !failed && draft && tab !== "timeline" && (
          <SheetFooter className="flex-row items-center justify-between gap-2 border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] short:sticky short:bottom-0 short:bg-background">
            <span className="text-xs text-muted-foreground" aria-live="polite">
              {dirty ? t("deal.unsaved") : ""}
            </span>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => close()}>
                {t("actions.cancel")}
              </Button>
              <Button onClick={() => save().catch(() => {})} disabled={saveDeal.isPending || (!create && !dirty)}>
                {saveDeal.isPending && <Spinner data-icon="inline-start" />}
                {create ? t("actions.create") : t("actions.save")}
              </Button>
            </div>
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
