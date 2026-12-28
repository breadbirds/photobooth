'use client';

import { FilesetResolver, GestureRecognizer, type GestureRecognizerResult, type NormalizedLandmark } from "@mediapipe/tasks-vision";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import Countdown from "./Countdown";
import { displayFont, drawFrame, getTitleSize, loadStickerImage, prepareFrame } from "./frame";
import { logEvent } from "./log";
import { playShutterSound } from "./shutterSound";
import { recordFrames } from "./timelapse";

type CameraProps = {
  onCapture: (image: string, frames: Blob[]) => void;
};

type ScreenState = "camera" | "countdown";

type Landmark = Pick<NormalizedLandmark, "x" | "y">;

const VIDEO_WIDTH = 1280;
const VIDEO_HEIGHT = 720;
const FPS_LOG_INTERVAL_MS = 60000;
const V_TRIGGER_DELAY_MS = 300;
const COUNTDOWN_START = 3;
const MAX_STICKERS = 20;
const STICKER_SCALE = 0.14; // 화면 짧은 변 대비 스티커 크기 (미리보기 = 사진)
const HEART_BURST_DURATION_MS = 2800;
const HEART_BURST_INTERVAL_MS = 1400;
const HEART_HAND_WIDTH = 0.08; // 이보다 가까우면 같은 손으로 본다(카메라 가로 대비)
const GESTURE_SCORE_THRESHOLD = 0.65;
// 교실 인터넷이 외부 주소를 막아도 되도록 손 인식 파일을 직접 제공한다.
const GESTURE_RECOGNIZER_MODEL = "/mediapipe/gesture_recognizer.task";
const MEDIAPIPE_WASM_PATH = "/mediapipe/wasm";
const CAMERA_ERRORS: Record<string, string> = {
  NotAllowedError: "카메라가 막혀 있어요. 주소창에서 카메라를 허용해 주세요.",
  NotFoundError: "카메라를 찾지 못했어요. 연결선을 확인해 주세요.",
  NotReadableError: "다른 프로그램이 카메라를 쓰고 있어요. 그 프로그램을 꺼 주세요.",
  Disconnected: "카메라 연결이 끊겼어요. 연결선을 확인해 주세요.",
};
const LOAD_ERROR = "준비하지 못했어요. 인터넷 연결을 확인해 주세요.";
const HEARTS_PER_BURST = 6;
const HEART_SPREAD = 400; // 하트가 퍼지는 가로 폭 (카메라 영상 1280 기준)

type Sticker = {
  id: string;
  label: string;
  src: string;
  scale?: number; // 기본 크기 대비 배율
};

type StickerInstance = {
  id: string;
  stickerId: string;
};

// 떠다니는 스티커의 위치·속도. 매 프레임 바뀌므로 state가 아니라 ref에 두고 DOM에 직접 쓴다.
// x, y: 화면 비율(0~1) / vx, vy: 초당 이동량(짧은 변 대비 비율) / size: 짧은 변 대비 크기
type Motion = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotate: number;
  phase: number;
  movedAt: number;
  image?: HTMLImageElement; // 사진과 타임랩스에 그릴 그림
};

const DRIFT_SPEED = 0.05;
const BOUNCE = 0.25; // 벽에 부딪힌 뒤 남는 속도의 비율
const TITLE_EXIT_SPEED = 0.2; // 축하 문구에 닿은 스티커가 빠져나가는 속도
const CENTER_WIDTH = 0.25; // 사람이 서는 가운데: 화면 중심에서 양옆으로 이만큼
const CENTER_PUSH = 0.15; // 가운데에 들어온 스티커를 양옆으로 미는 힘
const MAX_FLING_SPEED = 1.6;
const FINGERS = [[8, 6], [12, 10], [16, 14], [20, 18]]; // 검지부터 새끼까지 [끝, 마디]
const PALM = 9;
const HAND_RADIUS = 0.03; // 손이 스티커에 닿았다고 보는 거리(짧은 변 대비)
const HAND_FOLLOW_DISTANCE = 0.5; // 이보다 멀리 나타난 손은 다른 손으로 본다(짧은 변 대비)
const HAND_CARRY = 0.65; // 손이 움직인 만큼 중 스티커가 따라가는 비율. 1이면 붙은 것처럼 움직인다.
const HAND_STILL_SPEED = 0.12; // 이보다 느리면 손이 멈춘 것으로 본다.
const HAND_LOG_INTERVAL_MS = 5000; // 쓸어 옮기는 동안 계속 기록하지 않는다.
const SPREAD_PUSH = 0.6; // 겹친 스티커끼리 서로 밀어내는 힘
const THUMB_SPAWN_INTERVAL_MS = 1200;
// 화면에 보여 주는 손 모양 안내
const GESTURE_GUIDE = [
  { emoji: "✌️", label: "찰칵" },
  { emoji: "✊", label: "촬영 취소" },
  { emoji: "👍", label: "스티커 꺼내기" },
  { emoji: "🖐️", label: "스티커 옮기기" },
  { emoji: "🤟", label: "하트" },
];

function placeSticker(element: HTMLElement | undefined, motion: Motion) {
  if (!element) {
    return;
  }

  element.style.left = `${motion.x * 100}%`;
  element.style.top = `${motion.y * 100}%`;
  element.style.rotate = `${motion.rotate}deg`;
}

function drift(motion: Motion) {
  const angle = Math.random() * Math.PI * 2;

  motion.vx = Math.cos(angle) * DRIFT_SPEED;
  motion.vy = Math.sin(angle) * DRIFT_SPEED;
}

type HeartBurst = {
  id: string;
  x: number;
  y: number;
  startedAt: number;
  hearts: { kind: number; x: number; y: number; rise: number; size: number; delay: number }[]; // kind: HEART_IMAGES 번호
};

// px-*.svg 는 scripts/stickers.mjs 로 만든다. cute-*.png 는 AI로 생성한 그림을 오려 내고 노트북만 갤럭시북으로 고친 것이다.
const STICKERS: Sticker[] = [
  { id: "chick", label: "학사모 병아리", src: "/stickers/cute-chick-galaxybook.png" },
  { id: "cat", label: "코딩하는 고양이", src: "/stickers/cute-cat-galaxybook.png" },
  { id: "bear", label: "꽃다발 곰", src: "/stickers/cute-bear.png" },
  { id: "black-cat", label: "검정 고양이", src: "/stickers/px-cat.svg" },
  { id: "penguin", label: "리눅스 펭귄", src: "/stickers/px-penguin.svg" },
  { id: "dino", label: "크롬 공룡", src: "/stickers/px-dino.svg" },
  { id: "android", label: "안드로이드", src: "/stickers/px-android.svg" },
  { id: "ssafy", label: "싸피 로고", src: "/stickers/ssafy.png", scale: 1.6 },
  { id: "grad-cap", label: "졸업모", src: "/stickers/px-grad-cap.svg", scale: 1.2 },
  { id: "clover", label: "네잎클로버", src: "/stickers/px-clover.svg" },
  { id: "heart-pink", label: "분홍 하트", src: "/stickers/px-heart-pink.svg" },
  { id: "heart-sky", label: "하늘 하트", src: "/stickers/px-heart-sky.svg" },
  { id: "bubble", label: "축하해 말풍선", src: "/stickers/px-bubble.svg", scale: 1.5 },
  { id: "404", label: "404", src: "/stickers/px-404.svg", scale: 1.2 },
  { id: "200", label: "200", src: "/stickers/px-200.svg", scale: 1.2 },
  { id: "computer", label: "컴퓨터", src: "/stickers/px-computer.svg" },
  { id: "cursor", label: "마우스 커서", src: "/stickers/px-cursor.svg" },
  { id: "hourglass", label: "모래시계", src: "/stickers/px-hourglass.svg" },
  { id: "claude", label: "클로드", src: "/stickers/px-claude.svg", scale: 0.8 },
  { id: "gpt", label: "지피티", src: "/stickers/px-gpt.svg", scale: 0.8 },
  { id: "github", label: "깃허브", src: "/stickers/px-github.svg", scale: 0.8 },
];

function hasGesture(results: GestureRecognizerResult, gestureName: string) {
  return results.gestures.some((handGestures) =>
    handGestures.some(
      (gesture) => gesture.categoryName === gestureName && gesture.score >= GESTURE_SCORE_THRESHOLD,
    ),
  );
}

function ignoreTfliteInfoLog(args: unknown[]) {
  return args.some(
    (arg) => typeof arg === "string" && arg.includes("Created TensorFlow Lite XNNPACK delegate for CPU"),
  );
}

function recognizeGestureForVideo(gestureRecognizer: GestureRecognizer, video: HTMLVideoElement) {
  const originalConsoleError = console.error;

  console.error = (...args: unknown[]) => {
    if (ignoreTfliteInfoLog(args)) {
      return;
    }

    originalConsoleError(...args);
  };

  try {
    return gestureRecognizer.recognizeForVideo(video, performance.now());
  } finally {
    console.error = originalConsoleError;
  }
}

function findHandByGesture(results: GestureRecognizerResult, gestureName: string) {
  const gestureIndex = results.gestures.findIndex((handGestures) =>
    handGestures.some(
      (gesture) => gesture.categoryName === gestureName && gesture.score >= GESTURE_SCORE_THRESHOLD,
    ),
  );

  return gestureIndex === -1 ? null : results.landmarks[gestureIndex] ?? null;
}

const HEART_IMAGES = ["/stickers/px-burst-empty.svg", "/stickers/px-burst-flat.svg", "/stickers/px-burst-shiny.svg"];
const heartImages: HTMLImageElement[] = [];

function drawHeart(context: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, size: number, alpha: number) {
  const width = size * 1.4;
  const height = (width * image.height) / image.width;

  context.save();
  context.globalAlpha = alpha;
  context.drawImage(image, x - width / 2, y - height / 2, width, height);
  context.restore();
}

function filterActiveHeartBursts(heartBursts: HeartBurst[], now: number) {
  return heartBursts.filter((burst) => now - burst.startedAt < HEART_BURST_DURATION_MS);
}

function drawHeartBursts(
  context: CanvasRenderingContext2D,
  heartBursts: HeartBurst[],
  canvasWidth: number,
  canvasHeight: number,
  now: number,
  mirrorX = false,
) {
  heartBursts.forEach((burst) => {
    burst.hearts.forEach((heart) => {
      const elapsed = now - burst.startedAt - heart.delay;
      const image = heartImages[heart.kind];

      if (elapsed < 0 || !image) {
        return;
      }

      const progress = Math.min(elapsed / (HEART_BURST_DURATION_MS - heart.delay), 1);
      const easeOut = 1 - Math.pow(1 - progress, 2);
      const alpha = progress < 0.04 ? progress / 0.04 : 1 - Math.max(progress - 0.72, 0) / 0.28;
      const burstX = mirrorX ? 1 - burst.x : burst.x;
      const x = burstX * canvasWidth + heart.x * (0.55 + easeOut * 0.45);
      const y = burst.y * canvasHeight + heart.y - heart.rise * easeOut;
      const size = heart.size * (0.45 + easeOut * 0.75);

      drawHeart(context, image, x, y, size, Math.max(alpha, 0));
    });
  });
}

const CONFETTI_COLORS = ["#7fcdf7", "#ff8cc6", "#ffd60a", "#ffffff"];
const CONFETTI = Array.from({ length: 14 }, (_, index) => ({
  color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
  x: (index % 2) * 0.82 + Math.random() * 0.18, // 얼굴을 가리지 않게 양옆에서만 내려온다
  start: Math.random(),
  fallMs: 14000 + Math.random() * 10000, // 위에서 아래까지 내려오는 시간
  size: 0.014 + Math.random() * 0.01, // 짧은 변 대비 크기
  phase: Math.random() * Math.PI * 2,
}));

// 찍고 돌아와도 고른 대로 유지되도록 컴포넌트 밖에 둔다.
let confettiOn = true;

// 시각만으로 위치가 정해져서 화면, 사진, 타임랩스에 똑같이 그려진다.
function drawConfetti(context: CanvasRenderingContext2D, width: number, height: number) {
  if (!confettiOn) {
    return;
  }

  const now = Date.now();
  const unit = Math.min(width, height);

  for (const piece of CONFETTI) {
    const size = unit * piece.size;
    const sway = now / 1100 + piece.phase;
    const y = ((piece.start + now / piece.fallMs) % 1) * 1.1 - 0.05;

    context.save();
    context.translate(piece.x * width + Math.sin(sway) * unit * 0.03, y * height);
    context.rotate(Math.sin(sway * 0.8) * 0.7);
    context.scale(1, 0.3 + 0.7 * Math.abs(Math.cos(sway * 1.3))); // 팔랑거리며 뒤집히는 모습
    context.fillStyle = piece.color;
    context.fillRect(-size / 2, -size * 0.7, size, size * 1.4);
    context.restore();
  }
}

function drawStickers(context: CanvasRenderingContext2D, motions: Iterable<Motion>, width: number, height: number) {
  const unit = Math.min(width, height);

  for (const motion of motions) {
    if (!motion.image) {
      continue;
    }

    const size = unit * motion.size;

    context.save();
    context.translate(width * motion.x, height * motion.y);
    context.rotate((motion.rotate * Math.PI) / 180);
    context.shadowColor = "rgba(0, 0, 0, 0.25)";
    context.shadowBlur = unit / 36;
    context.drawImage(motion.image, -size / 2, -size / 2, size, size);
    context.restore();
  }
}

export default function Camera({ onCapture }: CameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement>(null);
  const frameCanvasRef = useRef<HTMLCanvasElement>(null);
  const confettiCanvasRef = useRef<HTMLCanvasElement>(null);
  const timelapseFramesRef = useRef<Blob[]>([]);
  const stickerListRef = useRef<HTMLDivElement>(null);
  const hasCapturedRef = useRef(false);
  const captureTriggeredRef = useRef(false);
  const vTriggerPendingRef = useRef(false);
  const vTriggerTimeoutRef = useRef<number | null>(null);
  const heartBurstsRef = useRef<HeartBurst[]>([]);
  const dragCenterOffsetRef = useRef({ x: 0, y: 0 });
  const dragStartRef = useRef({ x: 0, y: 0 });
  const hasDraggedRef = useRef(false);
  const motionsRef = useRef(new Map<string, Motion>());
  const stickerElementsRef = useRef(new Map<string, HTMLElement>());
  const lastHandsRef = useRef<{ hands: Landmark[][]; seenAt: number }>({ hands: [], seenAt: 0 });
  const lastHandLogAtRef = useRef(0);
  const lastThumbSpawnAtRef = useRef(0);
  const isDraggingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const activeStickerIdRef = useRef<string | null>(null);
  const stateRef = useRef<ScreenState>("camera");
  const [screenState, setScreenState] = useState<ScreenState>("camera");
  const [countdown, setCountdown] = useState(COUNTDOWN_START);
  const [message, setMessage] = useState("카메라 준비 중…");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [hasConfetti, setHasConfetti] = useState(confettiOn);
  const [stickers, setStickers] = useState<StickerInstance[]>([]);
  const [activeStickerId, setActiveStickerId] = useState<string | null>(null);

  const activeSticker = activeStickerId
    ? stickers.find((sticker) => sticker.id === activeStickerId) ?? null
    : null;

  const selectSticker = useCallback((id: string | null) => {
    setActiveStickerId(id);
    activeStickerIdRef.current = id;
  }, []);

  const addSticker = useCallback((stickerId: string, at?: Landmark) => {
    const id = crypto.randomUUID();
    const asset = STICKERS.find((item) => item.id === stickerId);

    if (!asset) {
      return;
    }

    const motion: Motion = {
      x: at ? Math.min(Math.max(at.x, 0.1), 0.9) : 0.3 + Math.random() * 0.4,
      y: at ? Math.min(Math.max(at.y, 0.1), 0.9) : 0.35 + Math.random() * 0.3,
      vx: 0,
      vy: 0,
      size: STICKER_SCALE * (asset.scale ?? 1),
      rotate: 0,
      phase: Math.random() * Math.PI * 2,
      movedAt: 0,
    };

    logEvent("sticker", { sticker: stickerId, by: at ? "hand" : "touch" });
    drift(motion);
    loadStickerImage(asset.src).then(
      (image) => {
        motion.image = image;
      },
      () => undefined,
    );

    // 가득 차면 가장 먼저 꺼낸 스티커를 치운다. 지금 잡고 있는 것은 남긴다.
    const oldest =
      motionsRef.current.size >= MAX_STICKERS
        ? [...motionsRef.current.keys()].find((key) => key !== activeStickerIdRef.current)
        : undefined;

    if (oldest) {
      motionsRef.current.delete(oldest);
    }

    motionsRef.current.set(id, motion);
    setStickers((current) => [...current.filter((sticker) => sticker.id !== oldest), { id, stickerId }]);
  }, []);

  const removeSticker = useCallback((id: string) => {
    logEvent("sticker_remove");
    motionsRef.current.delete(id);
    setStickers((current) => current.filter((sticker) => sticker.id !== id));
    selectSticker(null);
  }, [selectSticker]);

  const toggleConfetti = () => {
    confettiOn = !confettiOn;
    logEvent("confetti", { on: confettiOn });
    setHasConfetti(confettiOn);
  };

  const clearStickers = useCallback(() => {
    logEvent("sticker_clear", { stickers: motionsRef.current.size });
    motionsRef.current.clear();
    setStickers([]);
    selectSticker(null);
  }, [selectSticker]);

  // 카메라에 잡힌 손으로 스티커를 쓸어 옮기고, 엄지척을 하면 손 위치에 스티커를 꺼낸다.
  const handleHands = useCallback((results: GestureRecognizerResult) => {
    const preview = previewRef.current;
    const video = videoRef.current;

    if (!preview || !video || !video.videoWidth) {
      return;
    }

    const { clientWidth: width, clientHeight: height } = preview;
    const unit = Math.min(width, height);
    // 좌우 반전 + object-cover 로 잘린 영상 좌표를 화면 비율 좌표로 바꾼다.
    const cover = Math.max(width / video.videoWidth, height / video.videoHeight);
    const toScreen = (point: Landmark | undefined) =>
      point
        ? {
            x: ((1 - point.x) * video.videoWidth * cover - (video.videoWidth * cover - width) / 2) / width,
            y: (point.y * video.videoHeight * cover - (video.videoHeight * cover - height) / 2) / height,
          }
        : null;

    const now = performance.now();
    // 빨리 움직이면 손 모양을 잠깐 못 알아보므로 None 도 편 손으로 본다. ✌️ 같은 다른 손 모양에는 스티커가 움직이지 않는다.
    const hands = results.landmarks
      .filter((_, index) =>
        ["Open_Palm", "Pointing_Up", "None"].includes(results.gestures[index]?.[0]?.categoryName ?? "None"),
      )
      .map((hand) => hand.flatMap((point) => toScreen(point) ?? []));
    const { hands: previousHands, seenAt } = lastHandsRef.current;
    const seconds = Math.max((now - seenAt) / 1000, 0.008);

    // 손을 한두 번 놓쳐도 이어서 계산할 수 있게, 보였을 때만 기억한다.
    if (hands.length > 0) {
      lastHandsRef.current = { hands, seenAt: now };
    }

    // 카운트다운 중에는 스티커가 고정된다.
    if (stateRef.current === "countdown") {
      return;
    }

    const distance = (a: Landmark, b: Landmark) => Math.hypot((a.x - b.x) * width, (a.y - b.y) * height) / unit;

    // 손바닥이나 손가락이 닿은 동안만 손을 따라 쓸려 간다. 손보다 조금 느려서 계속 쓸면 미끄러져 빠지고, 손이 멈추면 같이 멈춘다.
    hands.forEach((points) => {
      const previous = previousHands
        .filter((item) => distance(item[PALM], points[PALM]) < HAND_FOLLOW_DISTANCE)
        .sort((a, b) => distance(a[PALM], points[PALM]) - distance(b[PALM], points[PALM]))[0];

      // 끝이 마디보다 손목에서 멀면 편 손가락이다. 주먹은 편 손가락이 없어서 스티커에 닿지 않는다.
      const openTips = FINGERS.filter(
        ([tip, joint]) => distance(points[tip], points[0]) > distance(points[joint], points[0]),
      ).map(([tip]) => tip);

      if (!previous || seconds > 0.2 || openTips.length === 0) {
        return;
      }

      const touching = [PALM, ...openTips];

      motionsRef.current.forEach((motion, id) => {
        // 스티커에 가장 가까운 손가락(또는 손바닥)의 움직임을 따른다.
        const nearest = touching.reduce((best, index) =>
          distance(motion, points[index]) < distance(motion, points[best]) ? index : best,
        );
        const point = points[nearest];
        const before = previous[nearest];

        if (id === activeStickerIdRef.current || distance(motion, point) > motion.size / 2 + HAND_RADIUS) {
          return;
        }

        const handSpeed = distance(point, before) / seconds;

        if (handSpeed < HAND_STILL_SPEED) {
          const slow = Math.min(DRIFT_SPEED / Math.max(Math.hypot(motion.vx, motion.vy), 0.001), 1);

          motion.vx *= slow;
          motion.vy *= slow;
          return;
        }

        const carry = (HAND_CARRY * Math.min(MAX_FLING_SPEED / handSpeed, 1)) / unit / seconds;

        // 인식이 떨려도 덜컹거리지 않게 반씩 섞는다.
        motion.vx = (motion.vx + (point.x - before.x) * width * carry) / 2;
        motion.vy = (motion.vy + (point.y - before.y) * height * carry) / 2;

        if (now - lastHandLogAtRef.current > HAND_LOG_INTERVAL_MS) {
          lastHandLogAtRef.current = now;
          logEvent("hand_move");
        }
      });
    });

    const thumbTip = toScreen(findHandByGesture(results, "Thumb_Up")?.[4]);

    if (thumbTip && Date.now() - lastThumbSpawnAtRef.current > THUMB_SPAWN_INTERVAL_MS) {
      lastThumbSpawnAtRef.current = Date.now();
      addSticker(STICKERS[Math.floor(Math.random() * STICKERS.length)].id, thumbTip);
    }
  }, [addSticker]);

  // dock 스티커를 한 페이지씩 넘긴다. 끝에서 더 넘기면 반대쪽 끝으로 돌아간다.
  const pageStickers = (direction: 1 | -1) => {
    const list = stickerListRef.current;

    if (!list) {
      return;
    }

    logEvent("dock_page");

    const end = list.scrollWidth - list.clientWidth;
    const atEdge = direction === 1 ? list.scrollLeft >= end - 2 : list.scrollLeft <= 2;
    const left = atEdge ? (direction === 1 ? 0 : end) : list.scrollLeft + direction * list.clientWidth;

    list.scrollTo({ left, behavior: "smooth" });
  };

  const showHeartBurst = useCallback((hand: Landmark[]) => {
    const thumbTip = hand[4];
    const indexTip = hand[8];

    if (!thumbTip || !indexTip) {
      return;
    }

    const startedAt = Date.now();
    const x = (thumbTip.x + indexTip.x) / 2;

    // 같은 손에서 방금 나왔으면 잠시 쉰다.
    if (
      heartBurstsRef.current.some(
        (burst) => startedAt - burst.startedAt < HEART_BURST_INTERVAL_MS && Math.abs(burst.x - x) < HEART_HAND_WIDTH,
      )
    ) {
      return;
    }

    logEvent("heart");

    const id = crypto.randomUUID();
    const y = Math.min((thumbTip.y + indexTip.y) / 2 + 0.08, 0.82);

    // 가로로 고르게 나눈 자리마다 하나씩, 높이와 시간은 제각각으로 흩어 놓는다.
    const hearts = Array.from({ length: HEARTS_PER_BURST }, (_, index) => ({
      kind: Math.floor(Math.random() * HEART_IMAGES.length),
      x: ((index + Math.random()) / HEARTS_PER_BURST - 0.5) * HEART_SPREAD,
      y: (Math.random() - 0.5) * 100,
      rise: 110 + Math.random() * 130,
      size: 22 + Math.random() * 9,
      delay: index % 3 === 0 ? 0 : Math.random() * 500, // 두 개는 손 모양을 알아본 순간 바로 나온다.
    }));

    heartBurstsRef.current = [...heartBurstsRef.current, { id, x, y, startedAt, hearts }];
  }, []);

  const updateStickerPosition = useCallback((clientX: number, clientY: number) => {
    const preview = previewRef.current;
    const activeStickerInstanceId = activeStickerIdRef.current;
    const motion = activeStickerInstanceId ? motionsRef.current.get(activeStickerInstanceId) : undefined;

    if (!preview || !activeStickerInstanceId || !motion) {
      return;
    }

    if (Math.hypot(clientX - dragStartRef.current.x, clientY - dragStartRef.current.y) > 8) {
      hasDraggedRef.current = true;
    }

    const bounds = preview.getBoundingClientRect();
    const unit = Math.min(bounds.width, bounds.height);
    const half = (unit * motion.size) / 2;

    const nextX = Math.min(
      Math.max(clientX - bounds.left - dragCenterOffsetRef.current.x, half),
      bounds.width - half,
    ) / bounds.width;
    const nextY = Math.min(
      Math.max(clientY - bounds.top - dragCenterOffsetRef.current.y, half),
      bounds.height - half,
    ) / bounds.height;

    // 손을 뗄 때 던지는 방향으로 날아가도록 끄는 속도를 기억해 둔다.
    const now = performance.now();
    const seconds = Math.max((now - motion.movedAt) / 1000, 0.008);

    motion.vx = ((nextX - motion.x) * bounds.width) / unit / seconds;
    motion.vy = ((nextY - motion.y) * bounds.height) / unit / seconds;
    motion.movedAt = now;
    motion.x = nextX;
    motion.y = nextY;
    placeSticker(stickerElementsRef.current.get(activeStickerInstanceId), motion);
  }, []);

  const beginStickerDrag = useCallback((clientX: number, clientY: number, pointerId: number, stickerId: string) => {
    const preview = previewRef.current;
    const motion = motionsRef.current.get(stickerId);

    if (!preview || !motion) {
      return;
    }

    const bounds = preview.getBoundingClientRect();

    selectSticker(stickerId);
    activePointerIdRef.current = pointerId;
    isDraggingRef.current = true;
    hasDraggedRef.current = false;
    dragStartRef.current = { x: clientX, y: clientY };
    motion.movedAt = performance.now();
    dragCenterOffsetRef.current = {
      x: clientX - (bounds.left + bounds.width * motion.x),
      y: clientY - (bounds.top + bounds.height * motion.y),
    };
  }, [selectSticker]);

  // 끌다가 놓으면 던진 방향으로 다시 떠다니고, 톡 누르기만 하면 멈춘 채 선택된다(× 로 지울 수 있게).
  const stopDragging = useCallback(() => {
    if (!isDraggingRef.current) {
      return;
    }

    isDraggingRef.current = false;
    activePointerIdRef.current = null;

    const motion = activeStickerIdRef.current ? motionsRef.current.get(activeStickerIdRef.current) : undefined;

    if (!motion || !hasDraggedRef.current) {
      return;
    }

    logEvent("sticker_drag");

    const speed = Math.hypot(motion.vx, motion.vy);

    if (performance.now() - motion.movedAt > 100 || speed < DRIFT_SPEED) {
      drift(motion);
    } else if (speed > MAX_FLING_SPEED) {
      motion.vx *= MAX_FLING_SPEED / speed;
      motion.vy *= MAX_FLING_SPEED / speed;
    }

    selectSticker(null);
  }, [selectSticker]);

  // 화면에 보이는 그대로(카메라, 하트, 축하 문구, 스티커) 그린다. 사진과 타임랩스가 함께 쓴다.
  const drawScene = useCallback((context: CanvasRenderingContext2D, width: number, height: number) => {
    const video = videoRef.current;

    if (!video || !video.videoWidth) {
      return;
    }

    const { videoWidth, videoHeight } = video;
    const scale = Math.max(width / videoWidth, height / videoHeight);
    const left = (width - videoWidth * scale) / 2;
    const top = (height - videoHeight * scale) / 2;

    context.save();
    context.translate(left, top);
    context.scale(scale, scale);
    context.save();
    context.translate(videoWidth, 0);
    context.scale(-1, 1);
    context.drawImage(video, 0, 0);
    context.restore();
    drawHeartBursts(context, heartBurstsRef.current, videoWidth, videoHeight, Date.now(), true);
    context.restore();
    drawConfetti(context, width, height);
    drawFrame(context, width, height);
    drawStickers(context, motionsRef.current.values(), width, height);
  }, []);

  const capture = useCallback(() => {
    if (hasCapturedRef.current) {
      return;
    }

    const video = videoRef.current;
    const canvas = captureCanvasRef.current;
    const preview = previewRef.current;

    if (!video || !canvas || !preview) {
      return;
    }

    // 화면에 보이는 영역(object-cover)과 똑같이 잘라서 저장한다.
    const videoWidth = video.videoWidth || VIDEO_WIDTH;
    const videoHeight = video.videoHeight || VIDEO_HEIGHT;
    const bounds = preview.getBoundingClientRect();
    const displayAspect = bounds.width / bounds.height;

    canvas.width = Math.round(Math.min(videoWidth, videoHeight * displayAspect));
    canvas.height = Math.round(Math.min(videoHeight, videoWidth / displayAspect));

    const context = canvas.getContext("2d");

    if (!context) {
      return;
    }

    playShutterSound();
    logEvent("shoot", { stickers: motionsRef.current.size, confetti: confettiOn });

    void prepareFrame().then(() => {
      drawScene(context, canvas.width, canvas.height);
      hasCapturedRef.current = true;
      onCapture(canvas.toDataURL("image/jpeg", 0.85), [...timelapseFramesRef.current]);
    });
  }, [drawScene, onCapture]);

  const startCountdown = useCallback(() => {
    if (vTriggerTimeoutRef.current) {
      window.clearTimeout(vTriggerTimeoutRef.current);
      vTriggerTimeoutRef.current = null;
    }

    vTriggerPendingRef.current = false;

    logEvent("countdown");
    stateRef.current = "countdown";
    captureTriggeredRef.current = false;
    setScreenState("countdown");
    setCountdown(COUNTDOWN_START);
    setMessage("준비~ 주먹 쥐면 취소");
  }, []);

  const cancelCountdown = useCallback(() => {
    if (vTriggerTimeoutRef.current) {
      window.clearTimeout(vTriggerTimeoutRef.current);
      vTriggerTimeoutRef.current = null;
    }

    vTriggerPendingRef.current = false;

    logEvent("cancel");
    stateRef.current = "camera";
    setScreenState("camera");
    setCountdown(COUNTDOWN_START);
    setMessage("취소했어요");
  }, []);

  useEffect(() => {
    if (screenState !== "countdown") {
      return;
    }

    const interval = window.setInterval(() => {
      setCountdown((current) => {
        if (current <= 1) {
          window.clearInterval(interval);
          setMessage("찰칵!");
          return 0;
        }

        return current - 1;
      });
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, [capture, screenState]);

  useEffect(() => {
    if (screenState !== "countdown" || countdown !== 0 || captureTriggeredRef.current) {
      return;
    }

    captureTriggeredRef.current = true;
    stateRef.current = "camera";
    capture();
  }, [capture, countdown, screenState]);

  useEffect(() => {
    if (videoRef.current && previewRef.current) {
      return recordFrames(videoRef.current, previewRef.current, timelapseFramesRef.current, drawScene);
    }
  }, [drawScene]);

  // 스티커와 색종이를 둥둥 떠다니게 한다. 겹치면 서로 비키고, 벽에 닿으면 살살 튕기고, 축하 문구는 피하고, 화면 가운데는 가끔만 지나가고, 던진 속도는 서서히 기본 속도로 줄어든다.
  useEffect(() => {
    let animationFrameId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const seconds = Math.min((now - last) / 1000, 0.05);
      const preview = previewRef.current;

      last = now;

      if (preview) {
        const { clientWidth: width, clientHeight: height } = preview;
        const unit = Math.min(width, height);
        const title = getTitleSize(width, height);

        const motions = [...motionsRef.current];

        // 겹친 스티커는 서로 살살 밀어내서 뭉치지 않게 한다.
        motions.forEach(([, a], index) => {
          motions.slice(index + 1).forEach(([, b]) => {
            const dx = ((b.x - a.x) * width) / unit;
            const dy = ((b.y - a.y) * height) / unit;
            const gap = Math.hypot(dx, dy);
            const overlap = 1 - gap / ((a.size + b.size) / 2);

            if (overlap > 0) {
              const angle = gap > 0.001 ? Math.atan2(dy, dx) : a.phase;
              const push = SPREAD_PUSH * overlap * seconds;

              a.vx -= Math.cos(angle) * push;
              a.vy -= Math.sin(angle) * push;
              b.vx += Math.cos(angle) * push;
              b.vy += Math.sin(angle) * push;
            }
          });
        });

        motions.forEach(([id, motion]) => {
          if (id !== activeStickerIdRef.current && stateRef.current !== "countdown") {
            const halfX = (motion.size * unit) / 2 / width;
            const halfY = (motion.size * unit) / 2 / height;
            const speed = Math.hypot(motion.vx, motion.vy);

            if (speed > DRIFT_SPEED) {
              const slow = Math.max(DRIFT_SPEED / speed, 1 - 1.5 * seconds);

              motion.vx *= slow;
              motion.vy *= slow;
            }

            const fromCenter = motion.x - 0.5;

            // 스티커마다 돌아가며 가끔은 밀지 않아서 가운데를 지나간다.
            if (Math.abs(fromCenter) < CENTER_WIDTH && Math.sin(now / 15000 + motion.phase) < 0.8) {
              motion.vx += (fromCenter < 0 ? -1 : 1) * CENTER_PUSH * (1 - Math.abs(fromCenter) / CENTER_WIDTH) * seconds;
            }

            // 축하 문구에 닿으면 가까운 쪽(옆이나 아래)으로 부드럽게 돌아 나간다.
            const insideX = title.width / 2 / width + halfX - Math.abs(fromCenter);
            const insideY = title.height / height + halfY - motion.y;

            if (insideX > 0 && insideY > 0) {
              if (insideX * width < insideY * height) {
                motion.vx = (fromCenter < 0 ? -1 : 1) * Math.max(Math.abs(motion.vx) * BOUNCE, TITLE_EXIT_SPEED);
              } else {
                motion.vy = Math.max(Math.abs(motion.vy) * BOUNCE, TITLE_EXIT_SPEED);
              }
            }

            motion.x += (motion.vx * unit * seconds) / width;
            motion.y += (motion.vy * unit * seconds) / height;

            const hitX = motion.x < halfX || motion.x > 1 - halfX;
            const hitY = motion.y < halfY || motion.y > 1 - halfY;

            if (hitX || hitY) {
              const soft = Math.min(Math.max(BOUNCE, DRIFT_SPEED / Math.hypot(motion.vx, motion.vy)), 1);

              motion.x = Math.min(Math.max(motion.x, halfX), 1 - halfX);
              motion.y = Math.min(Math.max(motion.y, halfY), 1 - halfY);
              motion.vx *= hitX ? -soft : soft;
              motion.vy *= hitY ? -soft : soft;
            }

            motion.rotate = Math.sin(now / 700 + motion.phase) * 8;
          }

          placeSticker(stickerElementsRef.current.get(id), motion);
        });

        const canvas = confettiCanvasRef.current;
        const context = canvas?.getContext("2d");

        if (canvas && context) {
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }

          context.clearRect(0, 0, width, height);
          drawConfetti(context, width, height);
        }
      }

      animationFrameId = window.requestAnimationFrame(tick);
    };

    animationFrameId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
    };
  }, []);

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      if (!isDraggingRef.current || activePointerIdRef.current !== event.pointerId) {
        return;
      }

      updateStickerPosition(event.clientX, event.clientY);
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (activePointerIdRef.current === event.pointerId) {
        stopDragging();
      }
    };

    const handlePointerCancel = (event: PointerEvent) => {
      if (activePointerIdRef.current === event.pointerId) {
        stopDragging();
      }
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerCancel);
    };
  }, [stopDragging, updateStickerPosition]);

  useEffect(() => {
    const preview = previewRef.current;
    const canvas = frameCanvasRef.current;

    if (!preview || !canvas) {
      return;
    }

    let ready = false;

    const render = () => {
      const bounds = preview.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;

      canvas.width = Math.round(bounds.width * ratio);
      canvas.height = Math.round(bounds.height * ratio);

      const context = canvas.getContext("2d");

      if (context && ready) {
        drawFrame(context, canvas.width, canvas.height);
      }
    };

    const observer = new ResizeObserver(render);
    observer.observe(preview);
    HEART_IMAGES.forEach((src, index) => {
      loadStickerImage(src).then(
        (image) => {
          heartImages[index] = image;
        },
        () => undefined,
      );
    });
    void prepareFrame().then(() => {
      ready = true;
      render();
    });

    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    let active = true;
    let gestureRecognizer: GestureRecognizer | null = null;
    let stream: MediaStream | null = null;
    let animationFrameId: number | null = null;
    let frames = 0;
    let framesSince = 0;
    const openedAt = performance.now();

    const drawHearts = () => {
      const canvas = canvasRef.current;
      const video = videoRef.current;

      if (!canvas || !video) {
        return;
      }

      canvas.width = video.videoWidth || VIDEO_WIDTH;
      canvas.height = video.videoHeight || VIDEO_HEIGHT;

      const context = canvas.getContext("2d");

      if (!context) {
        return;
      }

      context.clearRect(0, 0, canvas.width, canvas.height);

      const now = Date.now();
      heartBurstsRef.current = filterActiveHeartBursts(heartBurstsRef.current, now);
      drawHeartBursts(context, heartBurstsRef.current, canvas.width, canvas.height, now);
    };

    const handleResults = (results: GestureRecognizerResult) => {
      if (!active || hasCapturedRef.current) {
        return;
      }

      drawHearts();
      handleHands(results);
      const hasVictory = hasGesture(results, "Victory");
      const hasClosedFist = hasGesture(results, "Closed_Fist");

      // 여러 명이 함께 하트를 하면 손마다 하트가 나온다.
      results.landmarks.forEach((hand, index) => {
        if (results.gestures[index]?.[0]?.categoryName === "ILoveYou") {
          showHeartBurst(hand);
        }
      });

      if (stateRef.current === "countdown") {
        if (hasClosedFist) {
          cancelCountdown();
        }
        return;
      }

      if (!hasVictory) {
        if (!vTriggerPendingRef.current) {
          setMessage("");
        }
        return;
      }

      if (stateRef.current === "camera") {
        if (!vTriggerPendingRef.current) {
          vTriggerPendingRef.current = true;
          setMessage("브이 인식!");
          vTriggerTimeoutRef.current = window.setTimeout(() => {
            vTriggerTimeoutRef.current = null;
            if (stateRef.current === "camera" && vTriggerPendingRef.current) {
              startCountdown();
            }
          }, V_TRIGGER_DELAY_MS);
        }
      }
    };

    const showCameraError = (name: string) => {
      logEvent("camera_error", { name });
      setError(CAMERA_ERRORS[name] ?? LOAD_ERROR);
    };

    const setup = async () => {
      try {
        const video = videoRef.current;

        if (!video) {
          return;
        }

        const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_PATH);
        gestureRecognizer = await GestureRecognizer.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: GESTURE_RECOGNIZER_MODEL,
          },
          runningMode: "VIDEO",
          numHands: 2, // 늘릴수록 단체 사진에서 느려진다. 손 하나에 약 13ms.
          minHandDetectionConfidence: 0.7,
          minHandPresenceConfidence: 0.7,
          minTrackingConfidence: 0.7,
          cannedGesturesClassifierOptions: {
            scoreThreshold: GESTURE_SCORE_THRESHOLD,
          },
        });

        if (!active) {
          gestureRecognizer.close();
          return;
        }

        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: VIDEO_WIDTH,
            height: VIDEO_HEIGHT,
          },
          audio: false,
        });

        // 준비하는 사이 화면이 바뀌었으면 방금 켠 카메라를 끈다.
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        stream.getVideoTracks()[0]?.addEventListener("ended", () => {
          if (active) {
            showCameraError("Disconnected");
          }
        });
        video.srcObject = stream;
        await video.play();

        framesSince = performance.now();
        logEvent("ready", { ms: Math.round(framesSince - openedAt) });

        const recognizeFrame = () => {
          if (!active || !gestureRecognizer || !videoRef.current) {
            return;
          }

          if (videoRef.current.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            handleResults(recognizeGestureForVideo(gestureRecognizer, videoRef.current));
          }

          // 노트북이 버거워하는지 알 수 있게 1분마다 초당 인식 횟수를 남긴다.
          frames += 1;
          const elapsed = performance.now() - framesSince;

          if (elapsed > FPS_LOG_INTERVAL_MS) {
            logEvent("fps", { fps: Math.round((frames * 1000) / elapsed) });
            frames = 0;
            framesSince = performance.now();
          }

          animationFrameId = window.requestAnimationFrame(recognizeFrame);
        };

        recognizeFrame();
      } catch (reason) {
        if (active) {
          showCameraError(reason instanceof Error ? reason.name : "unknown");
        }
      }
    };

    setup();

    return () => {
      active = false;
      if (vTriggerTimeoutRef.current) {
        window.clearTimeout(vTriggerTimeoutRef.current);
        vTriggerTimeoutRef.current = null;
      }
      if (animationFrameId) {
        window.cancelAnimationFrame(animationFrameId);
      }
      stream?.getTracks().forEach((track) => {
        track.stop();
      });
      gestureRecognizer?.close();
    };
  }, [attempt, cancelCountdown, handleHands, showHeartBurst, startCountdown]);

  return (
    <div
      ref={previewRef}
      onPointerDown={() => selectSticker(null)}
      className="relative h-dvh w-screen overflow-hidden bg-zinc-950"
    >
      <video
        ref={videoRef}
        className="h-full w-full scale-x-[-1] object-cover"
        playsInline
        muted
      />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full scale-x-[-1] object-cover" />
      <canvas ref={confettiCanvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      <canvas ref={frameCanvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      {stickers.map((sticker) => {
        const stickerAsset = STICKERS.find((item) => item.id === sticker.stickerId);

        if (!stickerAsset) {
          return null;
        }

        const size = STICKER_SCALE * (stickerAsset.scale ?? 1) * 100;
        const isActiveSticker = activeSticker?.id === sticker.id;

        return (
          <div
            key={sticker.id}
            ref={(element) => {
              const motion = motionsRef.current.get(sticker.id);

              if (element && motion) {
                stickerElementsRef.current.set(sticker.id, element);
                placeSticker(element, motion);
              } else {
                stickerElementsRef.current.delete(sticker.id);
              }
            }}
            style={{ width: `${size}vmin`, height: `${size}vmin` }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 ${isActiveSticker ? "z-30" : "z-20"}`}
          >
            <button
              type="button"
              aria-label={`${stickerAsset.label} 스티커 옮기기`}
              onPointerDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
                event.currentTarget.setPointerCapture(event.pointerId);
                beginStickerDrag(event.clientX, event.clientY, event.pointerId, sticker.id);
              }}
              onPointerUp={() => {
                stopDragging();
              }}
              onPointerCancel={() => {
                stopDragging();
              }}
              onLostPointerCapture={() => {
                stopDragging();
              }}
              className={`h-full w-full touch-none cursor-grab rounded-[2vmin] drop-shadow-[0_4px_10px_rgba(0,0,0,0.25)] active:cursor-grabbing ${
                isActiveSticker ? "outline-dashed outline-[3px] outline-white" : ""
              }`}
            >
              <Image
                src={stickerAsset.src}
                alt={stickerAsset.label}
                width={512}
                height={512}
                draggable={false}
                className="h-full w-full object-contain"
              />
            </button>
            {isActiveSticker ? (
              <button
                type="button"
                aria-label={`${stickerAsset.label} 스티커 지우기`}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => removeSticker(sticker.id)}
                className="absolute -right-[1.5vmin] -top-[1.5vmin] flex h-[5vmin] min-h-10 w-[5vmin] min-w-10 items-center justify-center rounded-full border-[3px] border-[#1d1b4b] bg-[#ff4fa0] text-[max(1.25rem,3vmin)] font-bold leading-none text-white shadow-[0_3px_0_#1d1b4b]"
              >
                ×
              </button>
            ) : null}
          </div>
        );
      })}
      {screenState === "countdown" ? <Countdown value={countdown} /> : null}
      <canvas ref={captureCanvasRef} className="hidden" />
      <div className="pointer-events-none absolute inset-x-0 bottom-[2vmin] z-40 flex flex-col items-center gap-[1vmin]">
        {/* 테두리와 그림자는 누를 수 있는 것에만 쓴다. 안내 문구와 손 모양 안내에는 넣지 않는다. */}
        {error || message ? (
          <p className={`${displayFont.className} kitsch-text text-[max(1.25rem,3.4vmin)] leading-none ${error ? "text-[#ff3b5c]" : "text-[#ff4fa0]"}`}>
            {error || message}
          </p>
        ) : null}
        {error ? (
          <button
            type="button"
            onClick={() => {
              setError("");
              setMessage("카메라 준비 중…");
              setAttempt((current) => current + 1);
            }}
            className={`${displayFont.className} dock-button pointer-events-auto bg-[#ffd60a]`}
          >
            다시 시도
          </button>
        ) : null}
        {/* 찍는 순간에는 화면을 비운다. */}
        {screenState === "countdown" ? null : (
          <>
            <ul className={`${displayFont.className} flex max-w-[96vw] flex-wrap items-center justify-center gap-x-[1.8vmin] rounded-full bg-[#f0f0f0] px-[2.4vmin] py-[0.5vmin] text-[max(1rem,2.2vmin)] text-[#1d1b4b]`}>
              {GESTURE_GUIDE.map((gesture) => (
                <li key={gesture.label} className="flex items-center gap-[0.3vmin]">
                  {/* 이모지 글꼴을 직접 지정해야 글자와 세로 중심이 맞는다. */}
                  <span className="w-[1.25em] text-center font-['Apple_Color_Emoji','Segoe_UI_Emoji','Noto_Color_Emoji'] text-[1.25em] leading-none">
                    {gesture.emoji}
                  </span>
                  {gesture.label}
                </li>
              ))}
            </ul>
            <div className="relative">
              <div className="pointer-events-auto absolute right-full top-1/2 mr-[1.5vmin] -translate-y-1/2">
                <button type="button" onClick={toggleConfetti} className={`${displayFont.className} dock-button whitespace-nowrap bg-white leading-tight`}>
                  컨페티
                  <br />
                  {hasConfetti ? "끄기" : "켜기"}
                </button>
              </div>
              <div className="dock">
                <button type="button" aria-label="이전 스티커" onClick={() => pageStickers(-1)} className="dock-button bg-[#c9b0ff]">
                  ◀
                </button>
                {/* 한 페이지에 11개(6.8vmin × 11). 손으로 밀어서 넘길 수도 있다. */}
                <div
                  ref={stickerListRef}
                  className="flex w-[min(74.8vmin,60vw)] snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
                >
                  {STICKERS.map((sticker) => (
                    <button
                      key={sticker.id}
                      type="button"
                      aria-label={`${sticker.label} 스티커 붙이기`}
                      onClick={() => addSticker(sticker.id)}
                      className="h-[6.2vmin] w-[6.8vmin] shrink-0 snap-start px-[0.4vmin] transition active:scale-95"
                    >
                      <Image
                        src={sticker.src}
                        alt={sticker.label}
                        width={512}
                        height={512}
                        loading="eager"
                        draggable={false}
                        className="h-full w-full object-contain"
                      />
                    </button>
                  ))}
                </div>
                <button type="button" aria-label="다음 스티커" onClick={() => pageStickers(1)} className="dock-button bg-[#c9b0ff]">
                  ▶
                </button>
              </div>
              {/* dock 밖에 띄워서, 나타나도 스티커 줄이 가운데에 그대로 있게 한다. */}
              {stickers.length > 0 ? (
                <div className="pointer-events-auto absolute left-full top-1/2 ml-[1.5vmin] -translate-y-1/2">
                  <button type="button" onClick={clearStickers} className={`${displayFont.className} dock-button whitespace-nowrap bg-white leading-tight`}>
                    스티커
                    <br />
                    모두 지우기
                  </button>
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
