import { Bagel_Fat_One } from "next/font/google";

export const displayFont = Bagel_Fat_One({ weight: "400", preload: false });

const TITLE = "SSAFY 17기";
const SUBTITLE = "수료 축하합니다!";
const NAVY = "#1d1b4b";
const SHADOW = "rgba(29, 27, 75, 0.35)";
const PALETTE = ["#ff9f1c", "#ffd60a", "#2ec4b6", "#3a86ff", "#9b5de5", "#ff4fa0"];

// x, y: 화면 비율(0~1) / size: 짧은 변 대비 비율 / rotate: 도(deg)
type Placement = { x: number; y: number; size: number; rotate: number };

const FRAME_STICKERS: (Placement & { src: string })[] = [
  { src: "/stickers/heart.svg", x: 0.06, y: 0.13, size: 0.17, rotate: -16 },
  { src: "/stickers/bow.svg", x: 0.2, y: 0.07, size: 0.1, rotate: 10 },
  { src: "/stickers/sparkle.svg", x: 0.045, y: 0.45, size: 0.11, rotate: 8 },
  { src: "/stickers/flower.svg", x: 0.065, y: 0.66, size: 0.16, rotate: -8 },
  { src: "/stickers/smiley.svg", x: 0.05, y: 0.9, size: 0.14, rotate: 12 },
  { src: "/stickers/cap.svg", x: 0.93, y: 0.13, size: 0.2, rotate: 12 },
  { src: "/stickers/flower.svg", x: 0.8, y: 0.07, size: 0.09, rotate: 20 },
  { src: "/stickers/heart.svg", x: 0.96, y: 0.42, size: 0.1, rotate: 14 },
  { src: "/stickers/eyes.svg", x: 0.94, y: 0.6, size: 0.13, rotate: -6 },
  { src: "/stickers/sparkle.svg", x: 0.93, y: 0.9, size: 0.15, rotate: -10 },
];

const PILLS: (Placement & { text: string; fill: string; color: string })[] = [
  { text: "YEAH!", x: 0.125, y: 0.3, size: 0.045, rotate: -10, fill: "#3a86ff", color: "#fff" },
  { text: "nice", x: 0.885, y: 0.29, size: 0.045, rotate: 9, fill: "#9b5de5", color: "#fff" },
  { text: "축하해!", x: 0.13, y: 0.8, size: 0.045, rotate: 8, fill: "#2ec4b6", color: "#fff" },
  { text: "CHEESE!", x: 0.865, y: 0.76, size: 0.045, rotate: -8, fill: "#ffd60a", color: NAVY },
];

const SQUIGGLES: (Placement & { color: string })[] = [
  { x: 0.3, y: 0.05, size: 0.07, rotate: -6, color: "#ffd60a" },
  { x: 0.7, y: 0.045, size: 0.06, rotate: 8, color: "#2ec4b6" },
  { x: 0.03, y: 0.29, size: 0.06, rotate: 80, color: "#ff9f1c" },
  { x: 0.975, y: 0.74, size: 0.06, rotate: 96, color: "#ff4fa0" },
  { x: 0.17, y: 0.94, size: 0.07, rotate: 4, color: "#9b5de5" },
  { x: 0.82, y: 0.95, size: 0.07, rotate: -5, color: "#3a86ff" },
];

const DOTS: (Omit<Placement, "rotate"> & { color: string })[] = [
  { x: 0.115, y: 0.21, size: 0.016, color: "#ffd60a" },
  { x: 0.86, y: 0.2, size: 0.014, color: "#ff4fa0" },
  { x: 0.03, y: 0.56, size: 0.012, color: "#3a86ff" },
  { x: 0.975, y: 0.52, size: 0.014, color: "#2ec4b6" },
  { x: 0.12, y: 0.9, size: 0.012, color: "#ff9f1c" },
  { x: 0.87, y: 0.86, size: 0.016, color: "#9b5de5" },
];

const stickerImageCache = new Map<string, Promise<HTMLImageElement>>();

export function loadStickerImage(src: string) {
  const cached = stickerImageCache.get(src);

  if (cached) {
    return cached;
  }

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new window.Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Failed to load sticker image: ${src}`));
    image.src = src;
  });

  stickerImageCache.set(src, promise);
  return promise;
}

let frameImages: (HTMLImageElement | null)[] = [];

// drawFrame 전에 한 번 호출: 폰트와 스티커 이미지를 미리 불러온다.
export async function prepareFrame() {
  const text = TITLE + SUBTITLE + PILLS.map((pill) => pill.text).join("");

  const [images] = await Promise.all([
    Promise.all(FRAME_STICKERS.map((sticker) => loadStickerImage(sticker.src).catch(() => null))),
    document.fonts.load(`40px ${displayFont.style.fontFamily}`, text).catch(() => null),
  ]);

  frameImages = images;
}

function drawLettering(
  context: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  centerY: number,
  size: number,
  colors: string[],
  maxWidth: number,
) {
  const chars = [...text];
  const measure = (fontSize: number) => {
    context.font = `${fontSize}px ${displayFont.style.fontFamily}`;
    return chars.map((char) => context.measureText(char).width);
  };

  let widths = measure(size);
  let total = widths.reduce((sum, width) => sum + width, 0);

  if (total > maxWidth) {
    size *= maxWidth / total;
    widths = measure(size);
    total = widths.reduce((sum, width) => sum + width, 0);
  }

  context.save();
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineJoin = "round";

  // 흰 테두리를 먼저 전부 그린 뒤 글자를 채워야 옆 글자를 덮지 않는다.
  ["stroke", "fill"].forEach((pass) => {
    let x = centerX - total / 2;

    chars.forEach((char, index) => {
      const direction = index % 2 === 0 ? -1 : 1;

      context.save();
      context.translate(x + widths[index] / 2, centerY + direction * size * 0.04);
      context.rotate(direction * 0.06);

      if (pass === "stroke") {
        context.shadowColor = SHADOW;
        context.shadowBlur = size * 0.06;
        context.shadowOffsetY = size * 0.07;
        context.strokeStyle = "#fff";
        context.lineWidth = size * 0.3;
        context.strokeText(char, 0, 0);
      } else {
        context.fillStyle = colors[index % colors.length];
        context.fillText(char, 0, 0);
      }

      context.restore();
      x += widths[index];
    });
  });

  context.restore();
}

export function drawFrame(context: CanvasRenderingContext2D, width: number, height: number) {
  const unit = Math.min(width, height);

  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";

  SQUIGGLES.forEach((squiggle) => {
    const length = squiggle.size * unit;

    context.save();
    context.translate(squiggle.x * width, squiggle.y * height);
    context.rotate((squiggle.rotate * Math.PI) / 180);
    context.beginPath();

    for (let step = 0; step <= 24; step += 1) {
      const t = step / 12 - 1;
      context.lineTo(t * length, Math.sin(t * Math.PI * 2.5) * length * 0.22);
    }

    context.strokeStyle = squiggle.color;
    context.lineWidth = length * 0.2;
    context.stroke();
    context.restore();
  });

  DOTS.forEach((dot) => {
    context.beginPath();
    context.arc(dot.x * width, dot.y * height, dot.size * unit, 0, Math.PI * 2);
    context.fillStyle = dot.color;
    context.fill();
  });

  FRAME_STICKERS.forEach((sticker, index) => {
    const image = frameImages[index];

    if (!image) {
      return;
    }

    const size = sticker.size * unit;

    context.save();
    context.translate(sticker.x * width, sticker.y * height);
    context.rotate((sticker.rotate * Math.PI) / 180);
    context.shadowColor = SHADOW;
    context.shadowBlur = size * 0.06;
    context.shadowOffsetY = size * 0.04;
    context.drawImage(image, -size / 2, -size / 2, size, size);
    context.restore();
  });

  PILLS.forEach((pill) => {
    const fontSize = pill.size * unit;

    context.save();
    context.translate(pill.x * width, pill.y * height);
    context.rotate((pill.rotate * Math.PI) / 180);
    context.font = `${fontSize}px ${displayFont.style.fontFamily}`;
    context.textAlign = "center";
    context.textBaseline = "middle";

    const pillWidth = context.measureText(pill.text).width + fontSize * 1.3;
    const pillHeight = fontSize * 1.9;

    context.beginPath();
    context.roundRect(-pillWidth / 2, -pillHeight / 2, pillWidth, pillHeight, pillHeight / 2);
    context.shadowColor = SHADOW;
    context.shadowBlur = fontSize * 0.2;
    context.shadowOffsetY = fontSize * 0.15;
    context.strokeStyle = "#fff";
    context.lineWidth = fontSize * 0.34;
    context.stroke();
    context.shadowColor = "transparent";
    context.fillStyle = pill.fill;
    context.fill();
    context.fillStyle = pill.color;
    context.fillText(pill.text, 0, fontSize * 0.06);
    context.restore();
  });

  drawLettering(context, TITLE, width / 2, unit * 0.115, unit * 0.14, ["#ff4fa0"], width * 0.56);
  drawLettering(context, SUBTITLE, width / 2, unit * 0.25, unit * 0.078, PALETTE, width * 0.56);

  context.restore();
}
