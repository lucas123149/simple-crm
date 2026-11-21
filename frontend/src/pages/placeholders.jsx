import { BarChart3, Bot, Compass, Settings, UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ComingSoon } from "@/pages/coming-soon.jsx";

export const RelatoriosPage = () => <ComingSoon icon={BarChart3} page="relatorios" />;
export const ConfiguracoesPage = () => <ComingSoon icon={Settings} page="configuracoes" />;
export const IaPage = () => <ComingSoon icon={Bot} page="ia" />;
export const PerfilPage = () => <ComingSoon icon={UserRound} page="perfil" />;

function Notice({ icon: Icon, page, variant = "default" }) {
  const { t } = useTranslation();
  return (
    <Empty className="w-full max-w-md flex-none self-center">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon />
        </EmptyMedia>
        <EmptyTitle>{t(`pages.${page}.title`)}</EmptyTitle>
        <EmptyDescription>{t(`pages.${page}.description`)}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant={variant}>
          <Link to="/funil">{t("actions.backToFunil")}</Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}

export const NotFoundPage = () => <Notice icon={Compass} page="notFound" />;
export const ForbiddenPage = () => <Notice icon={Settings} page="forbidden" variant="outline" />;
