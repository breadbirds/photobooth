'use client';

import { displayFont } from "./frame";

type CountdownProps = {
  value: number;
};

export default function Countdown({ value }: CountdownProps) {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/15">
      <div
        className={`${displayFont.className} kitsch-text text-[18vmin] leading-none text-[#ff4fa0] drop-shadow-[0_0.9vmin_0_rgba(29,27,75,0.35)]`}
      >
        {value}
      </div>
    </div>
  );
}
