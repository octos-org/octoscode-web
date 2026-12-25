# octoscode-web: build the static app, serve it with nginx.
#   docker build -t octoscode-web .
# The image proxies /api/ (including the /api/ui-protocol/ws WebSocket) and
# /health to OCTOS_UPSTREAM, the octos server's host:port.

FROM node:22-bookworm-slim AS build
WORKDIR /src
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build

FROM nginx:1.27-alpine
ARG OCTOS_UPSTREAM=octos-serve:8080
COPY deploy/nginx.conf /etc/nginx/nginx.conf
RUN sed -i "s|server 127.0.0.1:50080;|server ${OCTOS_UPSTREAM};|" /etc/nginx/nginx.conf \
 && grep -q "server ${OCTOS_UPSTREAM};" /etc/nginx/nginx.conf
COPY --from=build /src/apps/web/dist /srv/octoscode-web
EXPOSE 8080
