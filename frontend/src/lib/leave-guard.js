import { useEffect, useRef } from "react";

/** Quantas entradas do histórico o popstate andou (o react-router grava `idx` em history.state). */
export const historyDelta = (previousIdx, state) => (Number.isInteger(state?.idx) && Number.isInteger(previousIdx) ? state.idx - previousIdx : -1);

// Guarda ativa (só uma tela por vez pede confirmação) e o ouvinte global.
let active = null;
let installed = false;

/**
 * Instala UMA vez, antes de o roteador montar: o popstate dispara os ouvintes na ordem de registro,
 * então só um ouvinte registrado antes do react-router consegue segurar o evento (com stopImmediatePropagation).
 */
export function installLeaveGuard(target = window) {
  if (installed) return;
  installed = true;
  let idx = target.history.state?.idx;
  let restoring = false;
  let releasing = false;
  target.addEventListener("popstate", (event) => {
    const guard = active;
    if (restoring) {
      restoring = false;
      event.stopImmediatePropagation();
      return;
    }
    if (releasing || !guard?.shouldBlock()) {
      releasing = false;
      idx = target.history.state?.idx;
      return;
    }
    event.stopImmediatePropagation();
    const delta = historyDelta(idx, target.history.state);
    restoring = true;
    target.history.go(-delta); // volta para onde estava; o react-router nem chega a ver o movimento
    guard.ask().then((leave) => {
      if (!leave) return;
      releasing = true;
      target.history.go(delta);
    });
  });
  // Navegação normal (Link, navigate) mantém o índice atual para calcular o delta certo.
  for (const method of ["pushState", "replaceState"]) {
    const original = target.history[method].bind(target.history);
    target.history[method] = (...args) => {
      const result = original(...args);
      idx = target.history.state?.idx;
      return result;
    };
  }
}

/**
 * Pede confirmação antes de o botão voltar/avançar do navegador (e o gesto de voltar do celular) sair da tela.
 * Não usa useBlocker porque ele exige o roteador de dados, que acrescenta ~18 KB ao bundle inicial.
 * `ask()` resolve true para deixar o movimento acontecer.
 * @param {{ shouldBlock: () => boolean, ask: () => Promise<boolean> }} options
 */
export function useLeaveGuard({ shouldBlock, ask }) {
  const latest = useRef({ shouldBlock, ask });
  latest.current = { shouldBlock, ask };
  useEffect(() => {
    const guard = { shouldBlock: () => latest.current.shouldBlock(), ask: () => latest.current.ask() };
    active = guard;
    return () => {
      if (active === guard) active = null;
    };
  }, []);
}