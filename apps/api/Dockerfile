# Build from the repository root: docker compose build api
FROM node:26-alpine AS base
RUN apk add --no-cache openssl && npm install -g pnpm@12.14.0
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/

# Build stage
FROM base AS build
RUN pnpm install --frozen-lockfile --filter api
COPY apps/api apps/api
WORKDIR /app/apps/api
RUN node_modules/.bin/prisma generate && node_modules/.bin/nest build

# Production dependencies only
FROM base AS deps
RUN pnpm install --frozen-lockfile --filter api --prod
COPY apps/api/prisma apps/api/prisma
WORKDIR /app/apps/api
RUN node_modules/.bin/prisma generate

# Final image
FROM node:26-alpine
RUN apk add --no-cache openssl
ENV NODE_ENV=production
WORKDIR /app/apps/api
COPY --from=deps /app/node_modules /app/node_modules
COPY --from=deps /app/apps/api/node_modules ./node_modules
COPY --from=build /app/apps/api/dist ./dist
COPY apps/api/package.json ./
COPY apps/api/prisma ./prisma
COPY --chmod=755 apps/api/entrypoint.sh ./

USER node
EXPOSE 3010 2525
ENTRYPOINT ["./entrypoint.sh"]
CMD ["node", "dist/src/main"]
