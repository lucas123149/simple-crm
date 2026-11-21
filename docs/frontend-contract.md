# Contrato do frontend React

Documento para o time que vai refazer a interface do simple-crm em React. O backend
(Django + DRF) já expõe tudo o que as telas atuais fazem; o app em `frontend/` é só
uma prova de integração (login, `/api/v1/me/`, logout) e pode ser substituído.

As telas Django (templates + HTMX) continuam funcionando em `http://localhost:8100`
até o React ter paridade. A remoção delas será um commit separado, depois disso.

## 1. Arquitetura

```
navegador ──► frontend (porta FRONTEND_PORT, padrão 5180)
               ├─ /            → app React (build estático no nginx, ou Vite em dev)
               ├─ /api/...     → proxy → web:8000 (Django/DRF)
               └─ /media/...   → proxy → web:8000 (fotos de perfil)
navegador ──► web (porta WEB_PORT, padrão 8100) → telas Django atuais, /admin, /api/docs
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
# telas Django:  http://localhost:8100   (API docs: /api/docs/)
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

### Conta e perfil

| Método | Rota | Papel | Uso |
|---|---|---|---|
| GET | `/config/` | público | marca do app (nome, logo, cor, moeda, idioma, rodapé do login) |
| GET | `/auth/csrf/` | público | cookie `csrftoken` |
| POST | `/auth/login/` | público | login por sessão |
| POST | `/auth/logout/` | público | logout |
| GET | `/me/` | logado | usuário, foto, papéis e `tour_seen` |
| PATCH | `/me/` | logado | `first_name`, `last_name`, `tour_seen` |
| POST | `/me/avatar/` | logado | foto (multipart, campo `avatar`) |
| DELETE | `/me/avatar/` | logado | remove a foto |
| POST | `/me/email/` | logado | troca e-mail (pede senha atual) |
| POST | `/me/password/` | logado | troca senha (pede senha atual; continua logado) |
| GET/POST/DELETE | `/me/token/` | D | ver se existe (sem a chave) / gerar (invalida o anterior; única resposta com a chave) / revogar |
| GET | `/users/` | logado | usuários ativos (para o campo responsável) |

```jsonc
// GET /api/v1/me/  → 200
{
  "id": 1, "username": "demo", "first_name": "Lucas", "last_name": "", "name": "Lucas",
  "email": "demo@exemplo.com", "avatar": "/media/avatars/1-3f2a9c.png", "is_superuser": true,
  "roles": {"seller": true, "supervisor": true, "configurator": true, "developer": true},
  "tour_seen": false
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
  "login_footer": ""
}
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
 "results": [{"id": 1, "username": "demo", "name": "Lucas", "avatar": null}]}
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

| Método | Rota | Uso |
|---|---|---|
| GET | `/deals/` | filtros: `pipeline`, `stage`, `status` (`open`/`won`/`lost`), `tag`, `source`, `contact`, `search`, `page_size` |
| POST | `/deals/` | cria (responsável = usuário logado se `owner` vier vazio) |
| GET/PATCH/PUT/DELETE | `/deals/{id}/` | detalhe / edição |
| POST | `/deals/{id}/move/` | `{"stage": id}` (arrastar no kanban) |
| POST | `/deals/{id}/win/` | marca ganho (a etapa precisa permitir) |
| POST | `/deals/{id}/lose/` | `{"reason": "..."}` (obrigatório; a etapa precisa permitir) |
| POST | `/deals/{id}/reopen/` | volta para em andamento |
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
  "created_at": "2026-11-21T13:10:00Z", "updated_at": "2026-11-21T13:20:00Z"
}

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

Filtros (iguais à tela `/relatorios/`): `status`, `pipeline`, `stage`, `tag` (nome),
`source` (id ou nome), `date_field` (`created` ou `closed`), `date_from`, `date_to`
(`AAAA-MM-DD`, inclusive), `page`, `page_size`.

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
              "date_field": "closed", "date_from": "2026-11-01", "date_to": ""}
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

Todas as rotas: **C**. Conexão SMTP de saída e envio de teste (mesma coisa que a tela
`/config/email/`). Resend, Amazon SES, Mailgun, Brevo etc. entram pelo SMTP deles.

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

`/config/ia/` existe só como página "em breve" nas telas Django; não há API ainda.
Token de API: `/me/token/` (acima).

## 6. Telas a reproduzir

Prints das telas atuais em `D:\Projetos\simple-crm-prints\` (fora do repositório):

| Print | Tela atual (Django) | Papel | API |
|---|---|---|---|
| `01-kanban.png` | `/funil/` kanban por funil, arrastar entre etapas, "+ Novo negócio", foto do responsável no card | V (logado só vê) | `/pipelines/`, `/deals/?pipeline=&status=open`, `/deals/{id}/move/` |
| `02-modal-negocio.png` | modal do negócio sobre o kanban (URL `/negocios/{id}/` também abre direto): campos, formulário do funil, tags, linha do tempo, notas, Ganhar/Perder/Reabrir | V | `/deals/{id}/`, `/activities/?deal=`, `/deals/{id}/win|lose|reopen/`, `/users/`, `/sources/`, `/tags/` |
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
