# Build context: repository root (needs ../proto)
FROM node:20-alpine AS build
WORKDIR /app/gateway
COPY gateway/package*.json ./
RUN npm install
COPY gateway/ ./
RUN npm run build

FROM node:20-alpine
ENV NODE_ENV=production
WORKDIR /app/gateway
COPY gateway/package*.json ./
RUN npm install --omit=dev
COPY --from=build /app/gateway/dist ./dist
COPY proto /app/proto
ENV PROTO_PATH=/app/proto/service.proto
EXPOSE 4000
CMD ["node", "dist/server.js"]
