'use client';

import Image from "next/image";
import { useEffect, useState } from "react";
import { displayFont } from "./frame";
import { logEvent } from "./log";

type PhotoSaverProps = {
  id: string;
};

type SavedFile = {
  file: File;
  url: string;
};

const VIDEO_POLL_MS = 2000;
const VIDEO_WAIT_MS = 40000;

// iPad는 자신을 Mac이라고 알려서 터치 여부로 구분한다.
function isIOS() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Mac") && navigator.maxTouchPoints > 1);
}

export default function PhotoSaver({ id }: PhotoSaverProps) {
  const [photo, setPhoto] = useState<SavedFile | null>(null);
  const [video, setVideo] = useState<SavedFile | null>(null);
  const [videoMissing, setVideoMissing] = useState(false);
  const [error, setError] = useState("");

  // 서버에서 곧 지워지므로 열자마자 받아 둔다. 그 뒤에는 사라져도 저장할 수 있다.
  useEffect(() => {
    let active = true;
    let url = "";

    logEvent("phone_open", { photo: id, os: isIOS() ? "iPhone" : navigator.userAgent.includes("Android") ? "Android" : "other" });

    fetch(`/api/download/${encodeURIComponent(id)}`)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(response.status === 404 ? "사진이 사라졌어요. 다시 찍어 주세요!" : "사진을 불러오지 못했어요. 새로고침해 주세요.");
        }

        const blob = await response.blob();

        if (active) {
          url = URL.createObjectURL(blob);
          setPhoto({ file: new File([blob], "ssafy-photobooth.jpg", { type: "image/jpeg" }), url });
        }
      })
      .catch((reason: unknown) => {
        if (active) {
          logEvent("phone_failed", { photo: id });
          setError(reason instanceof Error && !(reason instanceof TypeError) ? reason.message : "사진을 불러오지 못했어요. 새로고침해 주세요.");
        }
      });

    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [id]);

  // 영상은 사진보다 몇 초 늦게 올라오므로 나타날 때까지 확인한다.
  useEffect(() => {
    const startedAt = Date.now();
    let active = true;
    let timer = 0;
    let url = "";

    const check = async () => {
      const response = await fetch(`/api/video/${encodeURIComponent(id)}`).catch(() => null);
      const blob = response?.ok ? await response.blob().catch(() => null) : null;

      if (!active) {
        return;
      }

      if (blob) {
        url = URL.createObjectURL(blob);
        setVideo({ file: new File([blob], "ssafy-photobooth.mp4", { type: "video/mp4" }), url });
      } else if (Date.now() - startedAt > VIDEO_WAIT_MS) {
        logEvent("phone_no_video", { photo: id });
        setVideoMissing(true);
      } else {
        timer = window.setTimeout(check, VIDEO_POLL_MS);
      }
    };

    void check();

    return () => {
      active = false;
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
    };
  }, [id]);

  const save = ({ file, url }: SavedFile) => {
    logEvent(file.type === "video/mp4" ? "save_video" : "save_photo", { photo: id });

    // 아이폰은 다운로드하면 파일 앱에 들어가서, 공유 창의 "이미지 저장", "비디오 저장"으로 앨범에 넣는다.
    if (isIOS() && navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file] }).catch(() => undefined);
      return;
    }

    const link = document.createElement("a");

    link.href = url;
    link.download = file.name;
    link.click();
  };

  return (
    <main className={`${displayFont.className} flex min-h-dvh flex-col items-center justify-center gap-4 bg-black px-9 py-5 text-center text-white`}>
      <h1 className="text-3xl">수료를 축하합니다!</h1>
      {photo ? (
        <>
          <Image
            src={photo.url}
            alt="촬영한 사진"
            width={1280}
            height={720}
            unoptimized
            className="h-auto max-h-[max(26dvh,9rem)] w-auto max-w-full rounded-2xl border-[6px] border-white shadow-[0_6px_0_#1d1b4b]"
          />
          {video ? (
            <video
              src={video.url}
              aria-label="타임랩스"
              autoPlay
              loop
              muted
              playsInline
              className="h-auto max-h-[max(26dvh,9rem)] w-auto max-w-full rounded-2xl border-[6px] border-white shadow-[0_6px_0_#1d1b4b]"
            />
          ) : videoMissing ? null : (
            // 영상이 늦게 나타나도 저장 버튼이 밀리지 않게 자리를 잡아 둔다.
            <div className="flex aspect-video max-h-[max(26dvh,9rem)] w-full max-w-[854px] items-center justify-center rounded-2xl border-[6px] border-dashed border-white/40 text-xl">
              타임랩스 만드는 중…
            </div>
          )}
          <div className="flex w-full max-w-sm gap-3">
            <button type="button" onClick={() => save(photo)} className="dock-button flex-1 whitespace-nowrap bg-[#ffd60a] py-3 text-xl">
              사진 저장
            </button>
            {videoMissing ? null : (
              <button type="button" disabled={!video} onClick={() => video && save(video)} className="dock-button flex-1 whitespace-nowrap bg-white py-3 text-xl">
                {video ? "영상 저장" : "영상 준비 중…"}
              </button>
            )}
          </div>
          <p className="break-keep text-base leading-relaxed">
            아이폰은 &ldquo;이미지/비디오 저장&rdquo;을 골라 주세요.
            <br />
            안 되면 사진을 길게 눌러 저장해 주세요.
          </p>
        </>
      ) : (
        <p className="text-xl">{error || "사진 불러오는 중…"}</p>
      )}
    </main>
  );
}
