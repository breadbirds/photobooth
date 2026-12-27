'use client';

import { useEffect, useState } from "react";
import Image from "next/image";
import { displayFont } from "./frame";
import { logEvent } from "./log";
import QRModal from "./QRModal";
import { uploadTimelapse } from "./timelapse";

type PhotoResultProps = {
  image: string;
  timelapse: Promise<Blob | null>;
  onRetake: () => void;
};

type UploadResponse = {
  url?: unknown;
};

const IDLE_SECONDS = 20;
const UPLOAD_TIMEOUT_MS = 15000;

async function uploadPhoto(image: string) {
  const response = await fetch("/api/upload", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ image }),
    signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error("Upload failed");
  }

  const data = (await response.json()) as UploadResponse;

  if (typeof data.url !== "string") {
    throw new Error("Invalid upload response");
  }

  // 서버는 nginx 뒤에 있어 자기 주소를 모른다. 지금 접속한 주소로 QR을 만든다.
  return new URL(data.url, window.location.origin).href;
}

export default function PhotoResult({ image, timelapse, onRetake }: PhotoResultProps) {
  const [blobUrl, setBlobUrl] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(IDLE_SECONDS);

  const isBusy = error === "";

  // QR을 만들지 못했는데 아무도 누르지 않으면 다음 사람을 위해 카메라 화면으로 돌아간다.
  useEffect(() => {
    if (isBusy) {
      return;
    }

    const interval = window.setInterval(() => {
      setSecondsLeft((current) => current - 1);
    }, 1000);

    return () => {
      window.clearInterval(interval);
    };
  }, [isBusy]);

  useEffect(() => {
    if (secondsLeft <= 0) {
      onRetake();
    }
  }, [onRetake, secondsLeft]);

  // 버튼을 누르지 않아도 찍자마자 QR을 띄운다.
  useEffect(() => {
    let active = true;
    const startedAt = performance.now();

    uploadPhoto(image)
      .then((url) => {
        if (active) {
          logEvent("qr", { ms: Math.round(performance.now() - startedAt), photo: url.split("/").pop() ?? "" });
          setBlobUrl(url);
          void uploadTimelapse(url, timelapse);
        }
      })
      .catch(() => {
        if (active) {
          logEvent("upload_failed");
          setError("QR을 만들지 못했어요. 다시 눌러 주세요.");
          setSecondsLeft(IDLE_SECONDS);
        }
      });

    return () => {
      active = false;
    };
  }, [attempt, image, timelapse]);

  const retryUpload = () => {
    setError("");
    setAttempt((current) => current + 1);
  };

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-zinc-950">
      <Image
        src={image}
        alt="촬영한 사진"
        width={1280}
        height={720}
        unoptimized
        className="h-full w-full object-contain"
      />
      {blobUrl ? (
        <QRModal image={image} timelapse={timelapse} url={blobUrl} onClose={onRetake} />
      ) : (
        <div className="pointer-events-none absolute inset-x-0 bottom-[3vmin] z-40 flex flex-col items-center gap-[1.5vmin]">
          <p className={`${displayFont.className} dock-chip ${error ? "bg-[#ff3b5c]" : "bg-[#ff4fa0]"}`}>
            {error || "QR 만드는 중…"}
          </p>
          {error ? (
            <div className={`${displayFont.className} dock`}>
              <button type="button" onClick={onRetake} className="dock-button bg-white">
                다시 찍기
              </button>
              <button type="button" onClick={retryUpload} className="dock-button bg-[#ffd60a]">
                QR 다시 만들기
              </button>
            </div>
          ) : null}
        </div>
      )}
      <div className="shutter-flash pointer-events-none absolute inset-0 z-[60] bg-white" />
    </div>
  );
}
