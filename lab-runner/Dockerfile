FROM node:20-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src
# Runs as root only to access the Docker socket; exposes no public port.
CMD ["node", "src/index.js"]
