import { ChevronsUpDown, UserRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import { useContacts } from "@/lib/queries.js";

/** Contato com busca no servidor (a lista da API é paginada). */
export function ContactPicker({ id, value, name, onChange, disabled, invalid }) {
  const { t } = useTranslation("funil");
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 250);
    return () => clearTimeout(timer);
  }, [text]);
  const { data: contacts = [], isFetching } = useContacts(open ? search : "");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" disabled={disabled} aria-invalid={invalid || undefined} className="w-full justify-between font-normal">
          <span className="flex min-w-0 items-center gap-2">
            <UserRound className="text-muted-foreground" />
            <span className="truncate">{value ? name : <span className="text-muted-foreground">{t("deal.noContact")}</span>}</span>
          </span>
          <ChevronsUpDown className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) p-2" align="start">
        <div className="flex flex-col gap-2">
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("deal.searchContact")} aria-label={t("deal.searchContact")} autoFocus />
          <ul className="flex max-h-56 flex-col gap-0.5 overflow-y-auto" role="listbox" aria-label={t("deal.fields.contact")}>
            {value && (
              <li>
                <button type="button" className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-accent" onClick={() => { onChange(null, ""); setOpen(false); }}>
                  <X className="size-4" />
                  {t("deal.removeContact")}
                </button>
              </li>
            )}
            {contacts.map((c) => (
              <li key={c.id}>
                <button type="button" role="option" aria-selected={c.id === value} className="flex w-full flex-col rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent aria-selected:bg-secondary" onClick={() => { onChange(c.id, c.name); setOpen(false); }}>
                  <span className="truncate font-medium">{c.name}</span>
                  {(c.company || c.phone) && <span className="truncate text-xs text-muted-foreground">{[c.company, c.phone].filter(Boolean).join(" · ")}</span>}
                </button>
              </li>
            ))}
            {isFetching && (
              <li className="flex justify-center p-2">
                <Spinner />
              </li>
            )}
            {!isFetching && contacts.length === 0 && <li className="p-2 text-center text-xs text-muted-foreground">{t("deal.noContactsFound")}</li>}
          </ul>
        </div>
      </PopoverContent>
    </Popover>
  );
}
