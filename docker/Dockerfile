FROM docker.io/library/node:26-alpine AS build
WORKDIR /repo
ENV CI=1 EXPO_NO_TELEMETRY=1
RUN npm install --global pnpm@12.30.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/app/package.json apps/app/
COPY apps/server/package.json apps/server/
COPY packages/contracts/package.json packages/contracts/
COPY packages/core/package.json packages/core/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build:web && pnpm build:server
RUN pnpm --filter @kirja/server deploy --legacy --prod /out

FROM docker.io/library/node:26-alpine
WORKDIR /app
# Draws the pages of PDF files, to read recipes from them. Not every file brings its fonts along.
RUN apk add --no-cache poppler-utils font-liberation
# Where the releases of this image are, for the notice about updates. Empty for own builds.
ARG IMAGE_REPOSITORY=
ENV IMAGE_REPOSITORY=$IMAGE_REPOSITORY
ENV NODE_ENV=production PORT=3000 WEB_ROOT=/app/web MEDIA_ROOT=/data/media \
    COLLECTION_PATHS=/app/collection
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/package.json ./
COPY --from=build /repo/apps/server/dist ./dist
COPY --from=build /repo/apps/server/migrations ./migrations
COPY --from=build /repo/apps/app/dist ./web
COPY --from=build /repo/collection ./collection
COPY --from=build /repo/LICENSE ./
RUN mkdir -p /data/media && chown node:node /data/media
USER node
VOLUME /data/media
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" || exit 1
CMD ["node", "--enable-source-maps", "dist/main.js"]
