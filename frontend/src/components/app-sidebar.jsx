import { ChevronsUpDown, Compass, Globe, LogOut, Moon, Sun, UserRound } from "lucide-react";
import { useTheme } from "next-themes";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { LanguageRadioItems } from "@/components/language-menu";
import { Logo, LogoMark } from "@/components/logo";
import { UserAvatar } from "@/components/user-avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { useTour } from "@/components/tour-provider.jsx";
import { useAuth } from "@/lib/auth.jsx";
import { brand } from "@/config/brand.js";
import { ROLES, homePath, visibleNav } from "@/lib/nav.js";

export function roleSummary(roles, t) {
  if (ROLES.every((key) => roles?.[key])) return t("roles.all");
  return ROLES.filter((key) => roles?.[key])
    .map((key) => t(`roles.${key}`))
    .join(" · ");
}

function UserMenu() {
  const { t } = useTranslation();
  const { me, signOut } = useAuth();
  const { isMobile, setOpenMobile } = useSidebar();
  const { start: startTour } = useTour();
  const { resolvedTheme, setTheme } = useTheme();
  const navigate = useNavigate();
  const dark = resolvedTheme === "dark";

  async function handleSignOut() {
    setOpenMobile(false);
    await signOut().catch(() => {});
    navigate("/login", { replace: true });
    toast.success(t("user.signedOut"));
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton size="lg" data-tour="user-menu" tooltip={me.name} className="data-[state=open]:bg-sidebar-accent">
              <UserAvatar me={me} className="size-8 rounded-lg" />
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{me.name}</span>
                <span className="truncate text-xs text-muted-foreground">{roleSummary(me.roles, t)}</span>
              </div>
              <ChevronsUpDown className="ml-auto" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={8}
          >
            <div className="flex items-center gap-2 px-2 py-1.5">
              <UserAvatar me={me} className="size-8 rounded-lg" />
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{me.name}</span>
                <span className="truncate text-xs text-muted-foreground">{me.email || `@${me.username}`}</span>
              </div>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild>
                <Link to="/perfil" onClick={() => setOpenMobile(false)}>
                  <UserRound />
                  {t("user.profile")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setTheme(dark ? "light" : "dark")}>
                {dark ? <Sun /> : <Moon />}
                {dark ? t("user.themeLight") : t("user.themeDark")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => startTour({ manual: true })}>
                <Compass />
                {t("user.tour")}
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Globe />
                  {t("user.language")}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <LanguageRadioItems />
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={handleSignOut}>
              <LogOut />
              {t("user.signOut")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

export function AppSidebar() {
  const { t } = useTranslation();
  const { me } = useAuth();
  const { pathname } = useLocation();
  const { setOpenMobile, state, isMobile } = useSidebar();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <Link to={homePath(me.roles)} aria-label={t("shell.homeLabel", { appName: brand.name })} className="flex h-10 items-center px-2 coarse:min-h-11" onClick={() => setOpenMobile(false)}>
          {state === "collapsed" ? <LogoMark className="size-7" /> : <Logo />}
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup data-tour="nav">
          <SidebarGroupLabel>{t("menuLabel")}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {visibleNav(me.roles).map((item) => (
                <SidebarMenuItem key={item.to}>
                  <SidebarMenuButton asChild data-tour={`nav-${item.to.slice(1)}`} tooltip={t(item.labelKey)} isActive={pathname === item.to || pathname.startsWith(`${item.to}/`)}>
                    <Link to={item.to} onClick={() => setOpenMobile(false)}>
                      <item.icon />
                      <span>{t(item.labelKey)}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <UserMenu />
      </SidebarFooter>
      {!isMobile && <SidebarRail />}
    </Sidebar>
  );
}
