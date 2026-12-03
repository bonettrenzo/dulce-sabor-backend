FROM node:22-bookworm-slim

WORKDIR /app

ENV NODE_ENV=production \
    PORT=10000 \
    DB_PATH=/app/data/dulcesabor.sqlite

COPY package.json package-lock.json ./
RUN npm ci --omit=dev \
    && install -d -o node -g node /app/data

COPY src/ ./src/

USER node
EXPOSE 10000
CMD ["node", "src/server.js"]
