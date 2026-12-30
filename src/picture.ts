import type { Receipt } from "../lib/types.js";
import { ageOf, linesOf, type Tone } from "./facts.js";

const INK = "#241452";
const TONES: Record<Tone, string> = { good: "#14915f", so: "#c26a00", bad: "#d81e3f", plain: INK };

async function load(src: string | null): Promise<HTMLImageElement | null> {
  if (!src) return null;
  return new Promise((done) => {
    const i = new Image();
    i.crossOrigin = "anonymous";
    i.referrerPolicy = "no-referrer";
    const t = setTimeout(() => done(null), 4000);
    i.onload = () => (clearTimeout(t), done(i));
    i.onerror = () => (clearTimeout(t), done(null));
    i.src = src;
  });
}

/** The receipt as a picture people can post. */
export async function pictureOf(r: Receipt): Promise<Blob> {
  await document.fonts.ready;
  const lines = linesOf(r);
  const W = 1080;
  const heights = lines.map((l) => (l.note ? 104 : 66));
  const H = 470 + heights.reduce((a, b) => a + b, 0) + 190;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "#7bdff2";
  g.fillRect(0, 0, W, H);
  g.fillStyle = "#ffd166";
  g.fillRect(0, H - 150, W, 150);
  for (let x = 0; x < W; x += 90) {
    g.fillStyle = (x / 90) % 2 ? "#fff" : "#ff70a6";
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + 90, 0);
    g.lineTo(x + 90, 40);
    g.arc(x + 45, 40, 45, 0, Math.PI);
    g.fill();
  }
  const L = 110;
  const R = W - 110;
  const top = 118;
  const end = H - 70;
  g.fillStyle = "rgba(36,20,82,.2)";
  g.fillRect(L - 30, top + 14, R - L + 80, end - top);
  g.fillStyle = "#fffdf6";
  g.beginPath();
  g.moveTo(L - 40, top);
  g.lineTo(R + 40, top);
  g.lineTo(R + 40, end);
  const tooth = (R - L + 80) / 36;
  for (let i = 1; i <= 36; i++) g.lineTo(R + 40 - i * tooth, end + (i % 2 ? 18 : 0));
  g.closePath();
  g.fill();
  g.fillStyle = INK;
  g.textBaseline = "alphabetic";
  g.font = "54px 'Titan One'";
  g.fillText("TillCash", L, top + 78);
  g.font = "500 25px 'DM Mono'";
  g.textAlign = "right";
  g.fillText(new Date(r.at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }), R, top + 72);
  g.textAlign = "left";
  const pic = await load(r.image);
  const y0 = top + 120;
  g.save();
  g.beginPath();
  g.roundRect(L, y0, 150, 150, 28);
  g.fillStyle = "#ff70a6";
  g.fill();
  g.clip();
  if (pic) g.drawImage(pic, L, y0, 150, 150);
  else {
    g.fillStyle = "#fff";
    g.font = "96px 'Titan One'";
    g.textAlign = "center";
    g.fillText([...r.symbol][0] ?? "?", L + 75, y0 + 110);
  }
  g.restore();
  g.fillStyle = INK;
  g.font = "64px 'Titan One'";
  g.fillText(r.symbol, L + 178, y0 + 68, R - L - 178);
  g.font = "500 28px 'DM Mono'";
  g.fillText(r.name, L + 178, y0 + 108, R - L - 178);
  g.fillText(r.born ? `Made ${ageOf(r.born, r.at)}` : "", L + 178, y0 + 144);
  let y = y0 + 190;
  lines.forEach((l, i) => {
    g.strokeStyle = "rgba(36,20,82,.35)";
    g.setLineDash([8, 8]);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(L, y);
    g.lineTo(R, y);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = INK;
    g.font = "600 34px 'Fredoka Variable'";
    g.fillText(l.label, L, y + 45);
    let x = L + g.measureText(l.label).width + 18;
    if (l.stamp) {
      g.font = "600 24px 'Fredoka Variable'";
      const w = g.measureText(l.stamp.text).width + 26;
      g.strokeStyle = g.fillStyle = TONES[l.stamp.tone];
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(x, y + 17, w, 38, 10);
      g.stroke();
      g.fillText(l.stamp.text, x + 13, y + 44);
      x += w;
    }
    g.fillStyle = INK;
    g.font = "500 36px 'DM Mono'";
    g.textAlign = "right";
    g.fillText(l.value, R, y + 46);
    g.textAlign = "left";
    if (l.note) {
      g.font = "400 25px 'DM Mono'";
      g.fillText(l.note, L, y + 84, R - L);
    }
    y += heights[i];
  });
  g.font = "400 24px 'DM Mono'";
  g.fillText(r.address, L, y + 44, R - L);
  g.font = "38px 'Titan One'";
  g.fillText("tillcash.fun", L, y + 96);
  g.font = "400 23px 'DM Mono'";
  g.textAlign = "right";
  g.fillText("Read from X Layer. Not advice.", R, y + 93);
  return new Promise((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error("no picture"))), "image/png"));
}
