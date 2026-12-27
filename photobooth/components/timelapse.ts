const FRAME_INTERVAL_MS = 200;
const MAX_FRAMES = 150; // 30초 분량
const PLAYBACK_INTERVAL_MS = 40; // 30초를 6초로 재생한다.
const VIDEO_HEIGHT = 480;
const VIDEO_TYPE = "video/mp4;codecs=avc1.42E01E"; // 아이폰 앨범에 저장되는 형식

// 최근 30초의 장면을 frames에 담는다. 찍기 전에는 브라우저 메모리에만 있다.
export function recordFrames(
  video: HTMLVideoElement,
  preview: HTMLElement,
  frames: Blob[],
  drawScene: (context: CanvasRenderingContext2D, width: number, height: number) => void,
) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");

  const interval = window.setInterval(() => {
    if (!context || !video.videoWidth || !preview.clientHeight) {
      return;
    }

    // H.264는 짝수 크기만 받는다.
    const width = Math.round((VIDEO_HEIGHT * preview.clientWidth) / preview.clientHeight / 2) * 2;

    if (canvas.width !== width || canvas.height !== VIDEO_HEIGHT) {
      canvas.width = width;
      canvas.height = VIDEO_HEIGHT;
    }

    drawScene(context, width, VIDEO_HEIGHT);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          frames.push(blob);
          frames.splice(0, frames.length - MAX_FRAMES);
        }
      },
      "image/jpeg",
      0.8,
    );
  }, FRAME_INTERVAL_MS);

  return () => window.clearInterval(interval);
}

// 담아 둔 장면을 빠르게 재생하면서 녹화한다. mp4로 녹화할 수 없는 브라우저에서는 만들지 않는다.
export async function encodeTimelapse(photo: string, frames: Blob[]): Promise<Blob | null> {
  if (frames.length === 0 || !MediaRecorder.isTypeSupported(VIDEO_TYPE)) {
    return null;
  }

  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const taken = await createImageBitmap(await (await fetch(photo)).blob());

  if (!context) {
    return null;
  }

  // 도중에 전체 화면이 되면 장면마다 비율이 다르다. 모두 찍힌 사진의 비율에 맞춘다.
  canvas.width = Math.round((VIDEO_HEIGHT * taken.width) / taken.height / 2) * 2;
  canvas.height = VIDEO_HEIGHT;
  taken.close();

  const draw = (image: ImageBitmap) => {
    const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
    const width = image.width * scale;
    const height = image.height * scale;

    context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    image.close();
  };

  draw(await createImageBitmap(frames[0]));

  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(canvas.captureStream(1000 / PLAYBACK_INTERVAL_MS), {
    mimeType: VIDEO_TYPE,
    videoBitsPerSecond: 2_000_000,
  });
  const stopped = new Promise((resolve) => {
    recorder.onstop = resolve;
  });

  recorder.ondataavailable = (event) => chunks.push(event.data);
  recorder.start();

  const startedAt = performance.now();

  for (const [index, frame] of frames.entries()) {
    draw(await createImageBitmap(frame));

    const wait = startedAt + (index + 1) * PLAYBACK_INTERVAL_MS - performance.now();

    await new Promise((resolve) => window.setTimeout(resolve, Math.max(wait, 0)));
  }

  recorder.stop();
  await stopped;

  return new Blob(chunks, { type: "video/mp4" });
}

// 영상이 완성되면 사진과 같은 번호로 올린다. 실패해도 사진은 받을 수 있으므로 알리지 않는다.
export async function uploadTimelapse(photoUrl: string, timelapse: Promise<Blob | null>) {
  const video = await timelapse.catch(() => null);

  if (video) {
    const id = photoUrl.split("/").pop();

    await fetch(`/api/video/${id}`, { method: "PUT", body: video }).catch(() => undefined);
  }
}
