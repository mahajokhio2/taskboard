FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

# Install only runtime dependencies first (cached unless package files change).
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY prisma ./prisma
RUN npx prisma generate
COPY src ./src

# Run as the unprivileged "node" user, not root.
RUN chown -R node:node /app
USER node
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=6 \
  CMD wget -qO- http://localhost:4000/api/health || exit 1

# On start: apply new database migrations, optionally add demo data, then run the API.
CMD ["sh", "-c", "npx prisma migrate deploy && if [ \"$SEED_DEMO_DATA\" = \"true\" ]; then node prisma/seed.js; fi && node src/server.js"]
