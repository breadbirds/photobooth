import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone", // 오라클 서버에 올릴 파일만 모은다. Vercel 배포에는 영향이 없다.
  // 손 인식 파일은 20MB 가까이 되므로 하루 동안 다시 받지 않는다.
  headers: async () => [{ source: "/mediapipe/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] }],
};

export default nextConfig;
