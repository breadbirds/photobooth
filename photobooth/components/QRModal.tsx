'use client';

import QRCode from "qrcode";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { displayFont } from "./frame";
import { logEvent } from "./log";

type QRModalProps = {
  image: string;
  timelapse: Promise<Blob | null>;
  url: string;
  onClose: () => void;
};

const QR_SECONDS = 60;
const PHOTO_SECONDS = 5; // 사진을 보여 준 뒤 카드를 뒤집어 타임랩스를 튼다.

// 타임랩스와 재생 막대. 막대를 끌면 그 장면으로 간다.
function Timelapse({ src }: { src: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const barRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let animationFrameId = 0;

    const tick = () => {
      const video = videoRef.current;

      if (video && barRef.current && Number.isFinite(video.duration)) {
        barRef.current.value = String(video.currentTime / video.duration);
      }

      animationFrameId = window.requestAnimationFrame(tick);
    };

    tick();

    return () => window.cancelAnimationFrame(animationFrameId);
  }, []);

  const play = () => void videoRef.current?.play().catch(() => undefined);

  return (
    <>
      <video ref={videoRef} src={src} aria-label="타임랩스" autoPlay loop muted playsInline className="h-full w-full object-cover" />
      <input
        ref={barRef}
        type="range"
        min={0}
        max={1}
        step="any"
        defaultValue={0}
        aria-label="영상 위치"
        onPointerDown={() => videoRef.current?.pause()}
        onPointerUp={play}
        onPointerCancel={play}
        onChange={(event) => {
          if (videoRef.current && Number.isFinite(videoRef.current.duration)) {
            videoRef.current.currentTime = Number(event.target.value) * videoRef.current.duration;
          }
        }}
        className="absolute inset-x-[2vmin] bottom-[1vmin] h-[4vmin] cursor-pointer touch-none accent-[#ff4fa0]"
      />
    </>
  );
}

export default function QRModal({ image, timelapse, url, onClose }: QRModalProps) {
  const [qrImage, setQrImage] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(QR_SECONDS);
  const [error, setError] = useState("");
  const [videoUrl, setVideoUrl] = useState("");

  // 영상이 아직 없으면 완성될 때까지 사진을 보여 준다.
  const isFlipped = videoUrl !== "" && secondsLeft <= QR_SECONDS - PHOTO_SECONDS;

  useEffect(() => {
    let active = true;

    QRCode.toDataURL(url, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 480,
    })
      .then((dataUrl) => {
        if (active) {
          setQrImage(dataUrl);
        }
      })
      .catch(() => {
        if (active) {
          setError("QR을 만들지 못했어요. 다시 찍어 주세요.");
        }
      });

    return () => {
      active = false;
    };
  }, [url]);

  useEffect(() => {
    let active = true;
    let objectUrl = "";

    timelapse
      .then((video) => {
        if (active && !video) {
          logEvent("no_timelapse");
        }

        if (active && video) {
          objectUrl = URL.createObjectURL(video);
          setVideoUrl(objectUrl);
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
      URL.revokeObjectURL(objectUrl);
    };
  }, [timelapse]);

  useEffect(() => {
    const closeTimer = window.setTimeout(() => {
      logEvent("qr_close", { by: "timeout" });
      onClose();
    }, QR_SECONDS * 1000);
    const interval = window.setInterval(() => {
      setSecondsLeft((current) => Math.max(0, current - 1));
    }, 1000);

    return () => {
      window.clearTimeout(closeTimer);
      window.clearInterval(interval);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1d1b4b]/70 p-[4vmin]">
      <div
        className={`${displayFont.className} flex max-h-full flex-wrap items-center justify-center gap-[5vmin] rounded-[5vmin] border-[3px] border-[#1d1b4b] bg-[#f0f0f0] p-[6vmin] text-[#1d1b4b] shadow-[0_8px_0_#1d1b4b]`}
      >
        <div className="mx-[0.9vmin] -rotate-2 perspective-[200vmin]">
          {/* 책장을 넘기듯 왼쪽으로 뒤집힌다. 앞면은 사진, 뒷면은 타임랩스. */}
          <div className={`relative transition-transform duration-1000 ease-in-out transform-3d ${isFlipped ? "-rotate-y-180" : ""}`}>
            <Image
              src={image}
              alt="촬영한 사진"
              width={640}
              height={360}
              unoptimized
              className="max-h-[54vmin] w-auto max-w-[min(94vmin,calc(100vw-65vmin))] rounded-[2vmin] border-[1.2vmin] border-white object-contain shadow-[0_6px_0_#1d1b4b] backface-hidden"
            />
            <div className="absolute inset-0 rotate-y-180 overflow-hidden rounded-[2vmin] border-[1.2vmin] border-white bg-white shadow-[0_6px_0_#1d1b4b] backface-hidden">
              {isFlipped ? (
                <Timelapse src={videoUrl} />
              ) : null}
            </div>
          </div>
        </div>
        <div className="flex flex-col items-center gap-[2vmin] text-center">
          <p className="text-[max(1.5rem,4.5vmin)] leading-tight text-[#ff4fa0]">QR 찍고 사진 받기!</p>
          {qrImage ? (
            <Image
              src={qrImage}
              alt="사진 다운로드 QR 코드"
              width={480}
              height={480}
              unoptimized
              className="h-[36vmin] w-[36vmin] rounded-[2vmin] border-[3px] border-[#1d1b4b] bg-white p-[1vmin]"
            />
          ) : (
            <div className="flex h-[36vmin] w-[36vmin] items-center justify-center rounded-[2vmin] border-[3px] border-[#1d1b4b] bg-white text-[max(1rem,2.4vmin)]">
              QR 만드는 중…
            </div>
          )}
          <p className="text-[max(1rem,2.6vmin)]">{secondsLeft}초 뒤 사진이 사라져요</p>
          {error ? <p className="text-[max(1rem,2.4vmin)] text-[#ff3b5c]">{error}</p> : null}
          <button
            type="button"
            onClick={() => {
              logEvent("qr_close", { by: "button", secondsLeft });
              onClose();
            }}
            className="dock-button bg-[#ffd60a]"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
