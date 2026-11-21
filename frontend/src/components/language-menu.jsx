import { Globe } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LANGUAGES, setLanguage } from "@/i18n/index.js";

/** Itens de escolha de idioma (reutilizados no menu do usuário e no login). */
export function LanguageRadioItems() {
  const { i18n } = useTranslation();
  return (
    <DropdownMenuRadioGroup value={i18n.resolvedLanguage} onValueChange={setLanguage}>
      {LANGUAGES.map((lang) => (
        <DropdownMenuRadioItem key={lang.code} value={lang.code} lang={lang.code}>
          {lang.label}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}

/** Botão de idioma para telas sem menu de usuário (login). */
export function LanguageButton({ className }) {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className={className} aria-label={t("user.language")}>
          <Globe />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <LanguageRadioItems />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
