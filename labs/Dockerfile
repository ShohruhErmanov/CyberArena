FROM node:20-alpine
WORKDIR /lab
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm cache clean --force
COPY server.js lib.js ./
COPY apps ./apps
ENV NODE_ENV=development CYBERARENA_CONTAINER=1 PORT=8080
USER node
EXPOSE 8080
CMD ["node", "server.js"]
