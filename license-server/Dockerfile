FROM node:20-alpine AS build

WORKDIR /app

# Copy shared types
COPY shared/ shared/

# Copy license-server source
COPY license-server/package.json license-server/package-lock.json* license-server/
WORKDIR /app/license-server
RUN npm install --frozen-lockfile 2>/dev/null || npm install

# Copy remaining source
COPY license-server/ .
RUN npm run build

# Production image
FROM node:20-alpine

WORKDIR /app

# Copy built output and dependencies
COPY --from=build /app/license-server/dist ./dist
COPY --from=build /app/license-server/node_modules ./node_modules
COPY --from=build /app/license-server/package.json ./

# Keys and data directories will be mounted as volumes
RUN mkdir -p /app/keys /app/data && chown -R node:node /app

USER node

EXPOSE 4100

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -q --spider http://localhost:4100/health || exit 1

CMD ["node", "dist/index.js"]
