import { BarChart3, Bot, Compass, KanbanSquare, Settings, UserRound } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ComingSoon } from "@/pages/coming-soon.jsx";

export const FunilPage = () => (
  <ComingSoon
    icon={KanbanSquare}
    title="Funil de negócios"
    description="O quadro com as etapas do seu funil está sendo montado."
    items={[
      "Arraste os negócios entre as etapas",
      "Abra o negócio sem sair do quadro",
      "Ganhe, perca ou reabra com um clique",
    ]}
  />
);

export const RelatoriosPage = () => (
  <ComingSoon
    icon={BarChart3}
    title="Relatórios"
    description="Filtre os negócios por período, etapa, tag e origem."
    items={["Totais de valor e recorrência", "Exportação em CSV"]}
  />
);

export const ConfiguracoesPage = () => (
  <ComingSoon
    icon={Settings}
    title="Configurações"
    description="Tudo o que molda o CRM ao jeito da sua equipe."
    items={["Funis, etapas e formulário do funil", "Tags e origens", "Webhooks com reenvio de entregas"]}
  />
);

export const IaPage = () => (
  <ComingSoon
    icon={Bot}
    title="IA e API"
    description="Recursos avançados para desenvolvedores, como o token de API e a IA."
  />
);

export const PerfilPage = () => (
  <ComingSoon
    icon={UserRound}
    title="Seu perfil"
    description="Nome, foto, e-mail e senha num só lugar."
    items={["Troca de e-mail e de senha pedem a senha atual"]}
  />
);

export const NotFoundPage = () => (
  <Empty className="w-full max-w-md flex-none self-center">
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <Compass />
      </EmptyMedia>
      <EmptyTitle>Página não encontrada</EmptyTitle>
      <EmptyDescription>O endereço não existe ou mudou de lugar.</EmptyDescription>
    </EmptyHeader>
    <EmptyContent>
      <Button asChild>
        <Link to="/funil">Voltar ao funil</Link>
      </Button>
    </EmptyContent>
  </Empty>
);

export const ForbiddenPage = () => (
  <Empty className="w-full max-w-md flex-none self-center">
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <Settings />
      </EmptyMedia>
      <EmptyTitle>Você não tem acesso a esta tela</EmptyTitle>
      <EmptyDescription>Peça a um administrador o papel necessário para abri-la.</EmptyDescription>
    </EmptyHeader>
    <EmptyContent>
      <Button asChild variant="outline">
        <Link to="/funil">Voltar ao funil</Link>
      </Button>
    </EmptyContent>
  </Empty>
);
