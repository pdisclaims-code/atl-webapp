FROM node:26-alpine

WORKDIR /app

# Zuerst nur die Paketdateien kopieren, damit die Abhängigkeiten
# bei reinen Code-Änderungen aus dem Build-Cache kommen.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src

# Commit-Hash, wird beim Build übergeben (Standard: dev).
ARG APP_VERSION=dev
ENV APP_VERSION=$APP_VERSION \
    NODE_ENV=production \
    PORT=3000

USER node
EXPOSE 3000

CMD ["node", "src/server.js"]
