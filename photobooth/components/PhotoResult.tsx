'use client';

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { displayFont } from "./frame";
import QRModal from "./QRModal";

type PhotoResultProps = {
  image: string;
  onRetake: () => void;
};

type UploadResponse = {
  url?: unknown;
};

const IDLE_SECONDS = 20;

export default function PhotoResult({ image, onRetake }: PhotoResultProps) {
  const [blobUrl, setBlobUrl] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(IDLE_SECONDS);

  const isBusy = isUploading || blobUrl !== "";

  // 아무도 누르지 않으면 다음 사람을 위해 카메라 화면으로 돌아간다.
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

  const handleDownload = useCallback(async () => {
    setIsUploading(true);
    setError("");

    try {
      const response = await fetch("/api/upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ image }),
      });

      if (!response.ok) {
        throw new Error("Upload failed");
      }

      const data = (await response.json()) as UploadResponse;

      if (typeof data.url !== "string") {
        throw new Error("Invalid upload response");
      }

      setBlobUrl(data.url);
    } catch {
      setError("QR을 만들지 못했어요. 다시 눌러 주세요.");
      setSecondsLeft(IDLE_SECONDS);
    } finally {
      setIsUploading(false);
    }
  }, [image]);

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
      <div className="pointer-events-none absolute inset-x-0 bottom-[3vmin] z-40 flex flex-col items-center gap-[1.5vmin]">
        <p className={`${displayFont.className} dock-chip ${error ? "bg-[#ff3b5c]" : "bg-[#ff4fa0]"}`}>
          {error || `${secondsLeft}초 뒤 처음 화면으로 돌아가요`}
        </p>
        <div className={`${displayFont.className} dock`}>
          <button type="button" onClick={onRetake} className="dock-button bg-white">
            다시 찍기
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={isUploading}
            className="dock-button bg-[#ffd60a]"
          >
            {isUploading ? "QR 만드는 중…" : "QR로 사진 받기"}
          </button>
        </div>
      </div>
      {blobUrl ? <QRModal image={image} url={blobUrl} onClose={onRetake} /> : null}
    </div>
  );
}
