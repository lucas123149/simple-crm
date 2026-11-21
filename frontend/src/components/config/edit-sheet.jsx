import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";

/** Painel lateral de criar/editar: título, formulário e rodapé Cancelar/Salvar. */
export function EditSheet({ open, onClose, title, description, onSubmit, pending, submitLabel, children }) {
  const { t } = useTranslation("config");
  return (
    <Sheet open={open} onOpenChange={(next) => !next && !pending && onClose()}>
      <SheetContent className="w-full gap-0 p-0 sm:max-w-md">
        <form
          noValidate
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <SheetHeader className="border-b p-4 pr-12 text-left">
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription className={description ? undefined : "sr-only"}>{description || title}</SheetDescription>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">{children}</div>
          <SheetFooter className="flex-row justify-end gap-2 border-t p-4">
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              {t("actions.cancel")}
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Spinner />}
              {submitLabel ?? t("actions.save")}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
