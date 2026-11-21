import { BarChart3, Bot, KanbanSquare, Settings } from "lucide-react";

export const ROLE_LABELS = {
  seller: "Vendedor",
  supervisor: "Supervisor",
  configurator: "Configurador",
  developer: "Desenvolvedor",
};

/** Cada item do menu e o papel que o libera (`null` = todos). */
export const NAV_ITEMS = [
  { to: "/funil", label: "Funil", icon: KanbanSquare, role: null },
  { to: "/relatorios", label: "Relatórios", icon: BarChart3, role: "supervisor" },
  { to: "/configuracoes", label: "Configurações", icon: Settings, role: "configurator" },
  { to: "/ia", label: "IA e API", icon: Bot, role: "developer" },
];

/** @param {import("@/lib/types.js").Roles|undefined} roles */
export function visibleNav(roles) {
  return NAV_ITEMS.filter((item) => item.role === null || roles?.[item.role]);
}

export function roleFor(pathname) {
  return NAV_ITEMS.find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`))?.role ?? null;
}
