FROM node:22-bookworm-slim
WORKDIR /app
# 先装锁定的生产依赖，普通源码修改可复用这一层。
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server.mjs storage.mjs markdown.mjs import.mjs ./
CMD ["node", "server.mjs"]
