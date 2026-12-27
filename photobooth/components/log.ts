// 익명 사용 기록. 사진, 영상, 손 좌표는 보내지 않는다. 모아 두었다가 10초마다 한 번에 보낸다.
type LogData = Record<string, string | number | boolean>;

const FLUSH_MS = 10000;
const MAX_BATCH = 50; // app/api/log 가 한 번에 받는 개수

const queue: LogData[] = [];
let timer = 0;

// 기기마다 임의의 번호를 붙여 칠판별로 구분한다.
function getDevice() {
  try {
    const saved = localStorage.getItem("device") ?? crypto.randomUUID().slice(0, 8);

    localStorage.setItem("device", saved);
    return saved;
  } catch {
    return "unknown";
  }
}

function flush() {
  window.clearTimeout(timer);
  timer = 0;

  while (queue.length > 0) {
    navigator.sendBeacon("/api/log", JSON.stringify(queue.splice(0, MAX_BATCH)));
  }
}

export function logEvent(event: string, data: LogData = {}) {
  if (queue.length === 0 && timer === 0) {
    timer = window.setTimeout(flush, FLUSH_MS);
    // 창을 닫거나 다른 앱으로 넘어가면 바로 보낸다. 같은 함수라 여러 번 등록해도 하나다.
    document.addEventListener("visibilitychange", flushWhenHidden);
  }

  queue.push({ ...data, event, device: getDevice() });
}

function flushWhenHidden() {
  if (document.visibilityState === "hidden") {
    flush();
  }
}
