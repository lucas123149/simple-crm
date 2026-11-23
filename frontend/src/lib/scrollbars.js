// Marca por 900 ms quem acabou de rolar (data-scrolling), para a barra de rolagem aparecer ao rolar
// mesmo sem o mouse por cima (ex.: roda do mouse sobre outro elemento). O CSS está em index.css.
export function trackScrolling(doc = document, hideAfter = 900) {
  const timers = new WeakMap();
  const onScroll = (event) => {
    const el = event.target === doc ? doc.documentElement : event.target;
    if (!(el instanceof Element)) return;
    el.setAttribute("data-scrolling", "");
    clearTimeout(timers.get(el));
    timers.set(el, setTimeout(() => el.removeAttribute("data-scrolling"), hideAfter));
  };
  doc.addEventListener("scroll", onScroll, { capture: true, passive: true });
  return () => doc.removeEventListener("scroll", onScroll, { capture: true });
}