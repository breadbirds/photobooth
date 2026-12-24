// 픽셀 컴퓨터 스타일 스티커(public/stickers/px-*.svg) 생성기.
// 그림이나 색을 고친 뒤 `node scripts/stickers.mjs` 로 다시 만든다.
import { writeFileSync } from "node:fs";

const NAVY = "#1d1b4b";
const SKY = "#7fcdf7"; // 16기 메인컬러
const PINK = "#ff8cc6";

const COLORS = {
  "#": NAVY, k: "#111111", o: "#ffffff", l: "#d9dbe3", d: "#a9adbb", b: "#3a5bff", g: "#3ddc84",
  s: PINK, p: PINK, P: "#e8559f", y: "#ffb020", c: SKY, C: "#3f9fdc",
};

const cellsFrom = (rows, colors = COLORS, dx = 0, dy = 0) => {
  const cells = new Map();
  rows.forEach((row, y) => [...row].forEach((key, x) => colors[key] && cells.set(`${x + dx},${y + dy}`, colors[key])));
  return cells;
};

const outline = (cells, color) => {
  const result = new Map();
  for (const key of cells.keys()) {
    const [x, y] = key.split(",").map(Number);
    for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) result.set(`${x + dx},${y + dy}`, color);
  }
  cells.forEach((value, key) => result.set(key, value));
  return result;
};

const SIZE = 512;
const BORDER = 26; // 오려 붙인 흰 테두리 두께

const wrap = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">${body}</svg>\n`;

const pixelSvg = (cells) => {
  const points = [...cells.keys()].map((key) => key.split(",").map(Number));
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const [minX, minY] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - minX + 1, Math.max(...ys) - minY + 1];
  const unit = (SIZE - BORDER * 2) / Math.max(w, h);
  const paths = new Map();
  cells.forEach((color, key) => {
    const [x, y] = key.split(",").map(Number);
    paths.set(color, `${paths.get(color) ?? ""}M${x - minX} ${y - minY}h1v1h-1z`);
  });
  const all = [...paths.values()].join("");
  const fills = [...paths].map(([color, d]) => `<path fill="${color}" d="${d}"/>`).join("");
  return wrap(
    `<g transform="translate(${(SIZE - w * unit) / 2} ${(SIZE - h * unit) / 2}) scale(${unit})">` +
      `<path fill="#fff" stroke="#fff" stroke-width="${(BORDER * 1.7) / unit}" stroke-linejoin="round" d="${all}"/>` +
      `<g shape-rendering="crispEdges">${fills}</g></g>`,
  );
};

const CAT = [
  "...kk.................",
  "..kk..................",
  "..kk..........k....k..",
  "..kk..........kk..kk..",
  "..kkk.........kkkkkk..",
  "...kk........kkkkkkkk.",
  "...kkk.......kkokkokk.",
  "....kkkkkkkkkkkokkokk.",
  "....kkkkkkkkkkkkkkkkk.",
  "....kkkkkkkkkkkkkkkk..",
  "....kkkkkkkkkkkkkkk...",
  "...kkkkkkkkkkkkkkkk...",
  "...kkkkk.kkkk.kkkkkk..",
  "..kkkk...kkk....kkkk..",
  ".kkkk....kkk.....kkkk.",
  ".kkk.....kkk......kkk.",
  ".kk......kkkk......kkk",
];

const PENGUIN = [
  "......kkkkk......",
  ".....kkkkkkk.....",
  "....kkkkkkkkk....",
  "....koookoook....",
  "....kokokokok....",
  "....kooyyyook....",
  "....kyyyyyyyk....",
  "....kkyyyyykk....",
  "...kkooyyyookk...",
  "..kkkoooooookkk..",
  ".kkkoooooooookkk.",
  ".kkkoooooooookkk.",
  "kkkkoooooooookkkk",
  "kkkkoooooooookkkk",
  "kk.koooooooook.kk",
  "..kkkoooooookkk..",
  ".yyyyykkkkkyyyyy.",
  "yyyyyyykkkyyyyyyy",
  ".yyyyyy...yyyyyy.",
];

const DINO = [
  "...........kkkkkkkk.",
  "..........kkkkkkkkkk",
  "..........kkokkkkkkk",
  "..........kkkkkkkkkk",
  "..........kkkkkkkkkk",
  "..........kkkkkk....",
  "..........kkkkkkkk..",
  "k........kkkkkk.....",
  "k.......kkkkkkk.....",
  "kk....kkkkkkkkkkk...",
  "kkk..kkkkkkkkkk.k...",
  "kkkkkkkkkkkkkkk.....",
  "kkkkkkkkkkkkkkk.....",
  ".kkkkkkkkkkkkk......",
  "..kkkkkkkkkkk.......",
  "...kkkkkkkkk........",
  "....kkkkkkk.........",
  "....kkk.kk..........",
  "....kk...k..........",
  "....k....k..........",
  "....kk...kk.........",
];

const ROBOT = [
  "....g.........g....",
  ".....g.......g.....",
  "......ggggggg......",
  "....ggggggggggg....",
  "...ggggggggggggg...",
  "...gggogggggoggg...",
  "...ggggggggggggg...",
  "...................",
  "gg.ggggggggggggg.gg",
  "gg.ggggggggggggg.gg",
  "gg.ggggggggggggg.gg",
  "gg.ggggggggggggg.gg",
  "gg.ggggggggggggg.gg",
  "...ggggggggggggg...",
  "...ggggggggggggg...",
  ".....ggg...ggg.....",
  ".....ggg...ggg.....",
  ".....ggg...ggg.....",
];

const HEART = [
  "..ppp...ppp..",
  ".ppppp.ppppp.",
  "pppppppppoopp",
  "ppppppppppopp",
  "ppppppppppppp",
  ".pppppppppPP.",
  "..pppppppPP..",
  "...pppppPP...",
  "....pppPP....",
  ".....pPP.....",
  "......P......",
];

const CURSOR = [
  "#...........", "##..........", "#o#.........", "#oo#........", "#ooo#.......", "#oooo#......", "#ooooo#.....",
  "#oooooo#....", "#ooooooo#...", "#oooooooo#..", "#ooooooooo#.", "#oooooo#####", "#ooo#oo#....", "#oo##oo#....",
  "#o#..#oo#...", "##...#oo#...", "#.....#oo#..", "......#oo#..", ".......##...",
];

const HOURGLASS = [
  "###############", "#lllllllllllll#", "###############", ".#ooooooooooo#.", ".#sssssssssss#.", "..#sssssssss#..",
  "...#sssssss#...", "....##sss##....", "......#s#......", "....##oso##....", "...#ooosooo#...", "..#oooosoooo#..",
  ".#ooosssssooo#.", ".#ossssssssso#.", "###############", "#lllllllllllll#", "###############",
];

const COMPUTER = [
  ".####################.", ".#llllllllllllllllll#.", ".#l################l#.", ".#l#bbbbbbbbbbbbbb#l#.",
  ".#l#bbbbbbbbbbbbbb#l#.", ".#l#bbbobbbbbbobbb#l#.", ".#l#bbbobbbbbbobbb#l#.", ".#l#bbbbbbbbbbbbbb#l#.",
  ".#l#bbbbobbbbobbbb#l#.", ".#l#bbbbboooobbbbb#l#.", ".#l#bbbbbbbbbbbbbb#l#.", ".#l################l#.",
  ".#llllllllllllllggll#.", ".####################.", ".......#dddddd#.......", "######################",
  "#llllllllllllllllllll#", "#lddlddlddlddlddlddll#", "#llddddddddddddddddll#", "######################",
];

const DIGITS = {
  0: [".####.", "######", "##..##", "##..##", "##..##", "##..##", "######", ".####."],
  2: [".####.", "######", "##..##", "....##", "..###.", ".##...", "######", "######"],
  4: ["##..##", "##..##", "##..##", "######", "######", "....##", "....##", "....##"],
};

const number = (value, color, line = NAVY) => {
  const cells = new Map();
  [...value].forEach((digit, index) =>
    cellsFrom(DIGITS[digit], { "#": color }, index * 8).forEach((fill, key) => cells.set(key, fill)),
  );
  return outline(cells, line);
};

// 네잎클로버: 가운데에 끝이 모이는 하트 네 장 + 줄기
const clover = () => {
  const cells = new Map();
  for (let t = 0; t <= 21; t += 0.5) {
    const x = Math.round((t / 21) ** 2 * 6);
    cells.set(`${x},${Math.round(t)}`, "#2f8f46");
    cells.set(`${x + 1},${Math.round(t)}`, "#2f8f46");
  }
  for (let x = -17; x <= 17; x += 1) {
    for (let y = -17; y <= 17; y += 1) {
      for (const [ax, ay] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const out = (x * ax + y * ay) / Math.SQRT2;
        const side = (x * ay - y * ax) / Math.SQRT2;
        const X = side / 6.2;
        const Y = (out - 7.4) / 6.2;
        const value = (X * X + Y * Y - 1) ** 3 - X * X * Y ** 3;
        if (value <= 0) {
          const vein = Math.abs(side) < 0.6 && out < 10;
          const edge = value > -0.12;
          cells.set(`${x},${y}`, vein ? "#a6e88f" : edge ? "#2f9e4f" : Y > 0.25 && X < 0 ? "#6fdc7c" : "#49c265");
        }
      }
    }
  }
  return outline(cells, "#1c5c31");
};

// 졸업모: 모자 몸통 → 마름모 판 → 노란 술
const gradCap = () => {
  const cells = new Map();
  for (let x = -7; x <= 7; x += 1) for (let y = 0; y <= 9 - Math.floor(Math.abs(x) / 4); y += 1) cells.set(`${x},${y}`, y > 6 ? "#2b2a6b" : "#3a3990");
  for (let x = -14; x <= 14; x += 1) for (let y = -6; y <= 6; y += 1) {
    const edge = Math.abs(x) / 14 + Math.abs(y) / 6;
    if (edge <= 1.02) cells.set(`${x},${y - 1}`, y < 0 && edge > 0.8 ? "#7d7be0" : "#5250c4");
  }
  for (let x = 0; x <= 11; x += 1) cells.set(`${x},${-1 + Math.round(x / 6)}`, "#ffd60a");
  for (let y = 1; y <= 7; y += 1) cells.set(`11,${y}`, "#ffd60a");
  for (let x = 10; x <= 12; x += 1) for (let y = 8; y <= 11; y += 1) cells.set(`${x},${y}`, y === 8 ? "#ff9f1c" : "#ffd60a");
  return outline(cells, NAVY);
};

const HANGUL = [
  ["....##.....", ".#########.", "....###....", "..##...##..", ".#.......#.", "###########", ".....#.....", ".....#.....", ".#########.", ".........#.", ".........#."],
  ["..###...#..", "........#..", "#######.#..", "........#..", "..###...###", ".#...#..#..", ".#...#..#..", ".#...#..#..", "..###...#..", "........#..", "........#.."],
  [".###...#.#.", ".......#.#.", "#####..#.#.", ".......#.#.", ".###...###.", "#...#..#.#.", "#...#..#.#.", "#...#..#.#.", ".###...#.#.", ".......#.#.", ".......#.#."],
];

const bubble = () => {
  const cells = new Map();
  const [w, h] = [44, 19];
  for (let x = 0; x < w; x += 1) {
    for (let y = 0; y < h; y += 1) {
      const corner = Math.min(x, w - 1 - x) + Math.min(y, h - 1 - y);
      if (corner >= 2) cells.set(`${x},${y}`, "#ffd3ea");
    }
  }
  for (let row = 0; row < 5; row += 1) for (let x = 0; x < 6 - row; x += 1) cells.set(`${9 + x},${h + row}`, "#ffd3ea");
  const result = outline(cells, NAVY);
  HANGUL.forEach((rows, index) => cellsFrom(rows, COLORS, 4 + index * 13, 4).forEach((fill, key) => result.set(key, fill)));
  return result;
};

// 로고는 원본 모양 그대로 앱 아이콘 모양 바탕에 얹는다. (simple-icons 의 path)
const logo = (path, color, background) =>
  wrap(
    `<rect x="16" y="16" width="480" height="480" rx="120" fill="#fff"/>` +
      `<rect x="42" y="42" width="428" height="428" rx="98" fill="${background}"/>` +
      `<path fill="${color}" transform="translate(112 112) scale(12)" d="${path}"/>`,
  );

const CLAUDE = "m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z";
const OPENAI = "M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z";
const GITHUB = "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12";

// 손하트를 하면 떠오르는 하트 세 가지: 테두리만, 차분한 분홍, 반짝이는 분홍
const BURST_HEART = [
  "..##...##..",
  ".#oo#.#oo#.",
  "#oooo#oooo#",
  "#ooooooooo#",
  "#ooooooooo#",
  ".#ooooooo#.",
  "..#ooooo#..",
  "...#ooo#...",
  "....#o#....",
  ".....#.....",
];

const burstHeart = (from, to, shine = 0) => {
  const cells = (key) =>
    BURST_HEART.flatMap((row, y) => [...row].map((cell, x) => (cell === key ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  const inside = cells("o");
  const fill = from
    ? `<defs><linearGradient id="a" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient><radialGradient id="b" cx=".3" cy=".3" r=".4"><stop offset="0" stop-color="#fff" stop-opacity="${shine}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><path d="${inside}" fill="url(#a)"/><path d="${inside}" fill="url(#b)"/>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="400" viewBox="0 0 11 10" shape-rendering="crispEdges">${fill}<path d="${cells("#")}" fill="#fddfe5"/></svg>\n`;
};

const STICKERS = {
  cat: pixelSvg(cellsFrom(CAT)),
  penguin: pixelSvg(cellsFrom(PENGUIN)),
  dino: pixelSvg(cellsFrom(DINO)),
  android: pixelSvg(cellsFrom(ROBOT)),
  "grad-cap": pixelSvg(gradCap()),
  clover: pixelSvg(clover()),
  "heart-pink": pixelSvg(outline(cellsFrom(HEART), "#b8317a")),
  "heart-sky": pixelSvg(outline(cellsFrom(HEART, { ...COLORS, p: SKY, P: "#4fb0ea" }), "#2378b5")),
  bubble: pixelSvg(bubble()),
  404: pixelSvg(number("404", COLORS.k, COLORS.o)),
  200: pixelSvg(number("200", SKY)),
  computer: pixelSvg(cellsFrom(COMPUTER)),
  cursor: pixelSvg(cellsFrom(CURSOR)),
  hourglass: pixelSvg(cellsFrom(HOURGLASS, { ...COLORS, s: COLORS.k })),
  "burst-empty": burstHeart(),
  "burst-flat": burstHeart("#e594a6", "#c9627d"),
  "burst-shiny": burstHeart("#ff9db3", "#ea4f78", 0.45),
  claude: logo(CLAUDE, "#fff", "#d97757"),
  github: logo(GITHUB, "#fff", "#181717"),
  gpt: logo(OPENAI, "#fff", "#000"),
};

for (const [name, svg] of Object.entries(STICKERS)) {
  writeFileSync(new URL(`../public/stickers/px-${name}.svg`, import.meta.url), svg);
}
