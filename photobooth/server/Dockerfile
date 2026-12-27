FROM node:24-alpine
WORKDIR /app
RUN apk add --no-cache ffmpeg
COPY package.json ./
RUN npm install --omit=dev
COPY server.ts stats.ts ./
CMD ["node", "server.ts"]
