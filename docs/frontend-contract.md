# Contrato do frontend React

Documento para o time da interface do simple-crm em React (`frontend/`). O backend
(Django + DRF) expõe tudo pela API.

**Telas Django antigas removidas:** `/funil/`, `/negocios/...`, `/contatos/...`,
`/relatorios/` (e o CSV), `/perfil/` e `/config/...` não existem mais (404). O Django
serve só:
- `/admin/`;
- `/contas/` (login, logout e reset de senha do próprio Django);
- `/api/v1/`, `/api/schema/` e `/api/docs/`;
- `/media/`.

`/` redireciona (302) para `FRONTEND_URL` (padrão `http://localhost:5180`). O fim do
login/logout em `/contas/` também leva para lá. O front não usava nenhuma dessas rotas:
só `/api` e `/media` passam pelo proxy.

## 1. Arquitetura

```
navegador ──► frontend (porta FRONTEND_PORT, padrão 5180)
               ├─ /            → app React (build estático no nginx, ou Vite em dev)
               ├─ /api/...     → proxy → web:8000 (Django/DRF)
               └─ /media/...   → proxy → web:8000 (fotos de perfil)
navegador ──► web (porta WEB_PORT, padrão 8100) → /admin, /contas, /api/docs ("/" → FRONTEND_URL)
worker       → envia a fila de webhooks
db           → Postgres 16
```

- O front e a API ficam na **mesma origem** (o proxy repassa `/api` e `/media`).
  Por isso não há CORS, e os cookies `sessionid`/`csrftoken` funcionam direto.
- O proxy mantém o header `Host` do navegador (`host:porta`), então o Django valida
  a origem do CSRF sem configuração extra. Se o front for acessado por IP/domínio,
  inclua-o em `DJANGO_ALLOWED_HOSTS` e `DJANGO_CSRF_TRUSTED_ORIGINS` (com esquema e porta).
- Modelo seguido: `nodejs/` do projeto HUB (Vite + React, Node 24 alpine,
  `node_modules` só no container, compose de dev com bind mount, proxy de `/api`
  no Vite, cliente com `credentials` + `X-CSRFToken` lido do cookie `csrftoken`).
- Stack do front: Vite + React em JS/JSX (tipos do contrato em JSDoc, `src/lib/types.js`), Tailwind v4, shadcn/ui (Radix), React Router, TanStack Query, Motion, sonner e lucide-react. Sem CDN: tudo via npm, empacotado no build (fonte Inter incluída).

Arquivos:

| Caminho | O que é |
|---|---|
| `frontend/` | app React (Vite). `src/api.js` tem o cliente de sessão + CSRF |
| `frontend/Dockerfile` | alvos `dev` (Vite) e `prod` (build + nginx) |
| `frontend/nginx.conf.template` | proxy de `/api` e `/media` no alvo `prod` |
| `frontend/vite.config.js` | proxy de `/api` e `/media` no Vite (dev e preview) |
| `docker-compose.yml` | serviço `frontend` (alvo `prod`) |
| `docker-compose.dev.yml` | sobrescreve `frontend` para o Vite com hot reload |

## 2. Como rodar

Compose (build de produção, nginx):

```bash
cp .env.example .env              # ajuste FRONTEND_PORT/WEB_PORT se precisar
docker compose up -d --build
# front React:   http://localhost:5180
# Django:        http://localhost:8100   (admin, API docs em /api/docs/; "/" → front)
```

Desenvolvimento com hot reload (Vite dentro do container, código montado do host):

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build frontend
# http://localhost:5180 (o Vite usa polling por causa do Docker Desktop no Windows)
```

Sem Docker para o front (Node 24 no host, Django rodando no compose na 8100):

```bash
cd frontend
npm ci
npm run dev        # proxy para http://localhost:8100 (mude com API_PROXY_TARGET)
npm test           # vitest
npm run build      # gera dist/
```

Variáveis do front: `FRONTEND_PORT` (porta no host), `API_PROXY_TARGET` (alvo do proxy
do Vite), `FRONTEND_ALLOWED_HOSTS` (hosts aceitos pelo Vite em dev), `API_UPSTREAM`
(alvo do proxy do nginx, padrão `web:8000`).

## 3. Autenticação

O front usa **sessão do Django + CSRF**. Tokens são para integrações.

1. `GET /api/v1/auth/csrf/` — grava o cookie `csrftoken` (chame ao abrir o app).
2. `POST /api/v1/auth/login/` com `{"username", "password"}` e header
   `X-CSRFToken: <cookie csrftoken>`. Responde como `GET /api/v1/me/` e grava `sessionid`.
   O Django gira o `csrftoken` no login: leia o cookie de novo antes do próximo POST.
3. Todas as chamadas com `credentials: "same-origin"`; em POST/PUT/PATCH/DELETE envie
   `X-CSRFToken`. Sem ele: `403 {"detail": "CSRF Failed: ..."}` (no login, sem CSRF, o
   Django devolve `403` em HTML: chame `/auth/csrf/` antes).
4. `POST /api/v1/auth/logout/` → `204`.
5. Sem sessão, as rotas respondem `401 {"detail": "As credenciais de autenticação não foram fornecidas."}`: mostre o login.

Regras de acesso:

- **Sessão (front):** vale o papel exigido por cada rota (tabela abaixo), igual às telas.
  O front **não** precisa do papel Desenvolvedor.
- **Token (`Authorization: Token <chave>`):** só funciona para usuários com o papel
  Desenvolvedor; sem ele, `403` em qualquer rota. Depois disso, valem os mesmos papéis.
- `POST /api/v1/inbound/messages/` exige Desenvolvedor sempre (é rota de integração).

Papéis (`roles` em `/api/v1/me/`): `seller` (Vendedor), `supervisor`, `configurator`,
`developer`. Todo usuário novo vira Vendedor. Superusuário tem todos. Use `roles` para
esconder menus e botões; o backend devolve `403` de qualquer forma.

Erro de permissão: `403 {"detail": "Seu usuário não tem o papel necessário para esta operação."}`

**Escopo dos negócios:** quem tem `supervisor`, `configurator` ou `developer` (ou é
superusuário) vê todos os negócios. O vendedor puro (só `seller`, ou sem papel) vê só os
negócios em que é o responsável (`owner`). Integrações por token seguem o usuário do token;
como o token exige Desenvolvedor, elas veem tudo. Isso vale para lista, detalhe, ações, anotações, linha do tempo
e ações. O detalhe de um negócio de outro responsável dá **404**, assim o front não
confirma que ele existe. Detalhes em "Negócios".

## 4. Convenções

- Base: `/api/v1/`. JSON em tudo, exceto upload de foto (multipart) e CSV.
- Listas paginadas: `{"count", "next", "previous", "results": [...]}`, 50 por página;
  em `/deals/` e `/reports/deals/` dá para pedir até 500 com `?page_size=`.
- Valores monetários são strings decimais (`"1500.00"`). Datas/horas em ISO 8601 (UTC).
- Erros de validação: `400` com `{"campo": ["mensagem"]}` ou `{"detail": "mensagem"}`.
  Conflitos (excluir etapa/funil em uso): `409 {"detail": "..."}`.
- Documentação interativa e schema OpenAPI: `/api/docs/` e `/api/schema/` (porta do Django).
- Mensagens de erro (`detail` e erros por campo) vêm no idioma do `Accept-Language`
  (seção 4.1). Telefone segue o contrato da seção 4.2.

### 4.1 Idioma das mensagens (`Accept-Language`)

Mande o idioma da interface em toda requisição: `Accept-Language: pt-BR`, `en` ou `es`.
Variantes regionais caem no idioma base (`en-US` → `en`, `es-AR` → `es`). Qualquer
outro idioma, ou header ausente, devolve **pt-BR**. Vale para mensagens do CRM e do
Django/DRF (campo obrigatório, e-mail inválido, senha fraca, não autenticado...).
Nomes cadastrados pelo usuário (etapa, rótulo do campo) não são traduzidos.

| Situação | pt-BR | en | es |
|---|---|---|---|
| campo obrigatório (por campo, inclusive `form_data`) | Este campo é obrigatório. | This field is required. | Este campo es requerido. |
| senha atual incorreta (`current_password`) | Senha atual incorreta. | Current password is incorrect. | La contraseña actual es incorrecta. |
| login inválido (`detail`) | Usuário ou senha inválidos. | Invalid username or password. | Usuario o contraseña no válidos. |
| sem o papel (403) | Seu usuário não tem o papel necessário para esta operação. | Your user does not have the role required for this operation. | Su usuario no tiene el rol necesario para esta operación. |
| token sem Desenvolvedor (403) | Token de API só é aceito para usuários com o papel Desenvolvedor. | API tokens are only accepted for users with the Developer role. | El token de API solo se acepta para usuarios con el rol Desarrollador. |
| CSRF (403, também no login) | Falha na verificação CSRF. Recarregue a página e tente de novo. | CSRF verification failed. Reload the page and try again. | Falló la verificación CSRF. Recargue la página e inténtelo de nuevo. |
| não autenticado (401) | As credenciais de autenticação não foram fornecidas. | Authentication credentials were not provided. | Las credenciales de autenticación no se proveyeron. |
| etapa não permite ganho | A etapa "Novo" não permite marcar ganho. | The stage "Novo" does not allow marking the deal as won. | La etapa "Novo" no permite marcar el negocio como ganado. |
| etapa não permite perda | A etapa "Novo" não permite marcar perda. | The stage "Novo" does not allow marking the deal as lost. | La etapa "Novo" no permite marcar el negocio como perdido. |
| mover/ganhar sem o formulário | Preencha o formulário do funil. Cidade: Este campo é obrigatório. | Fill in the pipeline form. Cidade: This field is required. | Complete el formulario del embudo. Cidade: Este campo es requerido. |
| 409 etapa com negócios | A etapa "Novo" tem 3 negócio(s); mova-os antes de excluir. | The stage "Novo" has 3 deal(s); move them before deleting. | La etapa "Novo" tiene 3 negocio(s); muévalos antes de eliminarla. |
| 409 funil com negócios | O funil tem negócios; mova ou exclua os negócios antes. | The pipeline has deals; move or delete them first. | El embudo tiene negocios; muévalos o elimínelos antes. |
| telefone inválido | Use o formato E.164, ex.: +5511999990000. | Use the E.164 format, e.g. +5511999990000. | Use el formato E.164, p. ej.: +5511999990000. |
| e-mail inválido | Insira um endereço de email válido. | Enter a valid email address. | Introduzca una dirección de correo electrónico válida. |
| foto que não é JPEG/PNG/WebP | Use uma imagem JPEG, PNG ou WebP. | Use a JPEG, PNG or WebP image. | Use una imagen JPEG, PNG o WebP. |
| foto grande demais | A foto pode ter no máximo 2 MB. | The photo can be at most 2 MB. | La foto puede tener como máximo 2 MB. |

```jsonc
// POST /api/v1/deals/ {"title": "X", "stage": 1}  (campo obrigatório "cidade_da_instalacao" vazio) → 400
// Accept-Language: pt-BR
{"form_data": {"cidade_da_instalacao": ["Este campo é obrigatório."]}}
// Accept-Language: en
{"form_data": {"cidade_da_instalacao": ["This field is required."]}}
// Accept-Language: es
{"form_data": {"cidade_da_instalacao": ["Este campo es requerido."]}}
```

Mostre a mensagem como veio. Para lógica, use o status HTTP e o nome do campo, não o texto.

### 4.2 Telefone

Formato aceito: **E.164 com `+` e DDI**, 8 a 15 dígitos, sem zero logo após o `+`
(regex `^\+[1-9]\d{7,14}$`, em `crm/phone.py`). Vale para `deals.phone`, `contacts.phone`
e `from` do inbound. Antes de validar, o backend remove tudo que não é dígito e põe um `+`
na frente; a resposta sempre traz o número normalizado. Em `deals.phone` e
`contacts.phone` o campo é opcional (vazio vira `""`); em contatos ele também é único.

| Enviado | Resultado |
|---|---|
| `+5511999990000` | ok → `+5511999990000` |
| `+55 (11) 99999-0000` | ok → `+5511999990000` |
| `5511999990000` (sem `+`) | ok → `+5511999990000` (o backend entende que já vem com DDI) |
| `+1 415 555 2671` | ok → `+14155552671` |
| `11999990000` (sem DDI) | **aceito, mas errado** → `+11999990000` (vira DDI 1). O front deve sempre mandar o DDI |
| `011999990000` | 400 (zero depois do `+`) |
| `123`, `+55119` | 400 (poucos dígitos) |
| `""` ou só letras (`abc`) | aceito como vazio (`""`) |

```jsonc
// POST /api/v1/deals/ {"title": "X", "stage": 1, "phone": "123"}  → 400
{"phone": ["Use o formato E.164, ex.: +5511999990000."]}          // pt-BR
{"phone": ["Use the E.164 format, e.g. +5511999990000."]}         // en
{"phone": ["Use el formato E.164, p. ej.: +5511999990000."]}      // es
```

Sugestão para o front: um campo com DDI (padrão +55) que monta `+<DDI><número só com dígitos>`.

## 5. Endpoints

Legenda de papel: **logado** = qualquer usuário autenticado; **V** = Vendedor;
**S** = Supervisor; **C** = Configurador; **D** = Desenvolvedor.

### Documentação da API

| Rota | O que é | Login |
|---|---|---|
| `/api/docs/` | Swagger UI (drf-spectacular) | **público**: 200 sem cookie e sem token |
| `/api/schema/` | OpenAPI 3 (`application/vnd.oai.openapi`, YAML; `?format=json` para JSON) | **público**: 200 sem cookie e sem token |

- Não há Redoc. O front pega o caminho em `GET /config/` (`api_docs_url`) em vez de fixar.
- Pelo proxy do front (`:5180/api/docs/`) funciona igual: a página busca o schema em
  `/api/schema/` (caminho na mesma origem, também repassado pelo proxy).
- Os arquivos do Swagger UI (JS/CSS) vêm do CDN jsDelivr (`swagger-ui-dist@latest`):
  sem internet, a página abre em branco.
- Os endpoints listados exigem login normalmente. No "Try it out", com sessão aberta
  no mesmo domínio, as chamadas usam o cookie (escritas exigem CSRF); integrações usam
  `Authorization: Token ...` em "Authorize".

### Conta e perfil

| Método | Rota | Papel | Uso |
|---|---|---|---|
| GET | `/config/` | público | marca do app (nome, logo, cor, moeda, idioma, rodapé do login), `public_leads_enabled`, `stale_days`, `api_docs_url` |
| GET | `/auth/csrf/` | público | cookie `csrftoken` |
| POST | `/auth/login/` | público | login por sessão |
| POST | `/auth/logout/` | público | logout |
| GET | `/me/` | logado | usuário, foto, papéis, `tour_seen` e `supervisor` |
| PATCH | `/me/` | logado | `first_name`, `last_name`, `tour_seen` |
| POST | `/me/avatar/` | logado | foto (multipart, campo `avatar`) |
| DELETE | `/me/avatar/` | logado | remove a foto |
| POST | `/me/email/` | logado | troca e-mail (pede senha atual) |
| POST | `/me/password/` | logado | troca senha (pede senha atual; continua logado) |
| GET/POST/DELETE | `/me/token/` | D | ver se existe (sem a chave) / gerar (invalida o anterior; única resposta com a chave) / revogar |
| GET | `/users/`, `/users/{id}/` | logado | usuários ativos (campo responsável), com `supervisor` |
| PATCH | `/users/{id}/` | C | `{"supervisor": id \| null}` (só esse campo; PUT dá 405) |
| GET/POST | `/me/saved-views/` | logado | filtros salvos do próprio usuário (`?scope=board\|report`) |
| PATCH/DELETE | `/me/saved-views/{id}/` | logado | edita / apaga (de outra pessoa → 404) |

```jsonc
// GET /api/v1/me/  → 200
{
  "id": 1, "username": "demo", "first_name": "Lucas", "last_name": "", "name": "Lucas",
  "email": "demo@exemplo.com", "avatar": "/media/avatars/1-3f2a9c.png", "is_superuser": true,
  "roles": {"seller": true, "supervisor": true, "configurator": true, "developer": true},
  "tour_seen": false,
  "supervisor": {"id": 3, "name": "Carla"}   // ou null
}

// PATCH /api/v1/me/ {"tour_seen": true}  → 200 (mesmo corpo de GET /me/, com "tour_seen": true)
// tour_seen: false para usuário novo; fica salvo no perfil do usuário (vale em qualquer navegador).
// PATCH /api/v1/me/ {"tour_seen": "talvez"}  → 400
{"tour_seen": ["Deve ser um valor booleano válido."]}   // en: "Must be a valid boolean." · es: "Debe ser un booleano válido."

// GET /api/v1/config/  → 200, sem login e sem cookie (chame antes da tela de login)
{
  "app_name": "simple-crm",
  "logo_url": null,
  "brand_color": "#4F46E5",
  "currency": "BRL",
  "default_locale": "pt-BR",
  "login_footer": "",
  "public_leads_enabled": false,
  "stale_days": 14,
  "api_docs_url": "/api/docs/"
}
// public_leads_enabled: PUBLIC_LEADS_ENABLED do .env (padrão false). Desligado, os
// endpoints /public/... respondem 403 (veja "Campanhas e captura pública").
// stale_days: CRM_STALE_DAYS do .env (padrão 14, mínimo 1). O front marca como "parado" o
// negócio aberto com updated_at mais antigo que isso (o cálculo fica no front).
// api_docs_url: caminho do Swagger UI na mesma origem. Abra em nova aba (ex.:
// window.open(api_docs_url, "_blank")). Funciona direto no Django (:8100) e pelo proxy do
// front (:5180), que já repassa /api/. Veja "Documentação da API" logo abaixo.
// Valores vêm das variáveis BRAND_* do .env (veja .env.example). logo_url null = use o
// logo padrão do front; brand_color é sempre hex válido e currency sempre ISO 4217
// (valor inválido no .env volta para o padrão). default_locale é a sugestão de idioma
// para quem ainda não escolheu; o idioma das mensagens segue o Accept-Language.
// No futuro (SaaS), a mesma rota passa a responder a marca do cliente, sem mudar o formato.

// POST /api/v1/auth/login/ {"username": "demo", "password": "errada"}  → 400
{"detail": "Usuário ou senha inválidos."}

// POST /api/v1/me/email/ {"email": "novo@exemplo.com", "current_password": "x"}  → 400
{"current_password": ["Senha atual incorreta."]}
// sucesso → 200 com o mesmo corpo de GET /me/ (já com o e-mail novo)

// POST /api/v1/me/password/ {"current_password": "...", "new_password": "123"}  → 400
{"new_password": ["Esta senha é muito curta. Ela precisa conter pelo menos 8 caracteres.", "Esta senha é muito comum.", "Esta senha é inteiramente numérica."]}
// sucesso → 204 (a sessão continua válida)

// POST /api/v1/me/avatar/ (multipart, avatar=arquivo.gif)  → 400
{"avatar": ["A extensão de arquivo “gif” não é permitida. As extensões válidas são: jpg, jpeg, png, webp ."]}
// arquivo que não é imagem JPEG/PNG/WebP de verdade: {"avatar": ["Use uma imagem JPEG, PNG ou WebP."]}
// acima de AVATAR_MAX_MB (padrão 2): {"avatar": ["A foto pode ter no máximo 2 MB."]}
// sucesso → 200 com o mesmo corpo de GET /me/ (avatar = URL em /media/...)

// DELETE /api/v1/me/avatar/  → 200 com o mesmo corpo de GET /me/, com "avatar": null
// (também 200 se não havia foto)

// GET /api/v1/me/token/  → 200, sem token
{"exists": false, "last4": null, "created": null}

// GET /api/v1/me/token/  → 200, com token (a chave completa nunca volta no GET)
{"exists": true, "last4": "9f3a", "created": "2026-11-21T16:30:12.345678-03:00"}

// POST /api/v1/me/token/  → 201 (gera ou regenera; o anterior para de funcionar na hora)
{"key": "<40 caracteres hex>", "last4": "9f3a", "created": "2026-11-21T16:30:12.345678-03:00"}
// Mostre a chave só nesta resposta ("copie agora, ela não aparece de novo").
// DELETE /api/v1/me/token/  → 204 sem corpo (revoga; GET seguinte volta exists: false)

// GET /api/v1/users/  → 200
{"count": 2, "next": null, "previous": null,
 "results": [{"id": 1, "username": "demo", "name": "Lucas", "avatar": null, "supervisor": null},
             {"id": 7, "username": "ana", "name": "Ana", "avatar": null, "supervisor": {"id": 3, "name": "Carla"}}]}

// PATCH /api/v1/users/7/ {"supervisor": 3}  → 200 com o usuário no formato acima (papel C)
// {"supervisor": null} remove. Vendedor/Supervisor sem papel C → 403.
// PATCH /api/v1/users/7/ {"supervisor": 7}  → 400
{"supervisor": ["Um usuário não pode ser supervisor de si mesmo."]}
// en: "A user cannot be their own supervisor." · es: "Un usuario no puede ser supervisor de sí mismo."
// ciclo (o escolhido está abaixo deste usuário, em qualquer nível) → 400
{"supervisor": ["Esse supervisor está abaixo deste usuário na equipe (ciclo)."]}
// en: "That supervisor is below this user in the team (cycle)." · es: "Ese supervisor está por debajo de este usuario en el equipo (ciclo)."
// Supervisor é só organização (filtro team no relatório e no painel). Não muda papéis nem
// o que cada um vê: as regras de permissão continuam as mesmas. Se o supervisor for
// desativado/apagado, o campo volta a null.

// GET /api/v1/me/saved-views/  → 200 (lista sem paginação; ordem: scope, position, id)
[{"id": 4, "name": "Quentes", "scope": "board", "query": "pipeline=1&tag=quente", "position": 0},
 {"id": 5, "name": "Ganhos do mês", "scope": "report", "query": "status=won&date_field=closed&date_from=2026-11-01", "position": 0}]
// POST /api/v1/me/saved-views/ {"name": "Quentes", "scope": "board", "query": "?pipeline=1&tag=quente", "position": 0}
// → 201 com o objeto (o "?" do começo é removido). scope: board | report (outro → 400:
//   "\"grid\" não é um escolha válida."). query: até 2000 caracteres, guardada como veio.
// PATCH /api/v1/me/saved-views/4/ {"position": 2}  → 200 · DELETE → 204
// Cada usuário só enxerga os próprios; id de outra pessoa → 404.
```

### Funis, etapas, formulário do funil, tags e origens

Leitura: **logado**. Escrita: **C**.

| Método | Rota | Uso |
|---|---|---|
| GET/POST | `/pipelines/` | lista (com `stages` e `form_fields`) / cria `{"name"}` |
| GET/PATCH/DELETE | `/pipelines/{id}/` | `DELETE` com negócios → `409` |
| GET/POST | `/stages/?pipeline={id}` | etapas / cria |
| PATCH/DELETE | `/stages/{id}/` | `name`, `order`, `color`, `allows_won`, `allows_lost`; `DELETE` com negócios → `409` |
| GET/POST | `/form-fields/?pipeline={id}` | campos do formulário do funil |
| PATCH/DELETE | `/form-fields/{id}/` | `label`, `type`, `options`, `required`, `order` (o funil não muda) |
| GET/POST | `/tags/` | `{"name", "color"}` |
| PATCH/DELETE | `/tags/{id}/` | |
| GET/POST | `/sources/` | origens `{"name"}` |
| PATCH/DELETE | `/sources/{id}/` | |

Ganho e perda **não são etapas**: cada etapa diz se permite ganhar (`allows_won`) e/ou
perder (`allows_lost`). Para reordenar, mande `PATCH` com o novo `order` de cada item.

```jsonc
// GET /api/v1/pipelines/1/  → 200
{
  "id": 1, "name": "Vendas", "created_at": "2026-11-20T12:00:00Z",
  "stages": [
    {"id": 1, "pipeline": 1, "name": "Novo", "order": 0, "color": "#64748b", "allows_won": false, "allows_lost": true},
    {"id": 4, "pipeline": 1, "name": "Fechamento", "order": 3, "color": "#16a34a", "allows_won": true, "allows_lost": true}
  ],
  "form_fields": [
    {"id": 1, "pipeline": 1, "key": "plano", "label": "Plano de interesse", "type": "select",
     "options": ["100 mega", "300 mega"], "required": true, "order": 0}
  ]
}

// POST /api/v1/form-fields/
{"pipeline": 1, "label": "Data de instalação", "type": "date", "required": false}
// → 201; "key" é gerada do rótulo ("data_de_instalacao") e nunca muda.
// type: text | number | date | select | bool. "options" (lista) só para select:
{"options": ["Informe ao menos uma opção para o tipo seleção."]}   // 400 se vazio

// DELETE /api/v1/stages/2/  → 409
{"detail": "A etapa \"Contato\" tem 3 negócio(s); mova-os antes de excluir."}
```

### Negócios (kanban e modal)

Leitura: **logado**. Escrita e ações: **V**.

**Escopo:** sem os papéis **S**, **C** ou **D** (vendedor puro), `/deals/` lista só os
negócios em que o usuário é o `owner`. Negócios sem responsável ficam visíveis só para
**S**/**C**/**D**. Qualquer rota
`/deals/{id}/...` de um negócio de outro responsável (detalhe, PATCH/PUT/DELETE, `move`,
`win`, `lose`, `reopen`, `notes`) dá **404** `{"detail": "Não encontrado."}`, o mesmo de um
id inexistente. Em `/activities/`, as atividades de negócios de outros somem da lista.
`POST /activities/` com `deal` de outro dá 400 (`{"deal": ["Pk inválido \"7\" - objeto não existe."]}`).
Contatos (`/contacts/`) continuam compartilhados.

**Filtro de responsável:** `/deals/` **não** tem parâmetro `owner`, então `?owner=` é
ignorado. Para o vendedor puro, a lista vem sempre só com os negócios do próprio usuário,
com ou sem o parâmetro, e nada vaza. Sugestão para o front: esconder o filtro/agrupamento
por responsável quando `roles` não tiver `supervisor`, `configurator` nem `developer`.
Para os demais, filtre por responsável no cliente pelo campo `owner`. O relatório também não tem filtro `owner`; ele tem `team`.

**Responsável (`owner`) ao criar/editar:**
- Quem tem papel **S**, **C** ou **D** escolhe qualquer responsável (ou `null`). O **D**
  entra porque vê tudo e as integrações criam negócios para outras pessoas.
- O vendedor puro só pode ser ele mesmo:
  - `owner` ausente ou `null` na criação → o próprio usuário;
  - `owner` igual ao próprio id → ok;
  - outro id, ou `null` numa edição → **400**
    `{"owner": ["Você só pode atribuir negócios a si mesmo."]}`
    (en: "You can only assign deals to yourself." · es: "Solo puedes asignarte negocios a ti mismo.").
  - Sugestão: para o vendedor puro, mostre o select de responsável travado no próprio usuário.
- Quando **S**/**C**/**D** transfere um negócio, ele some para o vendedor anterior (próximo GET → 404).

| Método | Rota | Uso |
|---|---|---|
| GET | `/deals/` | filtros: `pipeline`, `stage`, `status` (`open`/`won`/`lost`), `tag`, `source`, `contact`, `campaign` (código), `search`, `page_size` |
| POST | `/deals/` | cria (responsável = usuário logado se `owner` vier vazio; vendedor puro: só ele mesmo) |
| GET/PATCH/PUT/DELETE | `/deals/{id}/` | detalhe / edição |
| POST | `/deals/{id}/move/` | `{"stage": id}` (arrastar no kanban) |
| POST | `/deals/{id}/win/` | marca ganho (a etapa precisa permitir) |
| POST | `/deals/{id}/lose/` | `{"reason": "..."}` (obrigatório; a etapa precisa permitir) |
| POST | `/deals/{id}/reopen/` | volta para em andamento |
| GET | `/deals/{id}/notes/` | anotações do negócio (mais novas primeiro) |
| POST | `/deals/{id}/notes/` | `{"text": "..."}` cria anotação (**V**) |
| DELETE | `/deals/{id}/notes/{note_id}/` | apaga: só o autor ou papel **S** |
| GET | `/activities/?deal={id}` | linha do tempo (mais recentes primeiro) |
| POST | `/activities/` | nota: `{"deal": id, "kind": "note", "text": "..."}` |
| GET/POST/PATCH | `/contacts/` | contatos (`search`, `tag`, `phone`) |

Kanban: `GET /deals/?pipeline=1&status=open&page_size=500` e agrupe por `stage`.

No banco demo, o funil **Vendas** tem o campo obrigatório **Cidade da instalação**
(`cidade_da_instalacao`, texto). Negócios antigos não têm essa resposta, então mover,
ganhar ou salvar sem preencher dá `400`: dá para testar o bloqueio de verdade.

```jsonc
// GET /api/v1/deals/12/  → 200
{
  "id": 12, "title": "Internet 300 mega - Maria", "contact": 5, "contact_name": "Maria Souza",
  "pipeline": 1, "stage": 3, "status": "open", "closed_at": null, "lost_reason": "",
  "source": "Instagram", "phone": "+5517999990000", "email": "maria@exemplo.com",
  "value": "1200.00", "recurring_value": "99.90",
  "owner": 1, "owner_name": "Lucas", "owner_avatar": "/media/avatars/1-3f2a9c.png",
  "tags": ["quente"], "form_data": {"plano": "300 mega"},
  "campaign": {"id": 2, "code": "black-friday", "name": "Black Friday"},   // ou null
  "duplicate_contact": false,
  "created_at": "2026-11-21T13:10:00Z", "updated_at": "2026-11-21T13:20:00Z"
}
// campaign: escreva o código ({"campaign": "black-friday"}, sem diferenciar maiúsculas) ou
// null; leia o objeto. Código que não existe → 400 {"campaign": ["Objeto com code=x não existe."]}.
// No modal dá para ligar qualquer campanha (inclusive inativa/esgotada): é correção de
// atribuição; as regras de validade/limite valem só para a captura pública.
// duplicate_contact (só leitura): true quando OUTRO contato tem o mesmo telefone E.164 ou o
// mesmo e-mail (sem diferenciar maiúsculas), ignorando vazios. Vem em /deals/ (kanban),
// no detalhe, nas respostas de criar/editar e no /reports/deals/. Como o telefone do contato
// é único no banco, na prática o alerta vem do e-mail.

// POST /api/v1/deals/
{"title": "Novo lead", "stage": 1, "source": "Site", "phone": "+5517999990000",
 "value": "0", "recurring_value": "99.90", "tags": ["site"], "form_data": {"plano": "100 mega"}}
// "source" e "tags" são nomes; nomes novos são criados na hora.
// "status", "closed_at", "lost_reason" e "pipeline" são só leitura (use as ações).

// Formulário do funil com campo obrigatório vazio → 400
{"form_data": {"plano": ["Este campo é obrigatório."]}}
// Telefone fora do E.164 → 400
{"phone": ["Use o formato E.164, ex.: +5511999990000."]}

// POST /api/v1/deals/12/move/ {"stage": 4} com formulário incompleto → 400
{"detail": "Preencha o formulário do funil. Plano de interesse: Este campo é obrigatório."}

// POST /api/v1/deals/12/win/ numa etapa sem ganho → 400
{"detail": "A etapa \"Contato\" não permite marcar ganho."}
// POST /api/v1/deals/12/lose/ {}  → 400
{"reason": ["Este campo é obrigatório."]}
// POST /api/v1/deals/12/reopen/ em negócio aberto → 400
{"detail": "O negócio já está em andamento."}

// GET /api/v1/deals/12/notes/  → 200 (lista, sem paginação)
[{"id": 41, "text": "Ligar amanhã às 10h", "author": {"id": 1, "name": "Lucas", "avatar": "/media/avatars/1-3f2a9c.png"},
  "created_at": "2026-11-21T19:40:00-03:00"}]
// POST /api/v1/deals/12/notes/ {"text": "Ligar amanhã às 10h"}  → 201 com o objeto acima
// texto vazio → 400 {"text": ["Este campo não pode estar em branco."]}; até 5000 caracteres.
// DELETE /api/v1/deals/12/notes/41/  → 204. Quem vê o negócio mas não é o autor nem tem papel S → 403
{"detail": "Só o autor ou um supervisor pode apagar esta anotação."}
// en: "Only the author or a supervisor can delete this note." · es: "Solo el autor o un supervisor puede borrar esta nota."
// Nota inexistente, de outro negócio ou que não é nota → 404.
// Reaproveita o model Activity (kind "note"): a mesma nota aparece em /activities/?deal=12.
// Ler: logado; criar: Vendedor (como as demais escritas em negócio). Negócio de outro
// responsável (vendedor puro) → 404 em GET/POST/DELETE.

// GET /api/v1/activities/?deal=12  → 200 (kind: note | stage_change | status_change | message_in | message_out)
{"count": 2, "next": null, "previous": null, "results": [
  {"id": 30, "contact": 5, "deal": 12, "kind": "status_change", "text": "Marcado como ganho",
   "payload": {}, "channel": "", "external_id": "", "author": 1, "author_name": "Lucas",
   "created_at": "2026-11-21T13:30:00Z"}
]}
```

### Relatórios

| Método | Rota | Papel | Uso |
|---|---|---|---|
| GET | `/reports/deals/` | S | lista paginada + totais |
| GET | `/deals/export/` | S | CSV (UTF-8 com BOM, `;`, cabeçalhos em pt-BR) |

Filtros: `status`, `pipeline`, `stage`, `tag` (nome),
`source` (id ou nome), `date_field` (`created` ou `closed`), `date_from`, `date_to`
(`AAAA-MM-DD`, inclusive), `campaign` (código), `team` (id do supervisor), `page`, `page_size`.

`team=<id>`: negócios cujo responsável é o próprio supervisor **ou** tem ele como supervisor
direto (um nível; quem está abaixo de um subordinado não entra). Vale também no
`/deals/export/` e no `/dashboard/`. O relatório continua exigindo o papel **S** e mostrando
tudo; `team` só filtra.

Exportar só os selecionados: `/deals/export/?ids=1,2,3` (combina com os filtros e o
`ordering`; ids que não existem ou não batem com os filtros somem do CSV; `ids=` vazio =
sem seleção). Formato inválido → 400:
`{"ids": ["Use IDs numéricos separados por vírgula, ex.: 1,2,3."]}`
(en: "Use numeric IDs separated by commas, e.g. 1,2,3." · es: "Usa IDs numéricos separados por comas, p. ej.: 1,2,3.").

Ordenação (`ordering`, vale para `/reports/deals/` e `/deals/export/`): **um** campo, com
`-` na frente para decrescente. Campos aceitos, exatamente:
`title`, `value`, `recurring_value`, `created_at`, `closed_at`, `status`, `updated_at`.
Sem o parâmetro (ou vazio) o padrão é `-created_at` (mais novos primeiro). Empates saem
pelo `id` no mesmo sentido; em `closed_at`, negócios abertos (sem data) ficam sempre no fim.
`status` ordena pelo valor bruto (`lost` < `open` < `won`). Não aceita lista
(`title,value`), maiúsculas nem outros campos. O CSV sai na mesma ordem.

```jsonc
// GET /api/v1/reports/deals/?status=won&date_field=closed&date_from=2026-11-01  → 200
{
  "count": 8, "next": null, "previous": null,
  "results": [ /* negócios no mesmo formato de /deals/ */ ],
  "totals": {"value": "9600.00", "recurring_value": "799.20"},
  "filters": {"status": "won", "pipeline": "", "stage": "", "tag": "", "source": "",
              "date_field": "closed", "date_from": "2026-11-01", "date_to": "", "team": "", "campaign": ""}
}
```

```jsonc
// GET /api/v1/reports/deals/?ordering=-value         → maior valor primeiro
// GET /api/v1/reports/deals/?status=won&ordering=closed_at  → ganhos, fechados há mais tempo primeiro
// GET /api/v1/deals/export/?tag=quente&ordering=title  → CSV em ordem alfabética
// GET /api/v1/reports/deals/?ordering=pipeline  → 400 (mesmo erro no /deals/export/)
{"ordering": ["Ordenação inválida: “pipeline”. Use um destes campos (com “-” na frente para decrescente): title, value, recurring_value, created_at, closed_at, status, updated_at."]}
// en: "Invalid ordering: “pipeline”. Use one of these fields (with “-” in front for descending): ..."
// es: "Orden no válido: “pipeline”. Usa uno de estos campos (con “-” delante para descendente): ..."
```

Para baixar o CSV, abra `/api/v1/deals/export/?<mesmos filtros>&ordering=<campo>` (link
normal; a sessão vai no cookie).

### Painel (dashboard)

`GET /dashboard/` — papel **S** (a mesma regra do relatório: Supervisor vê tudo; Vendedor
recebe 403). O relatório, o CSV e o painel continuam só para **S**, que vê tudo.

Parâmetros: `from`, `to` (`AAAA-MM-DD`, inclusivos, fuso do servidor
`America/Sao_Paulo`), `pipeline` (id), `team` (id do supervisor, mesma regra do relatório).
Sem `from`/`to`: últimos 30 dias até hoje (inclusive). Só `to`: 30 dias até ele. Só `from`:
de `from` até hoje. Máximo 3660 dias.

- **Período anterior**: mesmo número de dias, terminando no dia anterior a `from`.
- **KPIs** (`current` / `previous`):
  - `new_deals`: negócios criados no período (`created_at`).
  - `won_deals` / `won_value`: negócios com status ganho e `closed_at` no período (soma de `value`).
  - `new_recurring`: soma de `recurring_value` desses ganhos.
  - `conversion_rate`: **percentual** = `ganhos / (ganhos + perdidos) × 100`, contando os
    negócios com `closed_at` no período, 2 casas (`"66.67"`); `"0.00"` quando não houve fechamento.
  - Contadores são inteiros; valores e taxa são strings decimais.
- **Série**: `granularity` = `"day"` até 92 dias; acima disso `"week"` (blocos de 7 dias a
  partir de `from`; `date` = início do bloco; o último pode ser menor). `previous_series`
  tem o mesmo tamanho e casa por índice.
- **Quebras** (ordenadas por `won_value` desc, depois `deals` desc): `deals` = criados no
  período; `won`/`won_value` = ganhos no período. `by_owner` e `by_source` incluem a linha
  `id: null` ("Sem responsável" / "Sem origem", traduzidos). `by_campaign` lista só
  campanhas com negócios ou visitas no período e traz `code`, `visits` (visitas únicas no
  período) e `leads` (dos negócios criados no período, os que vieram da captura pública).
  `visits` é da campanha inteira: não filtra por `pipeline`/`team`.

```jsonc
// GET /api/v1/dashboard/?from=2026-11-01&to=2026-11-10&pipeline=1  → 200
{
  "period": {"from": "2026-11-01", "to": "2026-11-10", "days": 10},
  "previous_period": {"from": "2026-10-22", "to": "2026-10-31"},
  "granularity": "day",
  "filters": {"pipeline": 1, "team": null},
  "kpis": {
    "new_deals": {"current": 3, "previous": 3},
    "won_deals": {"current": 2, "previous": 1},
    "won_value": {"current": "150.50", "previous": "30.00"},
    "new_recurring": {"current": "15.00", "previous": "0.00"},
    "conversion_rate": {"current": "66.67", "previous": "33.33"}
  },
  "series": [
    {"date": "2026-11-01", "new_deals": 2, "won_deals": 0, "won_value": "0.00"},
    {"date": "2026-11-02", "new_deals": 1, "won_deals": 0, "won_value": "0.00"}
    /* ... um ponto por dia (ou semana) ... */
  ],
  "previous_series": [ /* mesmo tamanho, a partir de 2026-10-22 */ ],
  "by_owner": [
    {"id": 7, "name": "Ana", "deals": 2, "won": 1, "won_value": "100.00"},
    {"id": null, "name": "Sem responsável", "deals": 1, "won": 1, "won_value": "50.50"}
  ],
  "by_source": [
    {"id": 1, "name": "Instagram", "deals": 2, "won": 1, "won_value": "100.00"},
    {"id": null, "name": "Sem origem", "deals": 1, "won": 1, "won_value": "50.50"}
  ],
  "by_campaign": [
    {"id": 2, "name": "Black Friday", "code": "black-friday", "deals": 2, "won": 1,
     "won_value": "100.00", "visits": 140, "leads": 2}
  ]
}

// Erros → 400 (traduzidos)
{"from": ["Use a data no formato AAAA-MM-DD."]}      // en: "Use the YYYY-MM-DD date format." · es: "Usa la fecha en formato AAAA-MM-DD."
{"to": ["A data final não pode ser antes da inicial."]}  // en: "The end date cannot be before the start date." · es: "La fecha final no puede ser anterior a la inicial."
{"pipeline": ["Informe um ID numérico."], "team": ["Informe um ID numérico."]}  // en: "Enter a numeric ID." · es: "Indica un ID numérico."
{"from": ["O período pode ter no máximo 3660 dias."]}
```

### Campanhas e captura pública

Código de campanha = **atribuição** (de onde veio o lead). Não tem desconto nem checkout.

| Método | Rota | Papel | Uso |
|---|---|---|---|
| GET | `/campaigns/`, `/campaigns/{id}/` | logado | lista/detalhe com contadores (para o select do modal) |
| POST/PATCH/PUT/DELETE | `/campaigns/`, `/campaigns/{id}/` | C | cadastro (como funis, tags e origens) |
| POST | `/public/campaigns/{code}/visit/` | público | conta uma visita da landing page |
| POST | `/public/leads/` | público | formulário de lead da landing page |

Campos: `code` (normalizado: minúsculas, números e hífens, ex. `"  Natal 2026 "` → `natal-2026`;
único), `name`, `description`, `owner` (id do usuário que recebe os leads, opcional),
`source` (id da origem, opcional), `valid_from` / `valid_until` (datas inclusivas, opcionais),
`max_uses` (limite de leads pela captura pública; null = ilimitado), `active` (padrão true),
`created_at`. Só leitura: `visits` (visitas únicas, IP+dia), `leads` (negócios criados
pela captura pública), `won` (negócios ganhos com a campanha, por qualquer caminho).
Os contadores vêm anotados na consulta (sem N+1).

```jsonc
// GET /api/v1/campaigns/  → 200 (paginado)
{"count": 1, "next": null, "previous": null, "results": [
  {"id": 2, "code": "black-friday", "name": "Black Friday", "description": "",
   "owner": 7, "source": 1, "valid_from": "2026-11-20", "valid_until": "2026-11-30",
   "max_uses": 500, "active": true, "created_at": "2026-11-21T19:00:00-03:00",
   "visits": 140, "leads": 12, "won": 3}
]}
// POST /api/v1/campaigns/ {"code": "Black-Friday", "name": "x"} com código já usado → 400
{"code": ["Já existe uma campanha com este código."]}   // en: "A campaign with this code already exists." · es: "Ya existe una campaña con este código."
{"code": ["Use letras, números ou hífens no código."]}  // ex.: "!!!" · en: "Use letters, numbers or hyphens in the code." · es: "Usa letras, números o guiones en el código."
{"valid_until": ["A data final não pode ser antes da inicial."]}
```

**Endpoints públicos** (sem login, sem cookie, sem CSRF):

- Só funcionam com `PUBLIC_LEADS_ENABLED=1` no `.env` (padrão desligado; o front sabe por
  `public_leads_enabled` no `/config/`). Desligado → **403**
  `{"detail": "A captura pública de leads está desativada."}` (en: "Public lead capture is
  disabled." · es: "La captura pública de leads está desactivada.").
- Limite por IP (`AnonRateThrottle`, `PUBLIC_THROTTLE_RATE`, padrão `20/min`, somando os dois
  endpoints) → **429** `{"detail": "Pedido foi limitado. Disponível em 42 segundos."}`
  (en: "Request was throttled. Expected available in 42 seconds."), com header `Retry-After`.
- IP: por padrão o da conexão (`API_NUM_PROXIES=0`). Atrás do nginx do front ou de outro
  proxy, use `API_NUM_PROXIES=1` para pegar o IP real do `X-Forwarded-For`.

Visita — `POST /public/campaigns/{code}/visit/` (sem corpo):
- Conta só se a campanha existe, está ativa e dentro do período (o limite `max_uses` não
  bloqueia visita). Senão **404** `{"detail": "Campanha não encontrada ou fora do período."}`
  (en: "Campaign not found or outside its period." · es: "Campaña no encontrada o fuera de su período.").
- Uma por IP por dia (fuso do servidor): `200 {"counted": true}` na primeira,
  `200 {"counted": false}` nas repetidas. O IP **nunca é salvo**: guardamos só
  `SHA-256(salt:campanha:dia:ip)`, com salt de `CAMPAIGN_VISIT_SALT` (ou derivado do
  `DJANGO_SECRET_KEY`); o hash muda a cada dia.

Lead — `POST /public/leads/`:
```jsonc
{"name": "Joana", "phone": "+55 (11) 98888-7777", "email": "joana@exemplo.com",
 "message": "Quero 500 mega", "campaign": "black-friday", "website": ""}
// → 201 {"ok": true}   (não devolve ids: o endpoint é público)
```
- `name` obrigatório; `phone` **ou** `email` obrigatório; `phone` passa pela mesma
  normalização do CRM (E.164); `message` até 2000 caracteres; `campaign` opcional (código,
  sem diferenciar maiúsculas).
- **Honeypot** `website`: deixe o campo no formulário escondido (CSS) e vazio. Se vier
  preenchido, a resposta é a mesma `201 {"ok": true}`, mas **nada é gravado** (o bot não
  percebe).
- Cria/reaproveita o contato (mesmo telefone → o contato existente; sem telefone → contato
  novo) e um negócio na **primeira etapa do primeiro funil** (menor id), com título = nome,
  `owner` = `campaign.owner`, `source` = `campaign.source`, `campaign` = a campanha. A
  mensagem vira uma atividade `message_in` com `channel: "public_form"` (é ela que marca o
  negócio como "lead" nos contadores). Os webhooks `contact.created`/`deal.created` saem normalmente.
- O formulário do funil não é exigido na criação (como na entrada de mensagens); quem for
  mover o negócio depois preenche.
- `max_uses` é checado com a campanha travada no banco (`SELECT … FOR UPDATE`): dois envios
  simultâneos não passam do limite.

```jsonc
// Erros → 400 (traduzidos pelo Accept-Language)
{"phone": ["Informe um telefone ou um e-mail."]}          // en: "Enter a phone number or an email." · es: "Indica un teléfono o un correo."
{"phone": ["Use o formato E.164, ex.: +5511999990000."]}
{"campaign": ["Código de campanha inválido."]}             // en: "Invalid campaign code." · es: "Código de campaña no válido."
{"campaign": ["Esta campanha não está ativa."]}            // en: "This campaign is not active." · es: "Esta campaña no está activa."
{"campaign": ["Esta campanha ainda não começou."]}         // en: "This campaign has not started yet." · es: "Esta campaña aún no ha comenzado."
{"campaign": ["Esta campanha expirou."]}                   // en: "This campaign has expired." · es: "Esta campaña ha expirado."
{"campaign": ["Esta campanha atingiu o limite de leads."]} // en: "This campaign has reached its lead limit." · es: "Esta campaña alcanzó su límite de leads."
// Nenhum funil/etapa cadastrado → 503
{"detail": "Nenhum funil configurado para receber leads."} // en: "No pipeline is set up to receive leads." · es: "No hay ningún embudo configurado para recibir leads."
```

### Webhooks

Todas as rotas: **C**.

| Método | Rota | Uso |
|---|---|---|
| GET/POST | `/webhooks/` | `{"url", "events": [...], "active", "description"}` |
| GET/PATCH/DELETE | `/webhooks/{id}/` | `secret` (HMAC) é gerado no servidor e só leitura |
| GET | `/webhook-deliveries/?endpoint={id}&success=false` | histórico de entregas |
| POST | `/webhook-deliveries/{id}/resend/` | reenvia agora |

Eventos: `contact.created`, `deal.created`, `deal.stage_changed`, `deal.won`, `deal.lost`, `tag.added`.

```jsonc
// POST /api/v1/webhooks/ {"url": "https://exemplo.com/hook", "events": ["deal.nope"]}  → 400
{"events": ["Eventos desconhecidos: deal.nope."]}

// GET /api/v1/webhook-deliveries/?endpoint=1  → 200
{"count": 1, "next": null, "previous": null, "results": [
  {"id": 7, "endpoint": 1, "event": "deal.won", "payload": {"event": "deal.won", "data": {}},
   "status_code": 500, "response": "erro", "success": false, "state": "pendente",
   "attempts": 2, "next_attempt_at": "2026-11-21T13:35:00Z", "last_attempt_at": "2026-11-21T13:34:00Z",
   "created_at": "2026-11-21T13:33:00Z"}
]}
// state: entregue | pendente (vai tentar de novo) | falhou (esgotou as tentativas)
```

### E-mail (Configurador)

Todas as rotas: **C**. Conexão SMTP de saída e envio de teste. Resend, Amazon SES, Mailgun, Brevo etc. entram pelo SMTP deles.

| Método | Rota | Uso |
|---|---|---|
| GET | `/settings/email/` | configuração atual (sem a senha) |
| PUT/PATCH | `/settings/email/` | salva; `password` é **só de escrita** |
| POST | `/settings/email/test/` | `{"to"}` envia um e-mail de teste com a configuração ativa |

Campos: `enabled` (bool), `backend` (`smtp` \| `console`), `host`, `port` (1–65535),
`username`, `password` (só escrita), `has_password` (só leitura), `security`
(`none` \| `tls` = STARTTLS, normalmente 587 \| `ssl` = SSL direto, normalmente 465),
`from_email`, `from_name`, `active_source` (só leitura: `database` = esta configuração,
`env` = variáveis `EMAIL_*` do `.env`, `console` = só log), `updated_at`.

`password`: omitido ou `null` mantém a atual; `""` apaga; qualquer outro valor substitui.
Ela é cifrada no banco e nunca volta na resposta. Mostre só "definida / não definida"
(`has_password`) e deixe o campo vazio.

```jsonc
// GET /api/v1/settings/email/  → 200
{
  "enabled": true, "backend": "smtp", "host": "smtp.resend.com", "port": 587,
  "username": "resend", "has_password": true, "security": "tls",
  "from_email": "crm@exemplo.com", "from_name": "Simple CRM",
  "active_source": "database", "updated_at": "2026-11-21T19:10:00Z"
}

// PUT /api/v1/settings/email/
{"enabled": true, "backend": "smtp", "host": "smtp.resend.com", "port": 587, "username": "resend",
 "password": "<api key>", "security": "tls", "from_email": "crm@exemplo.com", "from_name": "Simple CRM"}
// → 200 com o mesmo corpo do GET (sem "password", "has_password": true)

// PATCH /api/v1/settings/email/ {"enabled": true, "host": "", "from_email": ""}  → 400
{"host": ["Informe o servidor SMTP para habilitar o envio."],
 "from_email": ["Informe o e-mail do remetente para habilitar o envio."]}
// en: "Enter the SMTP server to enable sending." · es: "Introduce el servidor SMTP para habilitar el envío."

// POST /api/v1/settings/email/test/ {"to": "eu@exemplo.com"}  → 200
{"ok": true, "source": "database", "to": "eu@exemplo.com"}

// mesmo POST com erro no servidor  → 400 (detail no idioma do Accept-Language, sem a senha)
{"ok": false, "source": "database", "code": "smtp_auth", "detail": "O servidor SMTP recusou o usuário ou a senha."}
// code: smtp_auth | smtp_connect | smtp_timeout | smtp_tls | smtp_unsupported |
//       smtp_sender | smtp_recipient | smtp_error
// ex. smtp_connect: "Não foi possível conectar ao servidor SMTP smtp.exemplo.com:587."
// {"to": "x"} inválido → 400 {"to": ["Insira um endereço de email válido."]}
```

O teste usa a configuração **ativa** (o que já está salvo): salve antes de testar.

### Configurações avançadas (Desenvolvedor)

Ainda não há API de IA. Token de API: `/me/token/` (acima).

## 6. Telas a reproduzir

Prints das telas Django antigas (já removidas, só como referência visual) em
`D:\Projetos\simple-crm-prints\` (fora do repositório):

| Print | Tela antiga (Django, removida) | Papel | API |
|---|---|---|---|
| `01-kanban.png` | `/funil/` kanban por funil, arrastar entre etapas, "+ Novo negócio", foto do responsável no card | V (logado só vê) | `/pipelines/`, `/deals/?pipeline=&status=open`, `/deals/{id}/move/` |
| `02-modal-negocio.png` | modal do negócio sobre o kanban: campos, formulário do funil, tags, linha do tempo, notas, Ganhar/Perder/Reabrir | V | `/deals/{id}/`, `/activities/?deal=`, `/deals/{id}/win|lose|reopen/`, `/users/`, `/sources/`, `/tags/` |
| `03-config-funil.png` | `/config/funis/{id}/` nome do funil, etapas (ordem, ganho/perda) e campos do formulário | C | `/pipelines/`, `/stages/`, `/form-fields/` |
| `04-edicao-etapa.png` | edição de etapa: nome, cor, permite ganho, permite perda | C | `/stages/{id}/` |
| `05-relatorio.png` | `/relatorios/` filtros, tabela, totais e "Exportar CSV" | S | `/reports/deals/`, `/deals/export/` |
| `06-tags.png` | `/config/tags/` (origens usam a mesma tela) | C | `/tags/`, `/sources/` |
| `07-webhooks.png` | `/config/webhooks/` cadastro, segredo, entregas e "Reenviar" | C | `/webhooks/`, `/webhook-deliveries/` |
| `08-perfil.png` | `/perfil/` nome, foto, e-mail e senha (com senha atual) | logado | `/me/`, `/me/avatar/`, `/me/email/`, `/me/password/` |
| — | `/config/email/` servidor SMTP, senha (só "definida"), remetente e "Enviar e-mail de teste" | C | `/settings/email/`, `/settings/email/test/` |

Prints do app React de prova: `D:\Projetos\simple-crm-prints\react\`.

Menu: mostre "Relatórios" só com `supervisor`, "Configurações" só com `configurator`,
"API"/"IA" só com `developer`, botões de criar/mover/ganhar/perder só com `seller`.
