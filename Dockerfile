FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-alpine
# psql fuer Schema und Migrationen beim Start (scripts/start.sh)
RUN apk add --no-cache postgresql17-client
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
COPY db ./db
COPY scripts/start.sh ./scripts/start.sh
# Der Abgleich von Arzneimitteln und Wind laeuft neben dem Server (scripts/start.sh) und fehlt darum in der Ausgabe von Next. Der Aufruf bricht den Build ab, wenn etwas fehlt
COPY scripts/arzneimittel.mjs scripts/wind.mjs ./scripts/
COPY lib ./lib
RUN node -e "Promise.all([import('./lib/arzneimittel.js'), import('./lib/wetter.js')])" && node --check scripts/arzneimittel.mjs && node --check scripts/wind.mjs
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=3 CMD wget -qO /dev/null http://127.0.0.1:3000/api/status || exit 1
CMD ["sh", "scripts/start.sh"]
