# syntax=docker/dockerfile:1

FROM node:26-alpine AS base
WORKDIR /app

RUN apk add --no-cache wget curl

# Install all dependencies for building assets and TypeScript
FROM base AS deps
COPY package.json package-lock.json .npmrc ./
RUN --mount=type=secret,id=ADONISJS_PLUS_TOKEN,required=true \
    printf '\n//plus.adonisjs.com/registry/:_authToken=%s\n' "$(cat /run/secrets/ADONISJS_PLUS_TOKEN)" >> .npmrc \
    && npm ci \
    && rm -f .npmrc

# Install production-only dependencies
FROM base AS production-deps
COPY package.json package-lock.json .npmrc ./
RUN --mount=type=secret,id=ADONISJS_PLUS_TOKEN,required=true \
    printf '\n//plus.adonisjs.com/registry/:_authToken=%s\n' "$(cat /run/secrets/ADONISJS_PLUS_TOKEN)" >> .npmrc \
    && npm ci --omit=dev \
    && rm -f .npmrc

# Reuse the installed dependencies without copying node_modules into another layer.
FROM deps AS build
ARG POSTHOG_PROJECT_ID
ARG POSTHOG_HOST
ARG SOURCE_COMMIT
ARG APP_VERSION
ARG GIT_SHA
ENV POSTHOG_PROJECT_ID=${POSTHOG_PROJECT_ID} \
    POSTHOG_HOST=${POSTHOG_HOST} \
    APP_VERSION=${APP_VERSION:-$SOURCE_COMMIT} \
    GIT_SHA=${GIT_SHA:-$SOURCE_COMMIT}
COPY . .
# Coolify supplies build variables as BuildKit secrets. Plain Docker builds
# can still use the arguments above for non-sensitive release metadata.
RUN --mount=type=secret,id=POSTHOG_API_KEY,env=POSTHOG_API_KEY \
    --mount=type=secret,id=POSTHOG_PROJECT_ID,env=POSTHOG_PROJECT_ID \
    --mount=type=secret,id=POSTHOG_HOST,env=POSTHOG_HOST \
    --mount=type=secret,id=SOURCE_COMMIT,env=SOURCE_COMMIT \
    --mount=type=secret,id=APP_VERSION,env=APP_VERSION \
    --mount=type=secret,id=GIT_SHA,env=GIT_SHA \
    node ace build \
    && if [ -d /app/build/public ]; then find /app/build/public -type f -name '*.map' -delete; fi

# Minimal production runtime image
FROM base AS runner
ENV NODE_ENV=production \
    APP_ENV=production \
    HOST=0.0.0.0 \
    PORT=3333 \
    TZ=UTC \
    APP_NAME=fanzines \
    LOG_LEVEL=info \
    SESSION_DRIVER=cookie \
    DB_DATABASE=/data/db.sqlite3 \
    DRIVE_LOCATION=/storage \
    LIMITER_STORE=database

COPY --from=production-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/build ./
COPY --chmod=755 scripts/docker-start.sh /usr/local/bin/docker-start

# Ensure the mounted SQLite data and Drive storage directories exist and are writable by the non-root user
RUN mkdir -p /data /storage && chown -R node:node /data /storage

ARG SOURCE_COMMIT
ARG APP_VERSION
ENV APP_VERSION=${APP_VERSION:-$SOURCE_COMMIT}

USER node

EXPOSE 3333

HEALTHCHECK --interval=5s --timeout=5s --start-period=15s --retries=6 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/health', {redirect: 'error'}).then(r => process.exit(r.status === 200 ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["docker-start"]
