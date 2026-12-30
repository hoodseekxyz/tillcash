let ctx: AudioContext | null = null;
let on = read();
function read() {
  try {
    return localStorage.getItem("till-sound") !== "off";
  } catch {
    return true;
  }
}
export const soundOn = () => on;
export function setSound(next: boolean) {
  on = next;
  try {
    localStorage.setItem("till-sound", next ? "on" : "off");
  } catch {
    /* private window */
  }
}
function tone(freq: number, at: number, len: number, type: OscillatorType, vol: number) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const t = ctx.currentTime + at;
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + len);
}
export function play(name: "beep" | "print" | "ching" | "sad" | "stamp") {
  if (!on) return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    if (name === "beep") tone(1480, 0, 0.13, "square", 0.05);
    if (name === "print") for (let i = 0; i < 12; i++) tone(180 + (i % 3) * 40, i * 0.07, 0.04, "sawtooth", 0.025);
    if (name === "ching") [1568, 2093, 2637].forEach((f, i) => tone(f, i * 0.07, 0.5, "triangle", 0.09));
    if (name === "sad") [392, 330, 262].forEach((f, i) => tone(f, i * 0.14, 0.24, "triangle", 0.08));
    if (name === "stamp") tone(110, 0, 0.16, "sine", 0.3);
  } catch {
    /* no sound here */
  }
}
