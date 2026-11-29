FROM node:20-alpine AS builder

WORKDIR /app

# Copy package manifests
COPY package*.json ./
COPY shared/package*.json ./shared/
COPY server/package*.json ./server/
COPY client/package*.json ./client/

# Install dependencies
RUN npm install
RUN cd shared && npm install
RUN cd server && npm install
RUN cd client && npm install

# Copy sources
COPY shared/ ./shared/
COPY server/ ./server/
COPY client/ ./client/

# Build all packages
RUN cd shared && npm run build
RUN cd client && npm run build
RUN cd server && npm run build

FROM node:20-alpine AS runner

WORKDIR /app

COPY --from=builder /app/package*.json ./
COPY --from=builder /app/shared/package*.json ./shared/
COPY --from=builder /app/shared/dist ./shared/dist
COPY --from=builder /app/server/package*.json ./server/
COPY --from=builder /app/server/node_modules ./server/node_modules
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/client/dist ./client/dist

EXPOSE 4001
ENV PORT=4001
ENV NODE_ENV=production

CMD ["node", "server/dist/index.js"]
