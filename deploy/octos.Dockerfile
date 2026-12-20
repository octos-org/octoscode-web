# octos server built from source (no 3.0 release binaries yet).
#   docker build -f deploy/octos.Dockerfile --build-arg OCTOS_REF=next -t octos .

FROM rust:1-bookworm AS build
RUN apt-get update \
 && apt-get install -y --no-install-recommends build-essential cmake pkg-config \
 && rm -rf /var/lib/apt/lists/*
ARG OCTOS_REF=next
RUN git clone --depth 1 --branch "${OCTOS_REF}" https://github.com/octos-org/octos.git /src
WORKDIR /src
RUN cargo build --release --locked -p octos-cli --bin octos

FROM debian:bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates git bubblewrap ripgrep \
 && rm -rf /var/lib/apt/lists/*
COPY --from=build /src/target/release/octos /usr/local/bin/octos
ENV OCTOS_DATA_DIR=/data
VOLUME ["/data", "/workspace"]
EXPOSE 8080
ENTRYPOINT ["octos"]
CMD ["serve", "--host", "0.0.0.0", "--port", "8080", "--workspace", "/workspace"]
