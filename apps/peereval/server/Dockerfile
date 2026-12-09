FROM node:20

WORKDIR /app

# Install backend dependencies
COPY package*.json ./
COPY prisma ./prisma

RUN npm ci

# Generate Prisma Client
RUN npx prisma generate

# Copy the backend application
COPY . .

ENV NODE_ENV=production

EXPOSE 3006

# Apply migrations, seed an empty database, and start the server.
CMD ["sh", "-c", "npx prisma migrate deploy && npm run seed && npm start"]