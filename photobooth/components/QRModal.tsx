'use client';

import QRCode from "qrcode";
import Image from "next/image";
import { useEffect, useState } from "react";
import { displayFont } from "./frame";

type QRModalProps = {
  image: string;
  url: string;
  onClose: () => void;
};

const QR_SECONDS = 60;

export default function QRModal({ image, url, onClose }: QRModalProps) {
  const [qrImage, setQrImage] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(QR_SECONDS);
  const [error, setError] = useState("");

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
    const closeTimer = window.setTimeout(onClose, QR_SECONDS * 1000);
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
        <Image
          src={image}
          alt="촬영한 사진"
          width={640}
          height={360}
          unoptimized
          className="mx-[0.9vmin] max-h-[54vmin] w-auto max-w-[min(94vmin,calc(100vw-65vmin))] -rotate-2 rounded-[2vmin] border-[1.2vmin] border-white object-contain shadow-[0_6px_0_#1d1b4b]"
        />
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
          <button type="button" onClick={onClose} className="dock-button bg-[#ffd60a]">
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
