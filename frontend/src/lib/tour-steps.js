/**
 * Passos do tour guiado. Cada passo aponta para um elemento com `data-tour="<alvo>"`;
 * passos de telas que o papel não acessa (ou cujo alvo não existe agora) são pulados.
 */
export const STEP_DEFS = [
  { id: "menu", target: "nav", mobileTarget: "menu-toggle", mobileText: true, side: "right", mobileSide: "bottom" },
  { id: "pipeline", target: "pipeline", side: "bottom" },
  { id: "search", target: "search", side: "bottom" },
  { id: "drag", target: "card", role: "seller", mobileText: true, side: "right" },
  { id: "open", target: "card", side: "right" },
  { id: "newDeal", target: "new-deal", role: "seller", side: "bottom" },
  { id: "dashboard", target: "nav-dashboard", role: "supervisor", side: "right" },
  { id: "relatorios", target: "nav-relatorios", role: "supervisor", side: "right" },
  { id: "configuracoes", target: "nav-configuracoes", role: "configurator", side: "right" },
  { id: "ia", target: "nav-ia", role: "developer", side: "right" },
  { id: "profile", target: "user-menu", side: "right" },
  { id: "theme", target: "theme", side: "bottom" },
];

export const tourSelector = (target) => `[data-tour="${target}"]`;

/**
 * @param {{roles: Record<string, boolean>|undefined, mobile: boolean, has: (selector: string) => boolean}} input
 * @returns {{id: string, textKey: string, selector: string, side: string}[]}
 */
export function buildSteps({ roles, mobile, has }) {
  return STEP_DEFS.filter((d) => !d.role || roles?.[d.role])
    .map((d) => {
      const target = mobile && d.mobileTarget ? d.mobileTarget : d.target;
      return {
        id: d.id,
        textKey: mobile && d.mobileText ? `${d.id}Mobile` : d.id,
        selector: tourSelector(target),
        side: mobile && d.mobileSide ? d.mobileSide : d.side,
      };
    })
    .filter((s) => has(s.selector));
}
