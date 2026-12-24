// 오라클 서버에서 도는 사진·영상 저장소. Vercel의 API만 토큰으로 접속한다.
import { execFile } from "node:child_process";
import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage } from "node:http";
import { promisify } from "node:util";
import { createClient } from "redis";

const PORT = 8793;
const MAX_BYTES = 5 * 1024 * 1024;
const TTL_SECONDS = 70; // QR 모달 60초 + 마지막 순간 스캔 여유 10초
const FILE_PATH = /^\/(photo|video)s\/([0-9a-f-]{36})$/;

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

const run = promisify(execFile);

// 크롬이 녹화한 조각난 mp4를 아이폰 앨범에 저장되는 일반 mp4로 다시 포장한다. 화질은 그대로다.
async function repackVideo(id: string, video: Buffer) {
  const input = `/tmp/${id}.in.mp4`;
  const output = `/tmp/${id}.mp4`;

  try {
    await writeFile(input, video);
    await run("ffmpeg", ["-v", "error", "-y", "-protocol_whitelist", "file", "-f", "mp4", "-i", input, "-c", "copy", "-movflags", "+faststart", output], {
      timeout: 5000,
    });
    return await readFile(output);
  } finally {
    await Promise.all([rm(input, { force: true }), rm(output, { force: true })]);
  }
}

// 코어가 하나뿐이라 영상은 한 번에 하나씩 처리한다.
let queue: Promise<unknown> = Promise.resolve();

function enqueueRepack(id: string, video: Buffer) {
  const result = queue.then(() => repackVideo(id, video));

  queue = result.catch(() => undefined);
  return result;
}

const server = createServer(async (request, response) => {
  const reply = (status: number) => response.writeHead(status).end();

  try {
    if (!timingSafeEqual(sha256(request.headers.authorization ?? ""), expectedAuth)) {
      return reply(401);
    }

    const match = FILE_PATH.exec(request.url ?? "");

    if (!match) {
      return reply(404);
    }

    const [, kind, id] = match;
    const key = `${kind}:${id}`;

    if (request.method === "PUT") {
      const body = await readBody(request);

      if (!body?.length) {
        return reply(body ? 400 : 413);
      }

      const file = kind === "video" ? await enqueueRepack(id, body) : body;

      await redis.setEx(key, TTL_SECONDS, file.toString("base64"));
      return reply(204);
    }

    if (request.method === "GET") {
      const file = await redis.get(key);

      if (!file) {
        return reply(404);
      }

      return response.writeHead(200, { "Content-Type": kind === "photo" ? "image/jpeg" : "video/mp4", "Cache-Control": "no-store" }).end(Buffer.from(file, "base64"));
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
