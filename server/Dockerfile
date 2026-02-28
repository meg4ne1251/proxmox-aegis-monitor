FROM node:20-alpine AS build

WORKDIR /app

# Copy shared types
COPY shared/ shared/

# Copy server source
COPY server/package.json server/package-lock.json* server/
WORKDIR /app/server
RUN npm install --frozen-lockfile 2>/dev/null || npm install

# Copy remaining server source
COPY server/ .
RUN npm run build

# Production image
FROM node:20-alpine

WORKDIR /app

# Copy built output and dependencies
COPY --from=build /app/server/dist ./dist
COPY --from=build /app/server/node_modules ./node_modules
COPY --from=build /app/server/package.json ./

# Copy license public key if exists
RUN mkdir -p ./dist/server/src/license/keys
COPY --from=build /app/server/src/license/keys/ ./dist/server/src/license/keys/

USER node

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -q --spider http://localhost:4000/api/health || exit 1

CMD ["node", "dist/server/src/index.js"]
