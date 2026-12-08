FROM node:22-bookworm-slim
WORKDIR /app
ARG BLOG_API_URL
ENV BLOG_API_URL=${BLOG_API_URL}
# Next.js 构建需要 TypeScript 等开发依赖，安装时保留这部分依赖。
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build
CMD ["npm", "run", "start", "--", "--hostname", "0.0.0.0"]
