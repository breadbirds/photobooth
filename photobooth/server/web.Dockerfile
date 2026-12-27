# 맥에서 빌드한 .next/standalone 을 담는다. 이미지 변환기(sharp)만 서버에 맞는 것으로 바꾼다.
FROM node:24-slim
WORKDIR /sharp
RUN npm init -y >/dev/null && npm install sharp@0.34.5
WORKDIR /app
COPY . .
RUN rm -rf node_modules/@img && cp -r /sharp/node_modules/@img node_modules/ && mkdir -p .next/cache && chown node .next/cache
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
USER node
CMD ["node", "server.js"]
