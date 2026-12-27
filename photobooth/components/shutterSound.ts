// 카메라 셔터 녹음 (CC0, freesound.org/s/167556)
const shutter = typeof Audio === "undefined" ? null : new Audio("/shutter.mp3");

export function playShutterSound() {
  if (!shutter) {
    return;
  }

  shutter.currentTime = 0;
  // 브라우저는 화면을 한 번이라도 터치한 뒤에만 소리를 허용한다. 그 전에는 조용히 넘어간다.
  shutter.play().catch(() => undefined);
}
