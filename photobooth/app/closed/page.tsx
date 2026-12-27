import { displayFont } from "@/components/frame";

// 비밀 링크(/open/비밀번호)로 열지 않은 브라우저에게 nginx가 보여 준다.
export default function Closed() {
  return (
    <main className={`${displayFont.className} flex min-h-dvh items-center justify-center bg-black px-9 text-center text-3xl text-white`}>
      <p className="break-keep">사진은 칠판에서 찍어 주세요!</p>
    </main>
  );
}
