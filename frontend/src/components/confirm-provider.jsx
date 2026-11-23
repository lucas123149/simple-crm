import { Suspense, createContext, lazy, useCallback, useContext, useEffect, useRef, useState } from "react";

const ConfirmDialog = lazy(() => import("@/components/confirm-dialog.jsx"));
const ConfirmContext = createContext(null);

/**
 * `const confirm = useConfirm(); const answer = await confirm({ title, description, confirmLabel, cancelLabel, altLabel, tone })`
 * Devolve "confirm" | "alt" | "cancel". `tone: "destructive"` pinta a confirmação de vermelho.
 * Uma pergunta por vez: se já há uma aberta, a nova espera a anterior.
 */
export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null);
  const queue = useRef(Promise.resolve());
  const current = useRef(null);

  const confirm = useCallback((options) => {
    const run = () =>
      new Promise((resolve) => {
        current.current = resolve;
        setRequest(options);
      });
    const next = queue.current.then(run);
    queue.current = next.catch(() => {});
    return next;
  }, []);

  const settle = useCallback((result) => {
    current.current?.(result);
    current.current = null;
    setRequest(null);
  }, []);

  useEffect(() => () => current.current?.("cancel"), []);

  return (
    <ConfirmContext value={confirm}>
      {children}
      {request && (
        <Suspense fallback={null}>
          <ConfirmDialog options={request} onResult={settle} />
        </Suspense>
      )}
    </ConfirmContext>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm precisa estar dentro de <ConfirmProvider>.");
  return ctx;
}