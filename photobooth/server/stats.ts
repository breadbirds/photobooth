// 사용 기록 요약. 서버에서: docker exec photobooth-api node stats.ts [2026-12-29]
import { readFileSync } from "node:fs";

type Row = Record<string, string | number | boolean> & { at: string; event: string };

const day = process.argv[2]; // 한국 날짜. 없으면 전체.
const toKorea = (at: string) => new Date(Date.parse(at) + 9 * 3600_000).toISOString();
const rows = readFileSync(process.env.LOG_FILE ?? "/logs/events.jsonl", "utf8")
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line) as Row)
  .filter((row) => !day || toKorea(row.at).startsWith(day));

const of = (event: string) => rows.filter((row) => row.event === event);
const count = (list: Row[], key: string) => {
  const counts = new Map<string, number>();

  list.forEach((row) => counts.set(String(row[key]), (counts.get(String(row[key])) ?? 0) + 1));
  return [...counts].sort((a, b) => b[1] - a[1]).map(([name, total]) => `${name} ${total}`).join(", ") || "-";
};
const spread = (list: Row[], key: string, unit = "") => {
  const values = list.map((row) => Number(row[key])).filter(Number.isFinite).sort((a, b) => a - b);
  const at = (ratio: number) => values[Math.min(Math.floor(values.length * ratio), values.length - 1)];

  return values.length ? `보통 ${at(0.5)}${unit}, 느린 5% ${at(0.95)}${unit}, 최대 ${values.at(-1)}${unit}` : "-";
};
const unique = (list: Row[], key: string) => new Set(list.map((row) => row[key])).size;
const print = (title: string, lines: [string, string | number][]) => {
  console.log(`\n[${title}]`);
  lines.forEach(([name, value]) => console.log(`  ${name}: ${value}`));
};

const shots = of("shoot");
const requests = of("request");
const load = of("server");

print("흐름", [
  ["칠판 수", unique(of("open"), "device")],
  ["카운트다운 시작", `${of("countdown").length} (주먹으로 취소 ${of("cancel").length})`],
  ["촬영", shots.length],
  ["QR 표시", of("qr").length],
  ["휴대폰으로 연 사진", unique(of("phone_open"), "photo")],
  ["저장 누른 사진", unique([...of("save_photo"), ...of("save_video")], "photo")],
  ["저장 버튼", `사진 ${of("save_photo").length}, 영상 ${of("save_video").length}`],
  ["휴대폰 종류", count(of("phone_open"), "os")],
]);
print("시간대별 촬영", Object.entries(Object.groupBy(shots, (row) => `${toKorea(row.at).slice(5, 13).replace("T", " ")}시`)).map(([hour, list]) => [hour, list?.length ?? 0]));
print("무엇을 썼나", [
  ["스티커 인기", count(of("sticker"), "sticker")],
  ["스티커 꺼낸 방법", count(of("sticker"), "by")],
  ["사진 한 장의 스티커 수", spread(shots, "stickers", "개")],
  ["손하트", of("heart").length],
  ["손으로 스티커 옮기기", of("hand_move").length],
  ["터치로 스티커 끌기", of("sticker_drag").length],
  ["스티커 하나 지우기", of("sticker_remove").length],
  ["모두 지우기", of("sticker_clear").length],
  ["스티커 화살표", of("dock_page").length],
  ["컨페티 버튼", count(of("confetti"), "on")],
  ["QR 팝업 닫기", count(of("qr_close"), "by")],
]);
print("문제", [
  ["카메라 오류", count(of("camera_error"), "name")],
  ["QR 실패", of("upload_failed").length],
  ["영상 못 만듦", of("no_timelapse").length],
  ["휴대폰에서 사진 만료/실패", of("phone_failed").length],
  ["휴대폰에서 영상 못 받음", of("phone_no_video").length],
]);
print("속도", [
  ["촬영 후 QR까지", spread(of("qr"), "ms", "ms")],
  ["페이지 열고 카메라까지", spread(of("ready"), "ms", "ms")],
  ["칠판 손 인식 초당 횟수(가장 느린 기기)", [...new Set(of("fps").map((row) => row.device))].map((device) => Math.min(...of("fps").filter((row) => row.device === device).map((row) => Number(row.fps)))).sort((a, b) => a - b)[0] ?? "-"],
]);
print("서버", [
  ["요청", `${requests.length} (실패 ${requests.filter((row) => Number(row.status) >= 500).length})`],
  ["응답 시간", spread(requests, "ms", "ms")],
  ["영상 처리 시간", spread(requests.filter((row) => row.kind === "video" && row.method === "PUT"), "ms", "ms")],
  ["CPU 부하(1.0이면 꽉 참)", load.length ? Math.max(...load.map((row) => Number(row.load))) : "-"],
  ["남은 메모리 최저", load.length ? `${Math.min(...load.map((row) => Number(row.freeMb)))}MB` : "-"],
]);
