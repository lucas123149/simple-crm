# simple-crm

CRM simples e open source feito em Django, rodando em Docker. Tem funil de etapas
(kanban com arrastar e soltar), tags, contatos com linha do tempo de atividades,
API REST com token, webhooks de saída assinados e um endpoint de entrada de
mensagens pensado para integrar com o [simple-whatsapp-api](#contrato-com-o-simple-whatsapp-api)
(projeto separado).

**Stack:** Python 3.12 · Django 5.2 · Django REST Framework · drf-spectacular ·
Postgres 16 · gunicorn · HTMX + SortableJS · Docker Compose.

## Funcionalidades (v0.1)

- **Funil (kanban):** etapas ordenáveis por funil, arrastar e soltar negócios entre
  etapas, filtro por tag e busca. Etapas podem ser marcadas como *ganho* ou *perdido*.
- **Contatos:** nome, telefone em E.164 (único quando preenchido), e-mail, empresa,
  notas e tags. Detalhe com linha do tempo e campo para adicionar nota.
- **Negócios:** título, contato, funil/etapa, valor, responsável e tags.
- **Atividades:** nota, mudança de etapa (gerada automaticamente), mensagem de
  entrada e mensagem de saída.
- **Multiusuário** com o login do Django e **admin** em `/admin/`.
- **API REST** em `/api/v1/` com token; OpenAPI em `/api/schema/` e Swagger em `/api/docs/`.
- **Webhooks de saída** com assinatura HMAC-SHA256 e registro de entregas.
- **Entrada de mensagens** idempotente em `/api/v1/inbound/messages/`.

## Subindo com Docker

Pré-requisito: Docker com Compose v2.24 ou mais novo.

```bash
git clone https://github.com/lucas123149/simple-crm.git
cd simple-crm
cp .env.example .env        # edite DJANGO_SECRET_KEY e POSTGRES_PASSWORD
docker compose up -d --build
```

Acesse <http://localhost:8100> (a porta vem de `WEB_PORT` no `.env`). As migrações
rodam sozinhas quando o container `web` sobe.

Para acessar por IP da rede ou por domínio, inclua o host em `DJANGO_ALLOWED_HOSTS`
e a origem (ex.: `http://192.168.0.10:8100`) em `DJANGO_CSRF_TRUSTED_ORIGINS`.

### Criar usuário administrador

```bash
docker compose exec web python manage.py createsuperuser
```

### Dados de exemplo (opcional)

```bash
docker compose exec web python manage.py seed_demo
```

Cria o funil **Vendas** (Novo, Contato, Proposta, Ganho, Perdido), algumas tags e
contatos/negócios **fictícios**. Se o funil já existir, o comando não faz nada.

### Gerar token da API

```bash
docker compose exec web python manage.py drf_create_token <usuario>
```

Também dá para criar e revogar tokens no admin, em **Auth Token › Tokens**.

## Testes

Os testes rodam dentro do container, contra o Postgres do compose (nada é
instalado na sua máquina):

```bash
docker compose run --rm web pytest -q
```

O GitHub Actions (`.github/workflows/ci.yml`) roda os mesmos testes com um
serviço Postgres a cada push e pull request.

## API

Todas as rotas de `/api/v1/` exigem o header `Authorization: Token <token>`.
A documentação interativa fica em `/api/docs/`.

| Recurso | Rota | Filtros |
|---|---|---|
| Contatos | `/api/v1/contacts/` | `tag`, `phone`, `search` |
| Negócios | `/api/v1/deals/` | `tag`, `pipeline`, `stage`, `contact`, `search` |
| Mover negócio | `POST /api/v1/deals/{id}/move/` | |
| Funis (com etapas) | `/api/v1/pipelines/` | |
| Etapas | `/api/v1/stages/` | `pipeline` |
| Tags | `/api/v1/tags/` | |
| Atividades | `/api/v1/activities/` (listar, ler, criar) | `contact`, `deal` |
| Entrada de mensagens | `POST /api/v1/inbound/messages/` | |

Tags são enviadas por nome; um nome que ainda não existe é criado na hora.

```bash
export CRM=http://localhost:8100
export TOKEN=seu-token

# Criar contato (telefone é normalizado para E.164)
curl -s -X POST $CRM/api/v1/contacts/ \
  -H "Authorization: Token $TOKEN" -H "Content-Type: application/json" \
  -d '{"name": "Maria Exemplo", "phone": "+55 11 99999-0000", "tags": ["lead"]}'

# Buscar contato pelo telefone
curl -s "$CRM/api/v1/contacts/?phone=%2B5511999990000" -H "Authorization: Token $TOKEN"

# Criar negócio na etapa 1
curl -s -X POST $CRM/api/v1/deals/ \
  -H "Authorization: Token $TOKEN" -H "Content-Type: application/json" \
  -d '{"title": "Plano 500 mega", "contact": 1, "stage": 1, "value": "99.90", "tags": ["quente"]}'

# Mover para outra etapa (gera atividade e webhook deal.stage_changed)
curl -s -X POST $CRM/api/v1/deals/1/move/ \
  -H "Authorization: Token $TOKEN" -H "Content-Type: application/json" \
  -d '{"stage": 3}'

# Adicionar nota
curl -s -X POST $CRM/api/v1/activities/ \
  -H "Authorization: Token $TOKEN" -H "Content-Type: application/json" \
  -d '{"deal": 1, "kind": "note", "text": "Cliente pediu retorno amanhã"}'
```

Um `PATCH` que muda `stage` tem o mesmo efeito do `move/`.

## Webhooks de saída

Cadastre endpoints no admin, em **CRM › Webhooks**: URL, eventos assinados e
segredo (gerado automaticamente). Eventos disponíveis:

| Evento | Quando |
|---|---|
| `contact.created` | contato criado (API, admin, UI ou entrada de mensagem) |
| `deal.created` | negócio criado |
| `deal.stage_changed` | negócio mudou de etapa |
| `tag.added` | tag adicionada a um contato ou negócio |

Cada evento é um `POST` com JSON:

```json
{
  "id": "6b1f0c1e-...",
  "event": "deal.stage_changed",
  "created_at": "2026-11-17T22:50:00.000000+00:00",
  "data": {
    "deal": {"id": 1, "title": "Plano 500 mega", "value": "99.90", "stage": {"id": 3, "name": "Proposta", "outcome": ""}, "...": "..."},
    "from_stage": {"id": 1, "name": "Novo", "outcome": ""},
    "to_stage": {"id": 3, "name": "Proposta", "outcome": ""}
  }
}
```

Headers enviados:

- `X-SimpleCRM-Event`: nome do evento
- `X-SimpleCRM-Signature`: `sha256=<hex>`, o HMAC-SHA256 do corpo bruto com o segredo do endpoint

Cada tentativa fica registrada em **CRM › Entregas de webhook** (status HTTP,
resposta e sucesso). O timeout é `WEBHOOK_TIMEOUT` (padrão 5 s).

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

## Configuração

Todas as opções ficam no `.env` (veja `.env.example`):

| Variável | Padrão | Descrição |
|---|---|---|
| `DJANGO_SECRET_KEY` | — | obrigatória |
| `DJANGO_DEBUG` | `0` | `1` só em desenvolvimento |
| `DJANGO_ALLOWED_HOSTS` | `localhost,127.0.0.1` | hosts aceitos |
| `DJANGO_CSRF_TRUSTED_ORIGINS` | vazio | origens para login/formulários fora de localhost |
| `WEB_PORT` | `8100` | porta publicada no host |
| `POSTGRES_DB`/`POSTGRES_USER`/`POSTGRES_PASSWORD` | `simplecrm` | banco |
| `WEBHOOK_TIMEOUT` | `5` | timeout por entrega, em segundos |
| `WEBHOOKS_SYNC` | `0` | `1` envia webhooks na própria requisição |

## Limitações conhecidas (v0.1)

- Webhooks são enviados numa thread depois do commit, **sem fila e sem nova tentativa**.
  Se o processo reiniciar no meio, a entrega se perde; falhas ficam registradas em
  *Entregas de webhook*.
- Permissões simples: qualquer usuário autenticado vê e edita tudo.
- Sem envio de mensagens (só o contrato documentado acima).
- A imagem inclui as dependências de teste para facilitar o `pytest` no container.
- HTMX e SortableJS vêm de CDN (a UI precisa de internet no navegador).

## Roadmap

- Fila para webhooks (com nova tentativa e backoff) e botão de reenvio no admin.
- Integração de envio com o simple-whatsapp-api.
- Ordenação manual dos cards dentro da etapa.
- Campos personalizados e importação de contatos por CSV.
- Permissões por funil/equipe.

## Licença

[MIT](LICENSE) © Lucas Vieira
