FROM ubuntu:24.04
ARG OCTOS_VERSION
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl git \
 && rm -rf /var/lib/apt/lists/*
RUN set -eu; \
    target=$(uname -m); \
    case "$target" in \
      x86_64|aarch64) ;; \
      *) echo "unsupported architecture: $target" >&2; exit 1 ;; \
    esac; \
    file="octos-bundle-$target-unknown-linux-gnu.tar.gz"; \
    base="https://github.com/octos-org/octos/releases/download/$OCTOS_VERSION"; \
    cd /tmp; \
    curl -fsSLO "$base/$file"; \
    curl -fsSLO "$base/$file.sha256"; \
    sha256sum -c "$file.sha256"; \
    mkdir -p /opt/octos; \
    tar xzf "$file" -C /opt/octos; \
    rm -f "$file" "$file.sha256"
ENV PATH=/opt/octos:$PATH \
    OCTOS_HOME=/data
COPY octos-entrypoint.sh /usr/local/bin/octos-entrypoint
WORKDIR /workspaces
ENTRYPOINT ["octos-entrypoint"]
