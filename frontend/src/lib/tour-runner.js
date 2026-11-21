import "@/lib/tour.css";
import { driver } from "driver.js";
import i18n from "@/i18n/index.js";

const FOCUSABLE = "button:not([disabled])";

/**
 * Roda o tour com o driver.js (este módulo e o CSS só baixam quando o tour começa).
 * @param {{steps: {id: string, textKey: string, selector: string, side: string}[], onDestroyed: () => void}} options
 */
export async function runTour({ steps, onDestroyed }) {
  await i18n.loadNamespaces("tour");
  const t = i18n.getFixedT(i18n.resolvedLanguage, "tour");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const previousFocus = document.activeElement;
  let instance;

  instance = driver({
    steps: steps.map((s) => ({
      element: s.selector,
      popover: { title: t(`steps.${s.textKey}.title`), description: t(`steps.${s.textKey}.text`), side: s.side, align: "start" },
    })),
    showProgress: true,
    progressText: t("progress"),
    nextBtnText: t("next"),
    prevBtnText: t("prev"),
    doneBtnText: t("done"),
    allowClose: true,
    allowKeyboardControl: true,
    disableActiveInteraction: true,
    popoverClass: "crm-tour",
    stagePadding: 6,
    stageRadius: 10,
    overlayOpacity: 0.6,
    animate: !reduce,
    smoothScroll: !reduce,
    // O driver põe aria-haspopup/expanded no alvo; em elementos sem papel interativo (div) isso é inválido.
    onHighlighted: (element) => {
      if (element && !element.hasAttribute("role") && !["BUTTON", "A", "INPUT"].includes(element.tagName)) {
        element.removeAttribute("aria-haspopup");
        element.removeAttribute("aria-expanded");
      }
    },
    onPopoverRender: (popover, { state }) => {
      const dialog = popover.wrapper;
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "false");
      dialog.setAttribute("aria-label", t("label"));
      dialog.setAttribute("aria-live", "polite");
      popover.closeButton.setAttribute("aria-label", t("skip"));
      popover.closeButton.title = t("skip");
      // "Pular" em texto, ao lado de Voltar/Próximo (some no último passo).
      const last = state.activeIndex === steps.length - 1;
      if (!last && !popover.footerButtons.querySelector(".crm-tour-skip")) {
        const skip = document.createElement("button");
        skip.type = "button";
        skip.className = "crm-tour-skip";
        skip.textContent = t("skip");
        skip.addEventListener("click", () => instance.destroy());
        popover.footerButtons.prepend(skip);
      }
      // Foco no botão principal; Tab fica preso no cartão enquanto o tour roda.
      requestAnimationFrame(() => popover.nextButton.focus({ preventScroll: true }));
      dialog.onkeydown = (event) => {
        if (event.key !== "Tab") return;
        const items = [...dialog.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
        if (!items.length) return;
        const first = items[0];
        const lastItem = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) (event.preventDefault(), lastItem.focus());
        else if (!event.shiftKey && document.activeElement === lastItem) (event.preventDefault(), first.focus());
      };
    },
    onDestroyed: () => {
      if (previousFocus instanceof HTMLElement && document.contains(previousFocus)) previousFocus.focus({ preventScroll: true });
      onDestroyed();
    },
  });
  instance.drive();
  return instance;
}
