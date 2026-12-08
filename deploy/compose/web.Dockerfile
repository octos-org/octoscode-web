FROM alpine:3.21 AS download
ARG WEB_VERSION
RUN apk add --no-cache curl
RUN set -eu; \
    file="octoscode-web-$WEB_VERSION.tar.gz"; \
    base="https://github.com/octos-org/octoscode-web/releases/download/$WEB_VERSION"; \
    cd /tmp; \
    curl -fsSLO "$base/$file"; \
    curl -fsSLO "$base/$file.sha256"; \
    sha256sum -c "$file.sha256"; \
    mkdir -p /srv/octoscode-web; \
    tar xzf "$file" -C /srv/octoscode-web

FROM nginx:1.27-alpine
COPY --from=download /srv/octoscode-web /srv/octoscode-web
COPY nginx.conf /etc/nginx/nginx.conf
# Octos runs in its own container on the compose network.
RUN sed -i 's/server 127.0.0.1:50080;/server octos:50080;/' /etc/nginx/nginx.conf \
 && grep -q 'server octos:50080;' /etc/nginx/nginx.conf
