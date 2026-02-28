FROM node:20-alpine AS build

WORKDIR /app

# Copy shared types
COPY shared/ shared/

# Copy client source
COPY client/package.json client/package-lock.json* client/
WORKDIR /app/client
RUN npm install --frozen-lockfile 2>/dev/null || npm install

# Copy remaining client source
COPY client/ .
RUN npm run build

# Production image
FROM nginx:1.25-alpine

# Remove default config
RUN rm /etc/nginx/conf.d/default.conf

# Copy nginx configs
COPY client/security-headers.conf /etc/nginx/security-headers.conf
COPY client/nginx-http.conf /etc/nginx/conf.d/00-http-settings.conf
COPY client/nginx.conf /etc/nginx/conf.d/default.conf

# Copy built assets
COPY --from=build /app/client/dist /usr/share/nginx/html

# Create cache and run directories for read-only root filesystem
RUN mkdir -p /var/cache/nginx/client_temp \
             /var/cache/nginx/proxy_temp \
             /var/cache/nginx/fastcgi_temp \
             /var/cache/nginx/uwsgi_temp \
             /var/cache/nginx/scgi_temp \
             /var/run \
             /var/log/nginx && \
    chown -R nginx:nginx /var/cache/nginx /var/run /var/log/nginx /usr/share/nginx/html

USER nginx

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -q --spider http://localhost:80/ || exit 1
