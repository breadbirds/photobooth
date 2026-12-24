// 오라클 서버에서 도는 사진 저장소. Vercel의 /api/upload, /api/download 만 토큰으로 접속한다.
import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage } from "node:http";
import { createClient } from "redis";

const PORT = 8793;
const MAX_BYTES = 5 * 1024 * 1024;
const TTL_SECONDS = 70; // QR 모달 60초 + 마지막 순간 스캔 여유 10초
const PHOTO_PATH = /^\/photos\/([0-9a-f-]{36})$/;

const readSecret = (name: string) => readFileSync(`/run/secrets/${name}`, "utf8").trim();
const sha256 = (value: string) => createHash("sha256").update(value).digest();
const expectedAuth = sha256(`Bearer ${readSecret("token")}`);

const redis = createClient({
  url: "redis://redis:6379",
  password: readSecret("password"),
  disableOfflineQueue: true, // Redis가 끊기면 기다리지 않고 바로 실패를 알린다.
});

redis.on("error", (error) => console.error("Redis error:", error));

async function readBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;

    if (size > MAX_BYTES) {
      return null;
    }

    chunks.push(chunk);
  }

  return Buffer.concat(chunks);
}

const server = createServer(async (request, response) => {
  const reply = (status: number) => response.writeHead(status).end();

  try {
    if (!timingSafeEqual(sha256(request.headers.authorization ?? ""), expectedAuth)) {
      return reply(401);
    }

    const id = PHOTO_PATH.exec(request.url ?? "")?.[1];

    if (!id) {
      return reply(404);
    }

    if (request.method === "PUT") {
      const body = await readBody(request);

      if (!body?.length) {
        return reply(body ? 400 : 413);
      }

      await redis.setEx(`photo:${id}`, TTL_SECONDS, body.toString("base64"));
      return reply(204);
    }

    if (request.method === "GET") {
      const photo = await redis.get(`photo:${id}`);

      if (!photo) {
        return reply(404);
      }

      return response.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "no-store" }).end(Buffer.from(photo, "base64"));
    }

    return reply(405);
  } catch (error) {
    console.error("Request failed:", error);
    return reply(500);
  }
});

await redis.connect();
server.listen(PORT);
process.on("SIGTERM", () => process.exit(0));
