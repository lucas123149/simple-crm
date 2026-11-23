import { useTranslation } from "react-i18next";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

/**
 * Diálogo de confirmação do sistema (carregado só quando alguém pergunta algo, veja confirm-provider).
 * O foco inicial fica em "cancelar" (a opção segura); Esc e clique fora também cancelam.
 */
export default function ConfirmDialog({ options, onResult }) {
  const { t } = useTranslation();
  const { title, description, confirmLabel, cancelLabel, altLabel, tone = "default" } = options;
  return (
    <AlertDialog open onOpenChange={(open) => !open && onResult("cancel")}>
      <AlertDialogContent className="sm:max-w-xl">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2 sm:flex-wrap">
          <AlertDialogCancel onClick={() => onResult("cancel")}>{cancelLabel ?? t("confirm.cancel")}</AlertDialogCancel>
          <Button type="button" variant={tone === "destructive" ? "destructive" : "default"} onClick={() => onResult("confirm")}>
            {confirmLabel ?? t("confirm.confirm")}
          </Button>
          {altLabel && (
            <Button type="button" onClick={() => onResult("alt")}>
              {altLabel}
            </Button>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}