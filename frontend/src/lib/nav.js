import { BarChart3, Bot, KanbanSquare, LayoutDashboard, Settings } from "lucide-react";

export const ROLES = ["seller", "supervisor", "configurator", "developer"];

/** Cada item do menu e o papel que o libera (`null` = todos). */
export const NAV_ITEMS = [
  { to: "/funil", labelKey: "nav.funil", icon: KanbanSquare, role: null },
  { to: "/dashboard", labelKey: "nav.dashboard", icon: LayoutDashboard, role: "supervisor" },
  { to: "/relatorios", labelKey: "nav.relatorios", icon: BarChart3, role: "supervisor" },
  { to: "/configuracoes", labelKey: "nav.configuracoes", icon: Settings, role: "configurator" },
  { to: "/ia", labelKey: "nav.ia", icon: Bot, role: "developer" },
];

/** @param {import("@/lib/types.js").Roles|undefined} roles */
export function visibleNav(roles) {
  return NAV_ITEMS.filter((item) => item.role === null || roles?.[item.role]);
}

/** Página inicial: o Painel para quem tem acesso a ele (mesma checagem do menu e da rota); os demais, o Funil. */
export function homePath(roles) {
  const dashboard = NAV_ITEMS.find((item) => item.to === "/dashboard");
  return dashboard && roles?.[dashboard.role] ? dashboard.to : "/funil";
}

export function roleFor(pathname) {
  return NAV_ITEMS.find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`))?.role ?? null;
}
