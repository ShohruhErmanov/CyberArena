FROM node:20-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app
COPY server/package.json ./
RUN npm install --no-audit --no-fund
COPY server/prisma ./prisma
COPY server/tsconfig.json ./
COPY server/src ./src
RUN npx prisma generate && npx tsc -p tsconfig.json && npm prune --omit=dev && npm install --no-save prisma@5.22.0

FROM node:20-alpine
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY server/package.json ./
USER node
EXPOSE 4000 4100
CMD ["sh", "-c", "npx prisma db push --skip-generate && node dist/index.js"]
