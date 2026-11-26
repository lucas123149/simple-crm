# simple-crm

[English](README.md) | **Português (Brasil)**

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](LICENSE)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![Django 5.2](https://img.shields.io/badge/Django-5.2-092E20?logo=django&logoColor=white)](https://www.djangoproject.com/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://docs.docker.com/compose/)

CRM simples e open source feito em Django, rodando em Docker. Funil de vendas em
kanban, negócios com origem, valores e formulário personalizado por funil, ganho/perda
com motivo, relatórios com exportação CSV, API REST com token e webhooks assinados com
fila e nova tentativa automática. Tudo é configurado pela própria interface, sem
precisar do admin do Django.

Também tem um endpoint de entrada de mensagens pensado para integrar com o
[simple-whatsapp-api](#contrato-com-o-simple-whatsapp-api) (projeto separado, ainda
não integrado).

**Stack:** Python 3.12 · Django 5.2 · Django REST Framework · drf-spectacular ·
Postgres 16 · gunicorn · Docker Compose. Interface em React (Vite) no container `frontend`.

## Arquitetura

```
navegador ─► frontend :5180  (React; nginx com proxy de /api e /media para o web)
navegador ─► web      :8100  (Django: API /api/v1/, /admin, /contas; "/" redireciona ao front)
             worker          (fila de webhooks)        db (Postgres 16)
```

- **Django (`web`)** é só o backend: API REST em `/api/v1/` (OpenAPI em `/api/schema/`,
  Swagger em `/api/docs/`), `/admin/`, `/contas/` (login, logout e reset de senha do
  Django) e `/media/`. As telas antigas em templates foram removidas; `/` redireciona
  para `FRONTEND_URL`.
- **React (`frontend`)** é a interface: fala com a API pela mesma origem (proxy), com
  **sessão + CSRF**, seguindo o contrato em
  [`docs/frontend-contract.md`](docs/frontend-contract.md).
- Tokens de API são para **integrações** (papel Desenvolvedor); o front usa a sessão.

## Recursos

- **Kanban por funil:** arraste os negócios entre etapas, filtre por tag e busque por
  negócio, contato ou telefone. O kanban mostra os negócios em andamento.
- **Negócio em modal:** clicar num card abre um modal com todos os detalhes, sem sair do
  kanban: edição dos campos, formulário do funil, tags, linha do tempo com notas e as
  ações de ganho/perda.
- **Campos do negócio:** título, contato, etapa, **origem** (Instagram, indicação...),
  **telefone principal**, **e-mail principal**, **valor da venda**, **valor recorrente
  (mensal)**, responsável, tags e as respostas do formulário do funil.
- **Ganho e perda são ações, não etapas:** cada etapa diz se *permite ganho* e/ou
  *permite perda*. Os botões **Ganhar**/**Perder** só aparecem quando a etapa atual
  permite; a perda pede motivo. O negócio guarda status (em andamento, ganho, perdido),
  data de fechamento e motivo, e pode ser reaberto.
- **Formulário padrão por funil:** campos de texto, número, data, seleção ou sim/não,
  obrigatórios ou não. Os obrigatórios precisam estar preenchidos para salvar, mover ou
  ganhar o negócio, na tela e na API.
- **Configurações pela interface** (papel Configurador): funis, etapas (criar,
  renomear, reordenar, excluir), formulário do funil, tags, origens, webhooks e e-mail (SMTP).
- **Relatórios:** filtros por status, funil, etapa, tag, origem e período, totais e
  exportação completa em CSV.
- **Meu perfil:** cada usuário edita o próprio nome, foto, e-mail e senha. A foto aparece
  nos cards e no negócio (responsável).
- **Contatos** com telefone E.164, tags e linha do tempo.
- **API REST** em `/api/v1/` com token; OpenAPI em `/api/schema/` e Swagger em `/api/docs/`.
- **Webhooks de saída** com assinatura HMAC-SHA256, fila no banco, nova tentativa com
  intervalo crescente e reenvio manual.
- **Entrada de mensagens** idempotente em `/api/v1/inbound/messages/`.

## Subindo com Docker

Pré-requisito: Docker com Compose v2.24 ou mais novo.

```bash
git clone https://github.com/lucas123149/simple-crm.git
cd simple-crm
cp .env.example .env        # edite DJANGO_SECRET_KEY e POSTGRES_PASSWORD
docker compose up -d --build
```

Acesse <http://localhost:5180> (front React; porta `FRONTEND_PORT`). Em
<http://localhost:8100> (porta `WEB_PORT`) ficam a API, o admin e o login do Django; a
raiz redireciona para o front (`FRONTEND_URL`). As migrações rodam
sozinhas quando o container `web` sobe. O compose sobe quatro serviços:

| Serviço | O que faz |
|---|---|
| `db` | Postgres 16 (volume `pgdata`; a porta não é publicada no host) |
| `web` | app Django com gunicorn (fotos de perfil no volume `media`) |
| `worker` | envia a fila de webhooks (`python manage.py webhook_worker`) |
| `frontend` | build do React servido por nginx, com proxy de `/api` e `/media` para o `web` |

A imagem de produção (`target: prod`) não leva as dependências de teste.

### Front React em desenvolvimento

Vite com hot reload dentro do container, com o código de `frontend/` montado do host
(o `node_modules` fica num volume do container):

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build frontend
# volta para o build de produção: docker compose up -d frontend
```

Ou direto no host (Node 24): `cd frontend && npm ci && npm run dev` (proxy para
`http://localhost:8100`). Testes do front: `npm test`. Detalhes em
[`docs/frontend-contract.md`](docs/frontend-contract.md).

### Criar usuário administrador

```bash
docker compose exec web python manage.py createsuperuser
```

### Dados de exemplo (opcional)

```bash
docker compose exec web python manage.py seed_demo
```

Cria o funil **Vendas** (Novo, Contato, Proposta; ganho só em Proposta, perda em todas),
com formulário (**Cidade da instalação**, obrigatório, e **Plano de interesse**, opcional),
tags, origens e contatos/negócios **fictícios**.

Pode rodar de novo sem medo: se o funil **Vendas** já existir, o comando não cria nem
altera negócios, contatos ou etapas. Só adiciona o campo obrigatório **Cidade da
instalação** quando o funil ainda não tem nenhum campo obrigatório (para testar o bloqueio
ao mover sem preencher). Os negócios existentes ficam sem essa resposta até alguém
preencher.

### Gerar token da API

```bash
docker compose exec web python manage.py drf_create_token <usuario>
```

### Acesso pela rede ou por domínio

Inclua o host em `DJANGO_ALLOWED_HOSTS` e a origem completa (esquema + host + porta) em
`DJANGO_CSRF_TRUSTED_ORIGINS`, por exemplo:

```env
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1,192.168.0.10
DJANGO_CSRF_TRUSTED_ORIGINS=http://localhost:8100,http://192.168.0.10:8100,http://192.168.0.10:5180
```

Depois rode `docker compose up -d` de novo para aplicar.

## Configuração (.env)

Copie `.env.example` para `.env` e ajuste. Nunca versione o `.env`.

| Variável | Padrão | Descrição |
|---|---|---|
| `DJANGO_SECRET_KEY` | — | obrigatória |
| `DJANGO_DEBUG` | `0` | `1` só em desenvolvimento |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` | hosts aceitos, separados por vírgula |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | vazio | origens para login/formulários fora de localhost |
| `WEB_PORT` | `8100` | porta do Django (API, admin, login/reset de senha) no host |
| `FRONTEND_URL` | `http://localhost:5180` | endereço do front no navegador: destino de `/` e do fim do login/logout em `/contas/` |
| `FRONTEND_PORT` | `5180` | porta do front React no host (5180 para não colidir com a porta padrão do Vite, 5173) |
| `FRONTEND_ALLOWED_HOSTS` | `localhost,127.0.0.1` | só no modo dev do front: hosts aceitos pelo Vite |
| `POSTGRES_DB`/`POSTGRES_USER`/`POSTGRES_PASSWORD` | `simplecrm` | banco |
| `WEBHOOK_TIMEOUT` | `5` | timeout por tentativa de entrega, em segundos |
| `WEBHOOK_MAX_ATTEMPTS` | `6` | tentativas no total antes de desistir |
| `WEBHOOK_RETRY_BASE_SECONDS` | `30` | intervalo base do backoff (30 s, 1 min, 2 min, 4 min...) |
| `WEBHOOKS_SYNC` | `0` | `1` faz a primeira tentativa na própria requisição (testes/depuração) |
| `AVATAR_MAX_MB` | `2` | tamanho máximo da foto de perfil |
| `BRAND_APP_NAME` | `simple-crm` | nome do app exibido pelo front (`GET /api/v1/config/`) |
| `BRAND_LOGO_URL` | vazio | URL do logo (vazio = logo padrão do front) |
| `BRAND_COLOR` | `#4F46E5` | cor principal em hex |
| `BRAND_CURRENCY` | `BRL` | moeda ISO 4217 |
| `BRAND_DEFAULT_LOCALE` | `pt-BR` | idioma sugerido ao front (`pt-BR`, `en`, `es`) |
| `BRAND_LOGIN_FOOTER` | vazio | texto no rodapé da tela de login |
| `EMAIL_HOST`/`EMAIL_PORT` | vazio / `587` | SMTP de reserva, usado enquanto Configurações › E-mail não estiver habilitada (vazio = console) |
| `EMAIL_HOST_USER`/`EMAIL_HOST_PASSWORD` | vazio | usuário e senha do SMTP de reserva |
| `EMAIL_USE_TLS`/`EMAIL_USE_SSL` | `1` / `0` | STARTTLS (587) ou SSL direto (465) |
| `EMAIL_TIMEOUT` | `10` | timeout do SMTP, em segundos |
| `DEFAULT_FROM_EMAIL` | `simple-crm <no-reply@localhost>` | remetente do SMTP de reserva |
| `EMAIL_ENCRYPTION_KEY` | vazio | chave para cifrar a senha SMTP salva no banco (vazio = derivada do `DJANGO_SECRET_KEY`) |
| `MAILPIT_UI_PORT` | `8025` | porta da interface do mailpit (profile `mail`) |
| `CRM_STALE_DAYS` | `14` | dias sem atualização para o front marcar negócio "parado" (`/api/v1/config/`) |
| `PUBLIC_LEADS_ENABLED` | `0` | liga `POST /api/v1/public/leads/` e as visitas de campanha (sem login) |
| `PUBLIC_THROTTLE_RATE` | `20/min` | limite por IP nos endpoints públicos |
| `API_NUM_PROXIES` | `0` | proxies na frente do Django que acrescentam `X-Forwarded-For` (atrás do nginx do front: `1`) |
| `CAMPAIGN_VISIT_SALT` | vazio | salt do hash de visitas (vazio = derivado do `DJANGO_SECRET_KEY`) |
| `CACHE_DIR` | pasta temporária | cache em arquivo (contadores do limite por IP, divididos entre os workers) |

## E-mail

A conexão de saída é configurada em **Configurações › E-mail** no front (papel
Configurador), pela API (`GET/PUT /api/v1/settings/email/`): servidor, porta, segurança
(nenhuma, STARTTLS ou SSL), usuário, senha, remetente e nome do remetente, mais um botão
"Enviar e-mail de teste" (`POST /api/v1/settings/email/test/`) que mostra o erro do servidor
traduzido, se houver.

- A senha é cifrada no banco (Fernet, chave de `EMAIL_ENCRYPTION_KEY` ou do
  `DJANGO_SECRET_KEY`) e nunca volta pela API nem pela tela: só aparece se ela está
  definida. Em branco mantém a atual. Se trocar a chave, digite a senha de novo.
- Ordem de uso: configuração da tela (se **Habilitado**) → variáveis `EMAIL_*` do `.env` →
  console (os e-mails só aparecem no log do `web`).
- Resend, Amazon SES, Mailgun, Brevo e similares funcionam pelo SMTP deles, com o host,
  a porta e a credencial (normalmente uma API key) que o provedor mostra.
- No código, todo envio passa por `crm.mailer.send_mail(subject, message, to, html_message=None)`.
  Avisos automáticos (troca de e-mail/senha etc.) ainda não estão ligados.

### Testando com o mailpit

O compose tem um SMTP de teste com caixa de entrada web, num profile opcional:

```bash
docker compose --profile mail up -d mailpit
```

Em Configurações › E-mail: **Habilitado**, servidor `mailpit`, porta `1025`, segurança
**Nenhuma**, qualquer usuário/senha (o mailpit aceita qualquer um) e um remetente. Envie o
e-mail de teste e veja em http://localhost:8025 (porta em `MAILPIT_UI_PORT`).

## Permissões (papéis)

O acesso é controlado por **4 permissões customizadas** do Django (`crm.role_*`), cada
uma num grupo criado/atualizado automaticamente a cada `migrate`:

| Papel | Permissão | O que libera |
|---|---|---|
| **Vendedor** | `crm.role_seller` | criar, editar e mover negócios, ganhar/perder, reabrir e notas |
| **Supervisor** | `crm.role_supervisor` | ver e atribuir todos os negócios, relatórios, CSV, painel e `GET /api/v1/deals/export/` |
| **Configurador** | `crm.role_configurator` | ver e atribuir todos os negócios; funis, etapas, formulário do funil, tags, origens, campanhas, webhooks e e-mail |
| **Desenvolvedor** | `crm.role_developer` | ver e atribuir todos os negócios; uso da API por **token** (integrações, inclusive o inbound) e o próprio token (`/api/v1/me/token/`) |

| Grupo | Papéis |
|---|---|
| Vendedores | Vendedor |
| Supervisores | Vendedor + Supervisor |
| Configuradores | Vendedor + Configurador |
| Desenvolvedores | Vendedor + Desenvolvedor |

- **Todo usuário novo entra em Vendedores** automaticamente. Na atualização, os usuários
  que já existiam também foram colocados em Vendedores.
- Os papéis se somam: coloque o usuário em mais de um grupo (ex.: Supervisores +
  Configuradores). Para dar acesso, use `/admin/` › Usuários › Grupos.
- **Superusuário** tem tudo.
- **Supervisor, Configurador e Desenvolvedor veem todos os negócios; o vendedor puro só
  vê os negócios em que é o responsável**, nas telas e na API. Negócio de outro
  responde 404. Ao criar, o responsável do vendedor puro é ele mesmo; os outros três
  papéis atribuem a qualquer pessoa. Contatos continuam compartilhados.
- Sem o papel, a API responde **403** (o front esconde o link/botão). Quem não é
  Vendedor vê o kanban e os negócios só para leitura.
- **Migração do grupo antigo:** o grupo `Gestores` (versão anterior, baseado em
  `change_*`) é removido no `migrate` e seus membros vão para **Configuradores**.

**API:** há dois jeitos de autenticar, com regras diferentes:

- **Token** (`Authorization: Token ...`, integrações): só vale para quem tem o papel
  **Desenvolvedor**; sem ele, qualquer rota responde 403. O usuário de integração (ex.:
  o do simple-whatsapp-api) precisa estar em Desenvolvedores.
- **Sessão** (o front React, logado pelo navegador): não precisa de Desenvolvedor; vale o
  papel de cada rota.

Em ambos: ler cadastros exige só estar logado, e ler negócios segue o escopo acima
(vendedor puro, só os próprios; o token exige Desenvolvedor, então integrações veem tudo); escritas em negócios, contatos e
atividades exigem Vendedor; escritas em funis/etapas/formulário/tags/origens e tudo de
webhooks e da configuração de e-mail exigem Configurador; relatório e CSV exigem Supervisor; o token próprio
(`/api/v1/me/token/`) exige Desenvolvedor. O `POST /api/v1/inbound/messages/` exige
Desenvolvedor sempre. Cada desenvolvedor gera ou revoga o próprio token no front
(`POST`/`DELETE /api/v1/me/token/`).

## Meu perfil

No perfil do front (API `/api/v1/me/...`), qualquer usuário logado altera:

- **nome e sobrenome**;
- **foto**: JPEG, PNG ou WebP de até `AVATAR_MAX_MB` (padrão 2 MB). O arquivo é
  conferido com o Pillow (não basta trocar a extensão). As fotos ficam em `/app/media`,
  no volume `media` do compose, e são servidas pelo próprio app em `/media/...`;
- **e-mail**: exige a senha atual;
- **senha**: exige a senha atual e passa pelos validadores de senha do Django. Depois da
  troca a sessão continua ativa.

Senha atual errada mostra "Senha atual incorreta." e nada é alterado.

## Funis, etapas, ganho e perda

Em **Configurações › Funis e etapas**:

- crie funis e adicione etapas (nome, cor, *permite ganho*, *permite perda*);
- reordene com ↑/↓, edite ou exclua. Uma etapa só é excluída se não tiver negócios
  (de qualquer status); um funil, só se não tiver negócios.

No negócio, **Ganhar** e **Perder** aparecem conforme a etapa atual. Ganhar exige o
formulário do funil completo; perder exige motivo (o formulário não é cobrado na
perda). Negócios ganhos ou perdidos saem do kanban e continuam nos relatórios; dá para
reabri-los no modal.

Bancos criados antes desta versão tinham etapas "Ganho"/"Perdido". A migração
`0003_outcome_stages_to_status` converte os negócios dessas etapas para o status
correspondente (com data de fechamento), move-os para a última etapa em andamento do
funil, apaga as etapas de resultado, marca a última etapa com *permite ganho* e todas
com *permite perda*.

## Formulário do funil

Em **Configurações › Formulário do funil** no front (ou `/api/v1/form-fields/`), adicione campos com rótulo, tipo
(texto, número, data, seleção com uma opção por linha, sim/não) e se é obrigatório.
Cada campo ganha uma **chave** gerada a partir do rótulo (ex.: `plano_de_interesse`),
que não muda ao renomear.

- Faltando um obrigatório, o negócio não é salvo e mover no kanban é recusado com a
  mensagem do que falta.
- **Na API:** as respostas vão em `form_data` como `{"chave": valor}`. Datas em
  `AAAA-MM-DD`, sim/não como `true`/`false`, números como número ou texto. Um `PATCH`
  com `form_data` mescla com as respostas existentes. Erros voltam como
  `{"form_data": {"chave": ["mensagem"]}}` (HTTP 400). O schema de cada funil aparece
  em `GET /api/v1/pipelines/{id}/` no campo `form_fields`.

Respostas de campos removidos continuam guardadas no negócio, mas saem do CSV.

## Relatórios e CSV

**Relatórios** (menu superior) lista os negócios com filtros por status (em andamento,
ganhos, perdidos), funil, etapa, tag, origem e período (por data de criação ou de
fechamento), com totais de valor da venda e recorrente. Clicar num negócio abre o modal.

**Exportar CSV** baixa todos os negócios do filtro (sem limite de linhas), em UTF-8 com
BOM e separador `;` (abre direto no Excel em pt-BR), valores com vírgula decimal e
cabeçalhos em português: ID, Título, Funil, Etapa, Status, Contato, Empresa, Telefone
principal, E-mail principal, Origem, Tags, Valor da venda, Valor recorrente (mensal),
Responsável, Criado em, Fechado em, Motivo da perda e uma coluna por campo do formulário
do funil.

O mesmo CSV sai pela API em `GET /api/v1/deals/export/`, com os parâmetros `status`
(`open`/`won`/`lost`), `pipeline`, `stage`, `tag` (nome), `source` (id ou nome),
`date_field` (`created`/`closed`), `date_from` e `date_to` (`AAAA-MM-DD`), além de
`campaign` (código), `team` (id do supervisor: ele e quem tem ele como supervisor
direto), `ordering` e `ids=1,2,3` (só os selecionados).

Na API há também o painel `GET /api/v1/dashboard/` (papel Supervisor): KPIs do período
contra o anterior, série diária/semanal e quebras por responsável, origem e campanha.
Detalhes em `docs/frontend-contract.md`.

## Campanhas e captura pública de leads

Campanhas (`/api/v1/campaigns/`, cadastro pelo papel Configurador; `/admin/` também) são
códigos de atribuição: cada negócio pode ter uma campanha, e o relatório, o CSV e o painel
filtram/quebram por ela. Não há desconto nem checkout.

Para landing pages há dois endpoints sem login, **desligados por padrão**
(`PUBLIC_LEADS_ENABLED=1` para ligar):

- `POST /api/v1/public/campaigns/<código>/visit/` conta uma visita por IP e dia. O IP não é
  salvo: fica só um hash SHA-256 com salt (`CAMPAIGN_VISIT_SALT`).
- `POST /api/v1/public/leads/` (`name`, `phone` ou `email`, `message`, `campaign`) cria o
  contato e o negócio na primeira etapa do primeiro funil, com responsável e origem da
  campanha. Respeita ativa/período/`max_uses` (com trava no banco) e tem honeypot (`website`).

Os dois têm limite por IP (`PUBLIC_THROTTLE_RATE`). Os contadores ficam num cache em
arquivo (`CACHE_DIR`, padrão na pasta temporária), dividido pelos workers do gunicorn do
mesmo container; com várias réplicas do `web`, cada uma conta separado. Atrás de proxy,
ajuste `API_NUM_PROXIES`.

Cada usuário pode ter um **supervisor** direto (`PATCH /api/v1/users/<id>/`, papel
Configurador). Serve para o filtro `team` de relatório e painel; não muda permissões.

## API

As mensagens de erro da API saem no idioma do header `Accept-Language` (pt-BR, en ou es;
qualquer outro cai em pt-BR). As traduções ficam em `locale/` (msgid em pt-BR); depois de
mudar uma mensagem, rode `python manage.py makemessages -l en -l es --ignore=frontend
--ignore=tests --no-location`, traduza e `python manage.py compilemessages` (os `.mo` vão
no repositório porque a imagem não tem gettext).

Integrações usam o header `Authorization: Token <token>` (papel Desenvolvedor); o front
React usa sessão + CSRF (veja [Permissões](#permissões-papéis)). A documentação
interativa (Swagger UI) fica em `/api/docs/` e o OpenAPI em `/api/schema/`, ambos públicos
(sem login; o Swagger carrega os arquivos do CDN jsDelivr). O front lê o caminho em
`api_docs_url` do `GET /api/v1/config/`. O contrato completo para o front, com exemplos de
request/response e erros, em [`docs/frontend-contract.md`](docs/frontend-contract.md).

| Recurso | Rota | Filtros |
|---|---|---|
| Contatos | `/api/v1/contacts/` | `tag`, `phone`, `search` |
| Negócios | `/api/v1/deals/` | `tag`, `pipeline`, `stage`, `contact`, `status`, `source`, `campaign`, `search` |
| Anotações do negócio | `/api/v1/deals/{id}/notes/` (+ `{note_id}/` para apagar) | |
| Mover negócio | `POST /api/v1/deals/{id}/move/` | |
| Ganhar / perder / reabrir | `POST /api/v1/deals/{id}/win/`, `lose/` (`{"reason": "..."}`), `reopen/` | |
| Exportar CSV | `GET /api/v1/deals/export/` | ver [Relatórios e CSV](#relatórios-e-csv) |
| Funis (com etapas e formulário) | `/api/v1/pipelines/` | |
| Etapas | `/api/v1/stages/` | `pipeline` |
| Tags | `/api/v1/tags/` | |
| Origens | `/api/v1/sources/` | |
| Formulário do funil | `/api/v1/form-fields/` | `pipeline` |
| Atividades | `/api/v1/activities/` (listar, ler, criar) | `contact`, `deal` |
| Relatório (paginado, com totais) | `GET /api/v1/reports/deals/` | mesmos do CSV |
| Painel | `GET /api/v1/dashboard/` | `from`, `to`, `pipeline`, `team` |
| Campanhas | `/api/v1/campaigns/` | |
| Visita e lead (públicos) | `POST /api/v1/public/campaigns/{code}/visit/`, `POST /api/v1/public/leads/` | |
| Webhooks e entregas | `/api/v1/webhooks/`, `/api/v1/webhook-deliveries/` (+ `{id}/resend/`) | `endpoint`, `success` |
| Usuários (responsável, supervisor) | `GET /api/v1/users/`, `PATCH /api/v1/users/{id}/` | |
| Marca do app e `api_docs_url` (público) | `GET /api/v1/config/` | |
| Sessão do front | `GET auth/csrf/`, `POST auth/login/`, `POST auth/logout/` | |
| Usuário logado e perfil | `/api/v1/me/` (GET/PATCH), `me/avatar/`, `me/email/`, `me/password/`, `me/token/`, `me/saved-views/` | |
| Entrada de mensagens | `POST /api/v1/inbound/messages/` | |

Tags e origem são enviadas por nome; um nome que ainda não existe é criado na hora.
`status`, `closed_at` e `lost_reason` são somente leitura: use `win/`, `lose/` e `reopen/`.

```bash
export CRM=http://localhost:8100
export TOKEN=seu-token

# Criar negócio com origem, valores e formulário do funil
curl -s -X POST $CRM/api/v1/deals/ \
  -H "Authorization: Token $TOKEN" -H "Content-Type: application/json" \
  -d '{"title": "Plano 500 mega", "stage": 1, "source": "Instagram",
       "phone": "+5511999990000", "email": "maria@exemplo.com",
       "value": "150.00", "recurring_value": "99.90", "tags": ["quente"],
       "form_data": {"plano_de_interesse": "500 mega"}}'

# Mover para outra etapa (gera atividade e webhook deal.stage_changed)
curl -s -X POST $CRM/api/v1/deals/1/move/ \
  -H "Authorization: Token $TOKEN" -H "Content-Type: application/json" -d '{"stage": 3}'

# Marcar como perdido
curl -s -X POST $CRM/api/v1/deals/1/lose/ \
  -H "Authorization: Token $TOKEN" -H "Content-Type: application/json" -d '{"reason": "Sem cobertura"}'

# Exportar ganhos de uma origem em CSV
curl -s "$CRM/api/v1/deals/export/?status=won&source=Instagram" -H "Authorization: Token $TOKEN" -o ganhos.csv
```

Um `PATCH` que muda `stage` tem o mesmo efeito do `move/`.

## Webhooks de saída

Cadastre endpoints em **Configurações › Webhooks** (ou no admin): URL, eventos
assinados e segredo (gerado automaticamente). Eventos disponíveis:

| Evento | Quando |
|---|---|
| `contact.created` | contato criado (API, tela, admin ou entrada de mensagem) |
| `deal.created` | negócio criado |
| `deal.stage_changed` | negócio mudou de etapa |
| `deal.won` | negócio marcado como ganho |
| `deal.lost` | negócio marcado como perdido |
| `tag.added` | tag adicionada a um contato ou negócio |

Cada evento é um `POST` com JSON:

```json
{
  "id": "6b1f0c1e-...",
  "event": "deal.stage_changed",
  "created_at": "2026-11-21T12:50:00.000000+00:00",
  "data": {
    "deal": {"id": 1, "title": "Plano 500 mega", "status": "open", "value": "150.00",
             "recurring_value": "99.90", "source": "Instagram", "phone": "+5511999990000",
             "email": "maria@exemplo.com", "form_data": {"plano_de_interesse": "500 mega"}, "...": "..."},
    "from_stage": {"id": 1, "name": "Novo", "allows_won": false, "allows_lost": true},
    "to_stage": {"id": 3, "name": "Proposta", "allows_won": true, "allows_lost": true}
  }
}
```

Headers enviados:

- `X-SimpleCRM-Event`: nome do evento
- `X-SimpleCRM-Delivery`: ID da entrega (o mesmo em todas as tentativas)
- `X-SimpleCRM-Signature`: `sha256=<hex>`, o HMAC-SHA256 do corpo bruto com o segredo do endpoint

O `id` do payload também se repete nas novas tentativas: use-o para ignorar duplicados.

### Fila, nova tentativa e reenvio

Depois do commit, cada evento vira uma **entrega** gravada no banco para cada endpoint
assinante. O serviço `worker` do compose envia as entregas pendentes a cada 2 segundos.
Qualquer resposta fora de 2xx (ou erro de rede/timeout) reagenda a entrega com
intervalo crescente: 30 s, 1 min, 2 min, 4 min, 8 min… até `WEBHOOK_MAX_ATTEMPTS`
tentativas no total; depois disso a entrega fica como **falhou**. Como a fila está no
banco, nada se perde se o processo reiniciar.

Em **Configurações › Webhooks** aparecem as últimas entregas (estado, tentativas,
status HTTP, resposta e próxima tentativa) e o botão **Reenviar** para entregas que não
deram certo (papel Configurador). Para processar a fila uma vez, sem
o worker: `docker compose exec web python manage.py webhook_worker --once`.

### Verificando a assinatura

Python:

```python
import hashlib, hmac

def assinatura_valida(segredo: str, corpo: bytes, header: str) -> bool:
    esperado = "sha256=" + hmac.new(segredo.encode(), corpo, hashlib.sha256).hexdigest()
    return hmac.compare_digest(esperado, header or "")
```

Node.js:

```js
const crypto = require("crypto");
function assinaturaValida(segredo, corpoBruto, header) {
  const esperado = "sha256=" + crypto.createHmac("sha256", segredo).update(corpoBruto).digest("hex");
  return header && crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(header));
}
```

Calcule sempre sobre o **corpo bruto** recebido, antes de fazer o parse do JSON.

## Entrada de mensagens

`POST /api/v1/inbound/messages/` (com token) recebe mensagens de outros sistemas:

```json
{
  "channel": "whatsapp",
  "from": "+5511999990000",
  "name": "Maria Exemplo",
  "text": "Olá, quero saber dos planos",
  "external_id": "wamid.HBgM...",
  "timestamp": "2026-11-17T10:00:00-03:00"
}
```

| Campo | Obrigatório | Observação |
|---|---|---|
| `from` | sim | telefone; normalizado para E.164 |
| `channel` | não | padrão `whatsapp` |
| `name` | não | usado só se o contato for novo |
| `text` | não | texto da mensagem |
| `external_id` | não | ID da mensagem no sistema de origem; garante idempotência |
| `timestamp` | não | guardado no payload da atividade |

O CRM procura o contato pelo telefone (cria se não existir) e registra uma
atividade `message_in` com o payload original. Respostas:

- `201` com `{"activity_id", "contact_id", "created": true, "contact_created": ...}` na primeira vez;
- `200` com `"created": false` quando o mesmo `channel` + `external_id` já foi recebido
  (reenvio seguro).

## Contrato com o simple-whatsapp-api

O `simple-whatsapp-api` será um projeto separado. A ideia do contrato:

**WhatsApp → CRM (já implementado):** ao receber uma mensagem, o simple-whatsapp-api
faz `POST /api/v1/inbound/messages/` com `Authorization: Token <token de um usuário de integração>`
e o payload acima, usando o ID da mensagem do WhatsApp como `external_id`.
Reenvios por timeout não duplicam nada.

**CRM → WhatsApp (planejado, ainda não implementado):** o CRM chamaria a API de envio
do simple-whatsapp-api, por exemplo:

```http
POST {SIMPLE_WHATSAPP_API_URL}/messages
Authorization: Bearer {SIMPLE_WHATSAPP_API_TOKEN}
Content-Type: application/json

{"to": "+5511999990000", "text": "Olá! Segue a proposta.", "client_ref": "crm-activity-123"}
```

e registraria uma atividade `message_out` com o ID retornado. Atualizações de
status (entregue/lido) voltariam por um webhook do simple-whatsapp-api. Enquanto isso
não existe, outro sistema pode registrar mensagens enviadas via
`POST /api/v1/activities/` com `"kind": "message_out"`.

Também dá para reagir a eventos do CRM: por exemplo, assinar `deal.stage_changed`
e mandar uma mensagem automática quando o negócio chega em *Proposta*.

## Testes

Os testes rodam num container próprio (imagem `test`, com pytest), contra o Postgres do
compose:

```bash
docker compose --profile test run --rm test
```

Os testes do front (vitest) rodam no build da imagem `frontend` e com `npm test` em `frontend/`.

Cobrem os 4 papéis (permitido e negado, default de Vendedor), API por token e por sessão
(login com CSRF, `/me`, perfil, configurações, relatório), perfil (senha atual certa/errada para e-mail e senha, upload de foto),
escopo de negócios por papel, ganho/perda por etapa, migração das etapas antigas,
formulário obrigatório, relatórios/CSV com filtros, rotas do Django (raiz → front, telas antigas → 404), a fila de webhooks com retry e a
configuração de e-mail (senha cifrada e só de escrita, fallback para o `.env`, erros SMTP traduzidos).
O GitHub Actions (`.github/workflows/ci.yml`) roda os mesmos testes com um serviço
Postgres a cada push e pull request.

## Limitações conhecidas

- Contatos são compartilhados entre todos os vendedores; tokens não têm escopo próprio
  (valem as regras do usuário dono do token).
- Contatos ainda são criados/editados pelo admin ou pela API.
- Sem envio de mensagens pelo CRM (só o contrato documentado acima).
- E-mail: só a conexão e o envio de teste; nenhum aviso automático é enviado ainda.
- Cards não têm ordem manual dentro da etapa.

## Roadmap

- Tokens com escopo; visão da equipe para supervisores (hoje Supervisor vê tudo).
- Cadastro e edição de contatos pela interface; importação/exportação de contatos em CSV.
- Integração de envio com o simple-whatsapp-api (responder de dentro do negócio, com status).
- Tarefas com prazo e lembrete; ordenação manual dos cards.
- Painel com conversão por etapa e valor no funil.
- Imagem publicada, releases versionadas, guia de deploy com proxy reverso e HTTPS.

## Licença

[GNU AGPL-3.0](LICENSE) (`AGPL-3.0-only`) · Copyright (C) 2026 Lucas Vieira

Você pode usar, estudar, modificar e redistribuir o simple-crm nos termos da AGPL-3.0.
Se oferecer uma versão modificada para outras pessoas usarem pela rede (por exemplo, como
SaaS), precisa disponibilizar o código-fonte dessa versão aos usuários, sob a mesma licença.

