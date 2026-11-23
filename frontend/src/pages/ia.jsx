import { AlertCircle, BookOpen, Check, Copy, ExternalLink, KeyRound, ShieldAlert, Sparkles, Terminal } from "lucide-react";
import i18n from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { copyText } from "@/components/config/secret-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { app } from "@/config/app.js";
import { formatDateTime } from "@/lib/format.js";
import { useApiToken, useCreateToken, useRevokeToken } from "@/lib/token-queries.js";

await i18n.loadNamespaces("ia");

function CopyButton({ text, label, doneLabel, variant = "outline", size = "sm" }) {
  const { t } = useTranslation("ia");
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={async () => {
        const ok = await copyText(text);
        if (!ok) return toast.error(t("copyFailed"));
        setDone(true);
        toast.success(doneLabel);
        setTimeout(() => setDone(false), 2000);
      }}
    >
      {done ? <Check /> : <Copy />}
      {label}
    </Button>
  );
}

function AiCard() {
  const { t } = useTranslation("ia");
  return (
    <section aria-labelledby="ai-title" className="rounded-xl border bg-card p-5">
      <div className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
          <Sparkles className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id="ai-title" className="text-base font-semibold">{t("ai.title")}</h3>
            <Badge variant="secondary">{t("soon")}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{t("ai.description")}</p>
          <p className="mt-2 text-sm text-muted-foreground">{t("ai.note")}</p>
        </div>
      </div>
    </section>
  );
}

function TokenCard() {
  const { t } = useTranslation("ia");
  const query = useApiToken();
  const create = useCreateToken();
  const revoke = useRevokeToken();
  const [fresh, setFresh] = useState(null); // chave recém-gerada: só vive neste estado
  const [confirm, setConfirm] = useState(null); // "create" | "revoke"
  const token = query.data;

  function onCreate() {
    create.mutate(undefined, {
      onSuccess: (d) => {
        setFresh(d.key);
        setConfirm(null);
        toast.success(t("token.created"));
      },
      onError: (e) => {
        setConfirm(null);
        toast.error(e.message);
      },
    });
  }
  function onRevoke() {
    revoke.mutate(undefined, {
      onSuccess: () => {
        setFresh(null);
        setConfirm(null);
        toast.success(t("token.revoked"));
      },
      onError: (e) => {
        setConfirm(null);
        toast.error(e.message);
      },
    });
  }

  const origin = typeof window === "undefined" ? "https://seu-crm" : window.location.origin;
  const curl = `curl -H "Authorization: Token ${t("token.placeholder")}" \\\n  ${origin}/api/v1/deals/`;
  const busy = create.isPending || revoke.isPending;

  return (
    <section aria-labelledby="token-title" className="rounded-xl border bg-card p-5">
      <div className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
          <KeyRound className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h3 id="token-title" className="text-base font-semibold">{t("token.title")}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{t("token.description")}</p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-4">
        {query.isPending ? (
          <Skeleton className="h-10 w-full" role="status" aria-label={t("token.loading")} />
        ) : query.isError ? (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertTitle>{t("token.errorTitle")}</AlertTitle>
            <AlertDescription>
              {t("token.errorText")}{" "}
              <Button variant="link" className="h-auto p-0 text-destructive underline" onClick={() => query.refetch()}>{t("token.retry")}</Button>
            </AlertDescription>
          </Alert>
        ) : (
          <>
            {fresh && (
              <Alert role="status" className="border-amber-600/40 bg-amber-500/10">
                <ShieldAlert />
                <AlertTitle>{t("token.freshTitle")}</AlertTitle>
                <AlertDescription className="gap-2">
                  <p>{t("token.freshWarning")}</p>
                  <code data-testid="fresh-token" className="mt-1 block break-all rounded-md border bg-background px-3 py-2 font-mono text-xs text-foreground">{fresh}</code>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <CopyButton text={fresh} label={t("token.copy")} doneLabel={t("token.copied")} />
                    <Button type="button" size="sm" variant="ghost" onClick={() => setFresh(null)}>{t("token.hide")}</Button>
                  </div>
                </AlertDescription>
              </Alert>
            )}

            <div className="flex flex-wrap items-center gap-3">
              {token.active ? (
                <>
                  <Badge variant="secondary">{t("token.active")}</Badge>
                  <span className="font-mono text-sm text-muted-foreground" aria-label={t("token.endsWith", { last4: token.last4 })}>{"•".repeat(12)}{token.last4}</span>
                  {token.created && <span className="text-sm text-muted-foreground">{t("token.createdAt", { date: formatDateTime(token.created) })}</span>}
                </>
              ) : (
                <Badge variant="outline">{t("token.none")}</Badge>
              )}
              <div className="ml-auto flex flex-wrap gap-2">
                {token.active ? (
                  <>
                    <Button variant="outline" disabled={busy} onClick={() => setConfirm("create")}>{t("token.regenerate")}</Button>
                    <Button variant="outline" className="text-destructive hover:text-destructive" disabled={busy} onClick={() => setConfirm("revoke")}>{t("token.revoke")}</Button>
                  </>
                ) : (
                  <Button disabled={busy} onClick={onCreate}>
                    {create.isPending && <Spinner />}
                    {t("token.generate")}
                  </Button>
                )}
              </div>
            </div>
            {!token.active && <p className="text-sm text-muted-foreground">{t("token.noneHint")}</p>}
          </>
        )}

        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-2 text-sm font-medium">
              <Terminal className="size-4" aria-hidden="true" />
              {t("example.title")}
            </h4>
            <CopyButton text={curl} label={t("example.copy")} doneLabel={t("example.copied")} variant="ghost" />
          </div>
          <pre tabIndex={0} aria-label={t("example.title")} className="overflow-x-auto rounded-lg border bg-muted/50 p-3 font-mono text-xs leading-relaxed"><code>{curl}</code></pre>
          <p className="mt-1.5 text-xs text-muted-foreground">{t("example.hint")}</p>
        </div>
      </div>

      <AlertDialog open={!!confirm} onOpenChange={(open) => !open && !busy && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === "revoke" ? t("confirm.revokeTitle") : t("confirm.regenerateTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{confirm === "revoke" ? t("confirm.revokeText") : t("confirm.regenerateText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t("confirm.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              className={confirm === "revoke" ? "bg-destructive text-white hover:bg-destructive/90" : undefined}
              onClick={(e) => {
                e.preventDefault(); // fecha só quando a API responder
                confirm === "revoke" ? onRevoke() : onCreate();
              }}
            >
              {busy && <Spinner />}
              {confirm === "revoke" ? t("token.revoke") : t("token.regenerate")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function DocsCard() {
  const { t } = useTranslation("ia");
  if (!app.apiDocsUrl) return null; // o servidor não informou a documentação: sem botão
  return (
    <section aria-labelledby="docs-title" className="rounded-xl border bg-card p-5">
      <div className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
          <BookOpen className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h3 id="docs-title" className="text-base font-semibold">{t("docs.title")}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{t("docs.description")}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-1.5">
        <Button asChild variant="outline" className="w-full sm:w-fit coarse:min-h-11">
          <a href={app.apiDocsUrl} target="_blank" rel="noopener noreferrer">
            <BookOpen />
            {t("docs.open")}
            <ExternalLink className="opacity-60" aria-hidden="true" />
            <span className="sr-only">{t("docs.newTab")}</span>
          </a>
        </Button>
        <p className="text-xs text-muted-foreground">{t("docs.hint")}</p>
      </div>
    </section>
  );
}

export default function IaPage() {
  const { t } = useTranslation("ia");
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">{t("title")}</h2>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </div>
      <AiCard />
      <TokenCard />
      <DocsCard />
    </div>
  );
}
