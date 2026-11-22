import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { campaignLink, leadSnippet } from "@/lib/campaigns.js";
import { copyText } from "@/lib/clipboard.js";

const KEY = "simple-crm-landing-url";
const stored = () => {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
};

function CopyButton({ text, label, disabled }) {
  const { t } = useTranslation("config");
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled}
      onClick={async () => {
        if (await copyText(text)) {
          setDone(true);
          toast.success(t("campaigns.share.copied"));
          setTimeout(() => setDone(false), 1800);
        } else toast.error(t("campaigns.share.copyFailed"));
      }}
    >
      {done ? <Check /> : <Copy />}
      {label}
    </Button>
  );
}

/** Link rastreável + formulário público de uma campanha. Só aparece com `public_leads_enabled`. */
export function CampaignShare({ campaign, onClose }) {
  const { t } = useTranslation("config");
  const [landing, setLanding] = useState(stored);
  const link = campaign ? campaignLink(landing, campaign.code) : "";
  const snippet = campaign
    ? leadSnippet({
        apiBase: window.location.origin,
        code: campaign.code,
        labels: { name: t("campaigns.snippet.name"), phone: t("campaigns.snippet.phone"), email: t("campaigns.snippet.email"), message: t("campaigns.snippet.message"), send: t("campaigns.snippet.send"), thanks: t("campaigns.snippet.thanks"), error: t("campaigns.snippet.error") },
      })
    : "";
  const invalid = landing.trim() !== "" && !link;
  return (
    <Sheet open={!!campaign} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto p-0 sm:max-w-xl">
        <SheetHeader className="border-b p-4 pr-12 text-left">
          <SheetTitle>{t("campaigns.share.title", { name: campaign?.name })}</SheetTitle>
          <SheetDescription>{t("campaigns.share.description")}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="landing-url">{t("campaigns.share.landing")}</Label>
            <Input
              id="landing-url"
              type="url"
              inputMode="url"
              placeholder="https://"
              value={landing}
              aria-invalid={invalid || undefined}
              aria-describedby="landing-hint"
              onChange={(e) => {
                setLanding(e.target.value);
                try {
                  localStorage.setItem(KEY, e.target.value);
                } catch {
                  /* sem armazenamento: só não lembra da próxima vez */
                }
              }}
            />
            <p id="landing-hint" className={invalid ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
              {invalid ? t("campaigns.share.landingInvalid") : t("campaigns.share.landingHint")}
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="track-link">{t("campaigns.share.link")}</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input id="track-link" readOnly value={link} placeholder={t("campaigns.share.linkPlaceholder")} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
              <CopyButton text={link} label={t("campaigns.share.copyLink")} disabled={!link} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="snippet">{t("campaigns.share.snippet")}</Label>
              <CopyButton text={snippet} label={t("campaigns.share.copySnippet")} />
            </div>
            <textarea id="snippet" readOnly value={snippet} rows={9} spellCheck={false} onFocus={(e) => e.target.select()} className="w-full resize-y rounded-md border bg-muted/40 p-2 font-mono text-xs leading-relaxed coarse:text-base outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            <p className="text-sm text-muted-foreground">{t("campaigns.share.snippetHint", { origin: window.location.origin })}</p>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}