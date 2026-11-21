import { useTranslation } from "react-i18next";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/**
 * Confirmação de exclusão. Se a API recusar (409: em uso), o diálogo continua aberto e mostra
 * o motivo; `error` é o ApiError. `target` = null mantém fechado.
 * @param {{target: object|null, title: string, description: string, onConfirm: () => void, onClose: () => void, pending?: boolean, error?: Error|null}} props
 */
export function ConfirmDelete({ target, title, description, onConfirm, onClose, pending, error }) {
  const { t } = useTranslation("config");
  return (
    <AlertDialog open={!!target} onOpenChange={(open) => !open && !pending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <Alert variant="destructive" role="alert">
            <AlertTitle>{error.status === 409 ? t("delete.inUse") : t("delete.failed")}</AlertTitle>
            <AlertDescription>{error.message}</AlertDescription>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{t("actions.cancel")}</AlertDialogCancel>
          <Button variant="destructive" onClick={onConfirm} disabled={pending}>
            {pending && <Spinner />}
            {t("actions.delete")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
