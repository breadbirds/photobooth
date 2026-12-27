import { Bagel_Fat_One } from "next/font/google";
import localFont from "next/font/local";

// 레퍼런스: 통통한 풍선 글씨. 지금은 쓰지 않는다.
export const bagelFatOne = Bagel_Fat_One({ weight: "400", preload: false });

// 버튼·안내 글꼴: 밑미 폰트((주)밑미, (주)보이저엑스). 수정 금지, 배포된 파일 그대로 쓴다.
export const displayFont = localFont({ src: "../app/fonts/meetme.woff2" });

// 축하 문구는 미리 그린 이미지다. 문구·색 변경은 scripts/frame-title.html 참고.
const TITLE_IMAGE = "/frame-title.png";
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

let titleImage: HTMLImageElement | null = null;

// drawFrame 전에 한 번 호출: 이미지를 미리 불러온다.
export async function prepareFrame() {
  titleImage = await loadStickerImage(TITLE_IMAGE).catch(() => null);
}

// 축하 문구는 화면 위쪽 가운데에 붙는다.
export function getTitleSize(width: number, height: number) {
  const titleWidth = Math.min(Math.min(width, height) * 1.07, width * 0.56);

  return { width: titleWidth, height: titleImage ? (titleWidth * titleImage.height) / titleImage.width : 0 };
}

// 프레임은 위쪽 축하 문구뿐이다. 나머지 꾸미기는 사용자가 붙이는 스티커가 맡는다.
export function drawFrame(context: CanvasRenderingContext2D, width: number, height: number) {
  if (!titleImage) {
    return;
  }

  const title = getTitleSize(width, height);

  context.drawImage(titleImage, (width - title.width) / 2, 0, title.width, title.height);
}
