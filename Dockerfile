FROM node:24-bookworm-slim AS images
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev
COPY assets ./assets
COPY scripts/web-images.mjs ./scripts/web-images.mjs
RUN node scripts/web-images.mjs

FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
COPY --from=images /app/web-images ./web-images
ENV NODE_ENV=production
ENV CMS_DATA_DIR=/data
CMD ["node", "server.mjs"]
