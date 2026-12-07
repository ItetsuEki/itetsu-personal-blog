FROM node:22-bookworm-slim
WORKDIR /app
ARG BLOG_API_URL
ENV BLOG_API_URL=${BLOG_API_URL}
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build
CMD ["npm", "run", "start", "--", "--hostname", "0.0.0.0"]
