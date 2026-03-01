import sharp from "sharp";

const COLS = 400;
const DENSITY = " .`'^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";

async function main() {
  const img = sharp("geoff-wsj-alpha.png");
  const meta = await img.metadata();
  const aspect = meta.height! / meta.width!;
  const rows = Math.round(COLS * aspect * 0.48);

  // Extract alpha channel at target dimensions
  const { data: alphaData } = await sharp("geoff-wsj-alpha.png")
    .resize(COLS, rows, { fit: "fill", kernel: "lanczos3" })
    .extractChannel(3) // alpha channel
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { data, info } = await img
    .greyscale()
    .normalize()
    .linear(1.4, -(1.4 - 1) * 128) // contrast boost
    .sharpen({ sigma: 1.2 })
    .resize(COLS, rows, { fit: "fill", kernel: "lanczos3" })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const chars: string[] = [];
  const brightness: number[][] = [];

  for (let y = 0; y < rows; y++) {
    let row = "";
    const brightRow: number[] = [];
    for (let x = 0; x < COLS; x++) {
      const alpha = alphaData[y * COLS + x];
      const pixel = data[y * info.width + x];
      const alphaFactor = alpha / 255.0;

      // Scale darkness by alpha — transparent/partial pixels fade out
      const darkness = (1.0 - pixel / 255.0) * alphaFactor;

      if (darkness < 0.08) {
        row += " ";
        brightRow.push(0);
        continue;
      }

      const adj = Math.max(0, Math.min(1, ((darkness - 0.08) / 0.92) ** 0.8));
      const idx = Math.min(Math.floor(adj * (DENSITY.length - 1)), DENSITY.length - 1);
      row += DENSITY[idx];
      brightRow.push(Math.min(1, adj * 2));
    }
    chars.push(row);
    brightness.push(brightRow);
  }

  const data_json = JSON.stringify({ chars, brightness });

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>ASCII Portrait</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    background: #f0ebe0;
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 100vh;
    overflow: hidden;
  }
  #container { display: flex; flex-direction: column; align-items: center; }
  canvas { display: block; }
  #controls {
    position: fixed;
    bottom: 25px;
    display: flex;
    gap: 15px;
    z-index: 10;
  }
  button {
    background: rgba(26,26,26,0.06);
    color: #1a1a1a;
    border: 1px solid rgba(26,26,26,0.2);
    padding: 10px 28px;
    font-family: "Courier New", monospace;
    font-size: 13px;
    cursor: pointer;
    letter-spacing: 3px;
    text-transform: uppercase;
    transition: all 0.3s;
  }
  button:hover {
    background: rgba(26,26,26,0.12);
    border-color: rgba(26,26,26,0.4);
  }
  #status {
    position: fixed;
    top: 18px;
    right: 25px;
    color: rgba(26,26,26,0.3);
    font-family: "Courier New", monospace;
    font-size: 11px;
    letter-spacing: 3px;
  }
</style>
</head>
<body>
<div id="container"><canvas id="canvas"></canvas></div>
<div id="controls">
  <button onclick="startAnimation()">REVEAL</button>
  <button onclick="resetAnimation()">RESET</button>
</div>
<div id="status"></div>
<script>
const DATA = ${data_json};
const T = DATA.chars;
const BR = DATA.brightness;
const R = T.length, C = T[0].length;
const SCRAMBLE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%&*+-=<>?";

const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");
const dpr = window.devicePixelRatio || 1;

const FONT_SIZE = 1.05;
const LINE_HEIGHT = FONT_SIZE * 1.15;
ctx.font = FONT_SIZE + "px 'Courier New', Consolas, monospace";
const CHAR_W = ctx.measureText("M").width;

const cw = C * CHAR_W;
const ch = R * LINE_HEIGHT;
canvas.width = Math.round(cw * dpr);
canvas.height = Math.round(ch * dpr);
canvas.style.width = (canvas.width / dpr) + "px";
canvas.style.height = (canvas.height / dpr) + "px";
canvas.style.background = "#f0ebe0";
ctx.scale(dpr, dpr);
ctx.font = FONT_SIZE + "px 'Courier New', Consolas, monospace";
ctx.textBaseline = "top";

let curChars = [];
let curAlpha = [];
let locked = [];
let animating = false;
let af = null;

function init() {
  curChars = [];
  curAlpha = [];
  locked = [];
  for (let y = 0; y < R; y++) {
    curChars.push(new Array(C).fill(" "));
    curAlpha.push(new Float32Array(C));
    locked.push(new Uint8Array(C));
  }
}

function rc() { return SCRAMBLE[Math.floor(Math.random() * SCRAMBLE.length)]; }

function render() {
  ctx.clearRect(0, 0, cw, ch);
  for (let y = 0; y < R; y++) {
    const yPos = y * LINE_HEIGHT;
    for (let x = 0; x < C; x++) {
      const ch_ = curChars[y][x];
      if (ch_ === " ") continue;
      const a = curAlpha[y][x];
      if (a < 0.01) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = "#0f1009";
      ctx.fillText(ch_, x * CHAR_W, yPos);
    }
  }
  ctx.globalAlpha = 1;
}

function buildOrder() {
  const cx = C / 2, cy = R / 2;
  const pos = [];
  for (let y = 0; y < R; y++) {
    for (let x = 0; x < C; x++) {
      if (T[y][x] === " ") continue; // skip background
      const dx = x - cx, dy = (y - cy) * 2.2;
      pos.push({ x, y, d: Math.sqrt(dx * dx + dy * dy) + (Math.random() - 0.5) * 22 });
    }
  }
  pos.sort((a, b) => a.d - b.d);
  return pos;
}

function startAnimation() {
  if (animating) return;
  animating = true;
  init();
  const ord = buildOrder();
  const tot = ord.length;
  const t0 = performance.now();

  function frame() {
    const e = performance.now() - t0;

    const p = Math.min(e / 5500, 1);
    const ea = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    const lc = Math.floor(ea * tot);

    for (let i = 0; i < lc; i++) {
      const s = ord[i];
      if (!locked[s.y][s.x]) {
        locked[s.y][s.x] = 1;
        curChars[s.y][s.x] = T[s.y][s.x];
        curAlpha[s.y][s.x] = BR[s.y][s.x];
      }
    }

    // Scramble only a band just ahead of the reveal frontier
    const band = Math.min(Math.floor(tot * 0.15), tot - lc);
    for (let i = lc; i < lc + band; i++) {
      const s = ord[i];
      if (locked[s.y][s.x]) continue;
      if (Math.random() < 0.65) {
        curChars[s.y][s.x] = rc();
        curAlpha[s.y][s.x] = (1 - p) * (0.1 + Math.random() * 0.35);
      } else {
        curChars[s.y][s.x] = " ";
        curAlpha[s.y][s.x] = 0;
      }
    }

    document.getElementById("status").textContent = "RESOLVING " + Math.floor(p * 100) + "%";

    if (p >= 1) {
      for (let y = 0; y < R; y++) {
        for (let x = 0; x < C; x++) {
          curChars[y][x] = T[y][x];
          curAlpha[y][x] = BR[y][x];
        }
      }
      document.getElementById("status").textContent = "COMPLETE";
      animating = false;
      render();
      return;
    }

    render();
    af = requestAnimationFrame(frame);
  }
  frame();
}

function resetAnimation() {
  animating = false;
  if (af) cancelAnimationFrame(af);
  init();
  render();
  document.getElementById("status").textContent = "";
}

init();
render();
</script>
</body>
</html>`;

  await Bun.write("index.html", html);
  console.log(`Generated index.html — ${rows} rows × ${COLS} cols, ${(html.length / 1024).toFixed(0)}KB`);
}

main();
