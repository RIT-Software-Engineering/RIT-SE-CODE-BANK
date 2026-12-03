FROM node:20

WORKDIR /app

# Copy root workspace manifests
COPY package.json package-lock.json ./

# Copy workspace package manifests
COPY apps/peereval/peereval-app/package.json ./apps/peereval/peereval-app/
COPY packages/peereval-components/package.json ./packages/peereval-components/

# Install workspace dependencies
RUN npm ci

# Copy application and shared component source
COPY apps/peereval/peereval-app ./apps/peereval/peereval-app
COPY packages/peereval-components ./packages/peereval-components

# Next.js environment variables must be available during build
ARG NEXT_PUBLIC_API_URL
ARG NEXT_BASE_PATH=/peereval

ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV NEXT_BASE_PATH=${NEXT_BASE_PATH}

# Build the frontend workspace
RUN test -n "$NEXT_PUBLIC_API_URL" && npm run build --workspace=peereval-app

WORKDIR /app/apps/peereval/peereval-app

ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0

EXPOSE 3000

CMD ["npm", "run", "start"]