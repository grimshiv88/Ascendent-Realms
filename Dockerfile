# The game's own always-on server: the pages, the account API and the live world (see deploy/SERVER.md)
FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /game
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server ./server
COPY public ./public
# (runs as the image's own unprivileged user, never as root)
USER node
EXPOSE 3000 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "server/index.js"]
