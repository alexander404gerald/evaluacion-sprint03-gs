# Etapa 1: instalar dependencias de produccion (aqui si se necesita npm)
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev && npm cache clean --force

# Etapa 2: imagen final minima, solo Alpine + Node (sin npm ni yarn)
FROM alpine:3.20 AS runtime
RUN apk add --no-cache nodejs && addgroup -S app && adduser -S app -G app
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps --chown=app:app /app/node_modules ./node_modules
COPY --chown=app:app package.json server.js ./
USER app
EXPOSE 8080
CMD ["node", "server.js"]
