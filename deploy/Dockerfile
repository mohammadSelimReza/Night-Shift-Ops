# Game server: serves the client and drives player machines through the host's Docker.
FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build
ENV HOST=0.0.0.0 PORT=7200 NODE_ENV=production
EXPOSE 7200
CMD ["npx", "tsx", "server/index.ts"]
