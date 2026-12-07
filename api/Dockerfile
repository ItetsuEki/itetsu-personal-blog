FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server.mjs storage.mjs markdown.mjs import.mjs ./
CMD ["node", "server.mjs"]
