'use client';

import { useEffect, useState } from "react";
import Camera from "@/components/Camera";
import PhotoResult from "@/components/PhotoResult";
import { logEvent } from "@/components/log";
import { encodeTimelapse } from "@/components/timelapse";

type ViewState = "camera" | "preview";

export default function Home() {
  const [viewState, setViewState] = useState<ViewState>("camera");
  const [photo, setPhoto] = useState("");
  const [timelapse, setTimelapse] = useState<Promise<Blob | null> | null>(null);

  const handleCapture = (image: string, frames: Blob[]) => {
    setPhoto(image);
    setTimelapse(encodeTimelapse(image, frames));
    setViewState("preview");
  };

  const handleRetake = () => {
    setPhoto("");
    setTimelapse(null);
    setViewState("camera");
  };

  useEffect(() => {
    logEvent("open", { width: window.innerWidth, height: window.innerHeight });
  }, []);

  // 켜 둔 동안 화면이 꺼지지 않게 한다. 다른 창에 갔다 오면 잠금이 풀려서 다시 요청한다.
  useEffect(() => {
    const keepAwake = () => {
      if (document.visibilityState === "visible") {
        navigator.wakeLock?.request("screen").catch(() => undefined);
      }
    };

    keepAwake();
    document.addEventListener("visibilitychange", keepAwake);

    return () => {
      document.removeEventListener("visibilitychange", keepAwake);
    };
  }, []);

  // 브라우저는 사용자 동작 없이 전체 화면이 될 수 없어서, 화면을 처음 터치할 때 전환한다.
  const enterFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
  };

  return (
    <main onPointerDown={enterFullscreen} className="h-dvh w-screen overflow-hidden bg-zinc-950">
      {viewState === "preview" && photo && timelapse ? (
        <PhotoResult image={photo} timelapse={timelapse} onRetake={handleRetake} />
      ) : (
        <Camera onCapture={handleCapture} />
      )}
    </main>
  );
}
