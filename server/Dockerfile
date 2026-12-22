FROM node:20-alpine
WORKDIR /app

# Copy manifests and Prisma schema first for optimal Docker layer caching
COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci --omit=dev && npx prisma generate

COPY src ./src/

# Run as non-root node user for container security
USER node

EXPOSE 5000
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
