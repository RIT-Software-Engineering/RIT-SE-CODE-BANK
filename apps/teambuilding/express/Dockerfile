
# Use Node.js as the base image
FROM node:20

# Set the working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy the backend application
COPY . .

# Generate Prisma Client
RUN npx prisma generate

# Document application port
EXPOSE 3000

# Apply migrations, seed the database, and start Express
CMD ["sh", "-c", "npx prisma migrate deploy && npx prisma db seed && npm run dev"]
