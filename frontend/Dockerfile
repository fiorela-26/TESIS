FROM node:20-bullseye AS base
WORKDIR /app

COPY package.json ./

RUN npm install lightningcss-linux-x64-gnu @tailwindcss/oxide-linux-x64-gnu --save-optional && \
    npm install

COPY . .

EXPOSE 3000
CMD ["npm","run","dev"]