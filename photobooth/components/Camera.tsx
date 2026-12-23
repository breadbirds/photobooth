'use client';

import { FilesetResolver, GestureRecognizer, type GestureRecognizerResult, type NormalizedLandmark } from "@mediapipe/tasks-vision";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import Countdown from "./Countdown";
import { displayFont, drawFrame, loadStickerImage, prepareFrame } from "./frame";

type CameraProps = {
  onCapture: (image: string) => void;
};

type ScreenState = "camera" | "countdown";

type Landmark = Pick<NormalizedLandmark, "x" | "y">;

const VIDEO_WIDTH = 1280;
const VIDEO_HEIGHT = 720;
const V_TRIGGER_DELAY_MS = 300;
const COUNTDOWN_START = 3;
const STICKER_SCALE = 0.18; // 화면 짧은 변 대비 스티커 크기 (미리보기 = 사진)
const HEART_BURST_DURATION_MS = 1000;
const HEART_BURST_INTERVAL_MS = 450;
const GESTURE_SCORE_THRESHOLD = 0.65;
const MEDIAPIPE_TASKS_VERSION = "0.10.35";
const GESTURE_RECOGNIZER_MODEL =
  "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task";
const MEDIAPIPE_WASM_PATH = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_TASKS_VERSION}/wasm`;
const HEART_PARTICLES = [
  { x: -96, y: -80, size: 42, rotate: -18, delay: 0 },
  { x: -48, y: -120, size: 34, rotate: 16, delay: 80 },
  { x: 0, y: -96, size: 54, rotate: -8, delay: 30 },
  { x: 54, y: -128, size: 38, rotate: 20, delay: 130 },
  { x: 98, y: -70, size: 32, rotate: -14, delay: 190 },
] as const;

type Sticker = {
  id: string;
  label: string;
  src: string;
};

type StickerInstance = {
  id: string;
  stickerId: string;
  x: number;
  y: number;
};

type HeartBurst = {
  id: string;
  x: number;
  y: number;
  startedAt: number;
};

const STICKERS: Sticker[] = [
  { id: "heart", label: "하트", src: "/stickers/heart.svg" },
  { id: "sparkle", label: "반짝이", src: "/stickers/sparkle.svg" },
  { id: "flower", label: "꽃", src: "/stickers/flower.svg" },
  { id: "smiley", label: "스마일", src: "/stickers/smiley.svg" },
  { id: "bow", label: "리본", src: "/stickers/bow.svg" },
  { id: "sunglasses", label: "선글라스", src: "/stickers/sunglasses.svg" },
  { id: "cap", label: "학사모", src: "/stickers/cap.svg" },
  { id: "eyes", label: "눈", src: "/stickers/eyes.svg" },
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

function drawHeart(context: CanvasRenderingContext2D, x: number, y: number, size: number, rotate: number, alpha: number) {
  context.save();
  context.translate(x, y);
  context.rotate((rotate * Math.PI) / 180);
  context.scale(size / 32, size / 32);
  context.globalAlpha = alpha;
  context.fillStyle = "#ff4d8d";
  context.shadowColor = "rgba(244, 63, 94, 0.35)";
  context.shadowBlur = 18;
  context.beginPath();
  context.moveTo(0, 10);
  context.bezierCurveTo(-22, -6, -14, -24, 0, -12);
  context.bezierCurveTo(14, -24, 22, -6, 0, 10);
  context.fill();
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
    HEART_PARTICLES.forEach((particle) => {
      const elapsed = now - burst.startedAt - particle.delay;

      if (elapsed < 0) {
        return;
      }

      const progress = Math.min(elapsed / (HEART_BURST_DURATION_MS - particle.delay), 1);
      const easeOut = 1 - Math.pow(1 - progress, 3);
      const alpha = progress < 0.18 ? progress / 0.18 : 1 - Math.max(progress - 0.72, 0) / 0.28;
      const burstX = mirrorX ? 1 - burst.x : burst.x;
      const x = burstX * canvasWidth + particle.x * easeOut;
      const y = burst.y * canvasHeight + particle.y * easeOut;
      const size = particle.size * (0.45 + easeOut * 0.75);

      drawHeart(context, x, y, size, particle.rotate + easeOut * 28, Math.max(alpha, 0));
    });
  });
}

export default function Camera({ onCapture }: CameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement>(null);
  const frameCanvasRef = useRef<HTMLCanvasElement>(null);
  const hasCapturedRef = useRef(false);
  const captureTriggeredRef = useRef(false);
  const vTriggerPendingRef = useRef(false);
  const vTriggerTimeoutRef = useRef<number | null>(null);
  const lastHeartBurstAtRef = useRef(0);
  const heartBurstsRef = useRef<HeartBurst[]>([]);
  const dragCenterOffsetRef = useRef({ x: 0, y: 0 });
  const isDraggingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const activeStickerIdRef = useRef<string | null>(null);
  const stateRef = useRef<ScreenState>("camera");
  const [screenState, setScreenState] = useState<ScreenState>("camera");
  const [countdown, setCountdown] = useState(COUNTDOWN_START);
  const [message, setMessage] = useState("카메라 준비 중…");
  const [error, setError] = useState("");
  const [stickers, setStickers] = useState<StickerInstance[]>([]);
  const [activeStickerId, setActiveStickerId] = useState<string | null>(null);

  const activeSticker = activeStickerId
    ? stickers.find((sticker) => sticker.id === activeStickerId) ?? null
    : null;

  const addSticker = useCallback((stickerId: string) => {
    const id = crypto.randomUUID();

    setStickers((current) => [
      ...current,
      {
        id,
        stickerId,
        x: 0.3 + (current.length % 5) * 0.1,
        y: 0.5 + (current.length % 2) * 0.08,
      },
    ]);

    setActiveStickerId(id);
    activeStickerIdRef.current = id;
  }, []);

  const removeSticker = useCallback((id: string) => {
    setStickers((current) => current.filter((sticker) => sticker.id !== id));
    setActiveStickerId(null);
    activeStickerIdRef.current = null;
  }, []);

  const clearStickers = useCallback(() => {
    setStickers([]);
    setActiveStickerId(null);
    activeStickerIdRef.current = null;
  }, []);

  const showHeartBurst = useCallback((hand: Landmark[]) => {
    const thumbTip = hand[4];
    const indexTip = hand[8];

    if (!thumbTip || !indexTip) {
      return;
    }

    const id = crypto.randomUUID();
    const startedAt = Date.now();
    const x = (thumbTip.x + indexTip.x) / 2;
    const y = Math.min((thumbTip.y + indexTip.y) / 2 + 0.08, 0.82);

    heartBurstsRef.current = [...heartBurstsRef.current, { id, x, y, startedAt }];
    lastHeartBurstAtRef.current = startedAt;
  }, []);

  const updateStickerPosition = useCallback((clientX: number, clientY: number) => {
    const preview = previewRef.current;
    const activeStickerInstanceId = activeStickerIdRef.current;

    if (!preview || !activeStickerInstanceId) {
      return;
    }

    const bounds = preview.getBoundingClientRect();
    const halfWidth = (Math.min(bounds.width, bounds.height) * STICKER_SCALE) / 2;
    const halfHeight = halfWidth;

    const nextX = Math.min(
      Math.max(clientX - bounds.left - dragCenterOffsetRef.current.x, halfWidth),
      bounds.width - halfWidth,
    );
    const nextY = Math.min(
      Math.max(clientY - bounds.top - dragCenterOffsetRef.current.y, halfHeight),
      bounds.height - halfHeight,
    );

    setStickers((current) =>
      current.map((sticker) =>
        sticker.id === activeStickerInstanceId
          ? { ...sticker, x: nextX / bounds.width, y: nextY / bounds.height }
          : sticker,
      ),
    );
  }, []);

  const beginStickerDrag = useCallback((clientX: number, clientY: number, pointerId: number, stickerId: string) => {
    const preview = previewRef.current;
    const activeStickerInstance = stickers.find((sticker) => sticker.id === stickerId);

    if (!preview || !activeStickerInstance) {
      return;
    }

    const bounds = preview.getBoundingClientRect();
    const stickerCenterX = bounds.left + bounds.width * activeStickerInstance.x;
    const stickerCenterY = bounds.top + bounds.height * activeStickerInstance.y;

    setActiveStickerId(stickerId);
    activeStickerIdRef.current = stickerId;
    activePointerIdRef.current = pointerId;
    isDraggingRef.current = true;
    dragCenterOffsetRef.current = {
      x: clientX - stickerCenterX,
      y: clientY - stickerCenterY,
    };
  }, [stickers]);

  const stopDragging = useCallback(() => {
    isDraggingRef.current = false;
    activePointerIdRef.current = null;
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

    const now = Date.now();

    context.save();
    context.translate((canvas.width - videoWidth) / 2, (canvas.height - videoHeight) / 2);
    context.save();
    context.translate(videoWidth, 0);
    context.scale(-1, 1);
    context.drawImage(video, 0, 0, videoWidth, videoHeight);
    context.restore();
    heartBurstsRef.current = filterActiveHeartBursts(heartBurstsRef.current, now);
    drawHeartBursts(context, heartBurstsRef.current, videoWidth, videoHeight, now, true);
    context.restore();

    const composeStickers = async () => {
      await prepareFrame();
      drawFrame(context, canvas.width, canvas.height);

      for (const sticker of stickers) {
        const stickerAsset = STICKERS.find((item) => item.id === sticker.stickerId);

        if (!stickerAsset) {
          continue;
        }

        try {
          const image = await loadStickerImage(stickerAsset.src);
          const stickerX = canvas.width * sticker.x;
          const stickerY = canvas.height * sticker.y;
          const stickerSize = Math.round(Math.min(canvas.width, canvas.height) * STICKER_SCALE);

          context.save();
          context.shadowColor = "rgba(0, 0, 0, 0.25)";
          context.shadowBlur = 20;
          context.drawImage(
            image,
            stickerX - stickerSize / 2,
            stickerY - stickerSize / 2,
            stickerSize,
            stickerSize,
          );
          context.restore();
        } catch {
          continue;
        }
      }

      hasCapturedRef.current = true;
      onCapture(canvas.toDataURL("image/jpeg", 0.85));
    };

    void composeStickers();
  }, [onCapture, stickers]);

  const startCountdown = useCallback(() => {
    if (vTriggerTimeoutRef.current) {
      window.clearTimeout(vTriggerTimeoutRef.current);
      vTriggerTimeoutRef.current = null;
    }

    vTriggerPendingRef.current = false;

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

    const drawHands = (results: GestureRecognizerResult) => {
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
      context.fillStyle = "rgba(255, 255, 255, 0.9)";

      results.landmarks.forEach((hand) => {
        hand.forEach((point) => {
          context.beginPath();
          context.arc(point.x * canvas.width, point.y * canvas.height, 5, 0, Math.PI * 2);
          context.fill();
        });
      });

      const now = Date.now();
      heartBurstsRef.current = filterActiveHeartBursts(heartBurstsRef.current, now);
      drawHeartBursts(context, heartBurstsRef.current, canvas.width, canvas.height, now);
    };

    const handleResults = (results: GestureRecognizerResult) => {
      if (!active || hasCapturedRef.current) {
        return;
      }

      drawHands(results);
      const iLoveYouHand = findHandByGesture(results, "ILoveYou");
      const hasVictory = hasGesture(results, "Victory");
      const hasClosedFist = hasGesture(results, "Closed_Fist");

      if (iLoveYouHand && Date.now() - lastHeartBurstAtRef.current > HEART_BURST_INTERVAL_MS) {
        showHeartBurst(iLoveYouHand);
      }

      if (stateRef.current === "countdown") {
        if (hasClosedFist) {
          cancelCountdown();
        }
        return;
      }

      if (!hasVictory) {
        if (!vTriggerPendingRef.current) {
          setMessage("브이 하면 찰칵!");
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
          numHands: 2,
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

        video.srcObject = stream;
        await video.play();

        const recognizeFrame = () => {
          if (!active || !gestureRecognizer || !videoRef.current) {
            return;
          }

          if (videoRef.current.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            handleResults(recognizeGestureForVideo(gestureRecognizer, videoRef.current));
          }

          animationFrameId = window.requestAnimationFrame(recognizeFrame);
        };

        recognizeFrame();
      } catch {
        if (active) {
          setError("카메라 권한이 필요해요. 브라우저 설정에서 허용해 주세요.");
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
  }, [cancelCountdown, showHeartBurst, startCountdown]);

  return (
    <div ref={previewRef} className="relative h-dvh w-screen overflow-hidden bg-zinc-950">
      <video
        ref={videoRef}
        className="h-full w-full scale-x-[-1] object-cover"
        playsInline
        muted
      />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full scale-x-[-1] object-cover" />
      <canvas ref={frameCanvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      {stickers.map((sticker) => {
        const stickerAsset = STICKERS.find((item) => item.id === sticker.stickerId);

        if (!stickerAsset) {
          return null;
        }

        const isActiveSticker = activeSticker?.id === sticker.id;

        return (
          <div
            key={sticker.id}
            style={{
              left: `${sticker.x * 100}%`,
              top: `${sticker.y * 100}%`,
              width: `${STICKER_SCALE * 100}vmin`,
              height: `${STICKER_SCALE * 100}vmin`,
            }}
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
      <div className="pointer-events-none absolute inset-x-0 bottom-[3vmin] z-40 flex flex-col items-center gap-[1.5vmin]">
        <p className={`${displayFont.className} dock-chip ${error ? "bg-[#ff3b5c]" : "bg-[#ff4fa0]"}`}>
          {error || message}
        </p>
        <div className="dock">
          {STICKERS.map((sticker) => (
            <button
              key={sticker.id}
              type="button"
              aria-label={`${sticker.label} 스티커 붙이기`}
              onClick={() => addSticker(sticker.id)}
              className="h-[7.5vmin] min-h-12 w-[7.5vmin] min-w-12 rounded-full transition hover:scale-110 active:scale-95"
            >
              <Image src={sticker.src} alt={sticker.label} width={512} height={512} loading="eager" className="h-full w-full object-contain" />
            </button>
          ))}
          {stickers.length > 0 ? (
            <button type="button" onClick={clearStickers} className={`${displayFont.className} dock-button bg-white`}>
              모두 지우기
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
