FROM node:24-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM dependencies AS test
COPY --chown=node:node . .
USER node
CMD ["npm", "test"]

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --chown=node:node server.js ./
COPY --chown=node:node db ./db
COPY --chown=node:node src ./src
COPY --chown=node:node routes ./routes
COPY --chown=node:node deploy ./deploy
COPY --chown=node:node public ./public
COPY --chown=node:node views ./views
COPY --chown=node:node scripts/seed.cjs scripts/mysql-single.cjs scripts/sqlite-snapshot.cjs scripts/import-legacy.cjs ./scripts/
USER node
EXPOSE 3000
CMD ["node", "--use-env-proxy", "server.js"]
