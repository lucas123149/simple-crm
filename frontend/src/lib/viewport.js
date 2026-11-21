/**
 * Publica a área visível de verdade (descontando o teclado virtual) em --vvh e --vv-top.
 * Sheets e diálogos usam essas variáveis, então o rodapé com "Salvar" nunca fica atrás do teclado.
 * Sem visualViewport (navegador antigo) valem os padrões do CSS (100dvh).
 */
export function trackVisualViewport(root = document.documentElement, vv = window.visualViewport) {
  if (!vv) return () => {};
  const apply = () => {
    root.style.setProperty("--vvh", `${Math.round(vv.height)}px`);
    root.style.setProperty("--vv-top", `${Math.round(vv.offsetTop)}px`);
  };
  apply();
  vv.addEventListener("resize", apply);
  vv.addEventListener("scroll", apply);
  return () => {
    vv.removeEventListener("resize", apply);
    vv.removeEventListener("scroll", apply);
  };
}
