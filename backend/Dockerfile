# -------------------------------------------------
# Dockerfile for the Backend (NestJS) - desarrollo
# -------------------------------------------------
FROM node:20-slim
WORKDIR /app

# Prisma necesita openssl
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

# Instala TODAS las dependencias (incluye @nestjs/cli y prisma)
COPY package*.json ./
RUN npm install

COPY . .

EXPOSE 3000

# Regenera el cliente de Prisma para Linux y arranca con hot-reload
CMD ["sh", "-c", "npx prisma generate && npm run start:dev"]