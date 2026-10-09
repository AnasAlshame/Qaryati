FROM node:22-alpine AS base

WORKDIR /app
RUN addgroup -S nodejs && adduser -S qaryati -G nodejs

FROM base AS development-dependencies

COPY package*.json ./
RUN npm ci

FROM base AS production-dependencies

COPY package*.json ./
RUN npm ci --omit=dev

FROM development-dependencies AS build

COPY . .
RUN npm run build

FROM base AS development

ENV NODE_ENV=development
COPY --from=development-dependencies --chown=qaryati:nodejs /app/node_modules ./node_modules
COPY --chown=qaryati:nodejs . .

USER qaryati
EXPOSE 3000
CMD ["npm", "run", "dev"]

FROM base AS production

ENV NODE_ENV=production
COPY --from=production-dependencies --chown=qaryati:nodejs /app/node_modules ./node_modules
COPY --chown=qaryati:nodejs package*.json ./
COPY --from=build --chown=qaryati:nodejs /app/dist ./dist
COPY --chown=qaryati:nodejs config ./config
COPY --chown=qaryati:nodejs migrations ./migrations
COPY --chown=qaryati:nodejs seeders ./seeders
COPY --chown=qaryati:nodejs .sequelizerc ./

USER qaryati
EXPOSE 3000
CMD ["node", "dist/server.js"]
