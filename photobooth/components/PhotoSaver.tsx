'use client';

import Image from "next/image";
import { useEffect, useState } from "react";
import { displayFont } from "./frame";

type PhotoSaverProps = {
  id: string;
};

type Photo = {
  file: File;
  url: string;
};

// iPad는 자신을 Mac이라고 알려서 터치 여부로 구분한다.
function isIOS() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Mac") && navigator.maxTouchPoints > 1);
}

export default function PhotoSaver({ id }: PhotoSaverProps) {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [error, setError] = useState("");

  // 서버에서 곧 지워지므로 열자마자 받아 둔다. 그 뒤에는 사라져도 저장할 수 있다.
  useEffect(() => {
    let active = true;
    let url = "";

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
          setError(reason instanceof Error && !(reason instanceof TypeError) ? reason.message : "사진을 불러오지 못했어요. 새로고침해 주세요.");
        }
      });

    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [id]);

  const savePhoto = ({ file, url }: Photo) => {
    // 아이폰은 다운로드하면 파일 앱에 들어가서, 공유 창의 "이미지 저장"으로 앨범에 넣는다.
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
    <main className={`${displayFont.className} flex min-h-dvh flex-col items-center justify-center gap-6 bg-[#7fcdf7] p-5 text-center text-[#1d1b4b]`}>
      <h1 className="text-3xl">수료를 축하합니다!</h1>
      {photo ? (
        <>
          <Image
            src={photo.url}
            alt="촬영한 사진"
            width={1280}
            height={720}
            unoptimized
            className="h-auto max-h-[60dvh] w-auto max-w-full rounded-2xl border-[6px] border-white shadow-[0_6px_0_#1d1b4b]"
          />
          <button type="button" onClick={() => savePhoto(photo)} className="dock-button bg-[#ffd60a] px-8 py-3 text-xl">
            사진 저장하기
          </button>
          <p className="text-base leading-relaxed">
            아이폰은 버튼을 누르고 &ldquo;이미지 저장&rdquo;을 골라 주세요.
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
