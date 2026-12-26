# The self-hosted server. Storage: SQLite files in /data, file contents in an
# S3-compatible store (see compose.yaml).

# The browser's code, and what makes it: none of this is in the image.
FROM docker.io/oven/bun:1-alpine AS build
WORKDIR /app
# tsconfig.json tells Bun whose JSX the pages are.
COPY package.json tsconfig.json bun.lock ./
RUN bun install --production --frozen-lockfile
COPY src ./src
COPY ops/build-server.ts ./ops/
RUN bun ops/build-server.ts /app/client

FROM docker.io/oven/bun:1-alpine
WORKDIR /app
COPY package.json tsconfig.json ./
# All that the server imports as it runs (test/bun/packaged.test.ts).
COPY --from=build /app/node_modules/hono ./node_modules/hono
COPY src ./src
COPY public ./public
COPY --from=build /app/client ./client
RUN mkdir /data && chown bun:bun /data
USER bun
ENV CLIENT_DIR=/app/client DATA_DIR=/data PORT=3000
VOLUME /data
EXPOSE 3000
CMD ["bun", "src/infrastructure/bun/server.ts"]
