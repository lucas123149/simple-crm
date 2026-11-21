# Front React (Vite). Mesmo modelo do HUB (nodejs/dockerfile): Node 24 alpine,
# dependências numa camada própria e node_modules só dentro do container.
#   dev  -> servidor do Vite com hot reload (docker-compose.dev.yml)
#   prod -> build estático servido por nginx, com proxy de /api e /media para o Django

FROM node:24-alpine AS deps
WORKDIR /front
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS dev
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev"]

FROM deps AS build
# Marca e moeda (opcionais): ver frontend/.env.example. Vazio = padrão simple-crm / BRL.
ARG VITE_APP_NAME=
ARG VITE_APP_LOGO_URL=
ARG VITE_BRAND_COLOR=
ARG VITE_LOGIN_FOOTER=
ARG VITE_CURRENCY=
ENV VITE_APP_NAME=$VITE_APP_NAME VITE_APP_LOGO_URL=$VITE_APP_LOGO_URL VITE_BRAND_COLOR=$VITE_BRAND_COLOR VITE_LOGIN_FOOTER=$VITE_LOGIN_FOOTER VITE_CURRENCY=$VITE_CURRENCY
COPY . .
RUN npm test && npm run build

FROM nginx:1.29-alpine AS prod
# O template é processado com envsubst na subida (API_UPSTREAM, padrão web:8000).
ENV API_UPSTREAM=web:8000
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /front/dist /usr/share/nginx/html
EXPOSE 80
