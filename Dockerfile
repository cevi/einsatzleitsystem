FROM node:24-alpine
# psql fuer Schema und Migrationen beim Start (scripts/start.sh)
RUN apk add --no-cache postgresql17-client
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=3 CMD wget -qO /dev/null http://127.0.0.1:3000/api/status || exit 1
CMD ["sh", "scripts/start.sh"]
