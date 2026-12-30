import type { Receipt } from "../lib/types.js";

export type Mood = "idle" | "scan" | "happy" | "hmm" | "shock" | "lost";
export type Tone = "good" | "so" | "bad" | "plain";
export type Line = { label: string; value: string; note?: string; stamp?: { text: string; tone: Tone } };

export function money(n: number | null): string {
  if (n === null) return "not known";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e4) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${Math.round(n).toLocaleString("en-US")}`;
}
export function pct(n: number): string {
  if (n < 0.005) return "0%";
  if (n >= 1000) return `${Math.round(n).toLocaleString("en-US")}%`;
  return `${n >= 100 ? Math.round(n) : Number(n.toFixed(n < 1 ? 2 : 1))}%`;
}
export function ageOf(born: number | null, now: number): string {
  if (!born) return "";
  const s = Math.max(0, now / 1000 - born);
  if (s < 90) return "just now";
  if (s < 5400) return `${Math.round(s / 60)} minutes ago`;
  if (s < 129600) return `${Math.round(s / 3600)} hours ago`;
  return `${Math.round(s / 86400)} days ago`;
}
const wallets = (n: number) => (n === 1 ? "1 wallet" : `${n} wallets`);
/** Coins the maker shut in the drawer are still the maker's coins. */
const makerBag = (m: NonNullable<Receipt["maker"]>) => ({ bought: m.bought, holds: m.holds + m.locked });
/** How much of a bag is left, 0 to 1. */
const left = (g: { bought: number; holds: number }) => (g.bought > 0 ? Math.min(1, g.holds / g.bought) : 1);
function bag(g: { bought: number; holds: number }): { text: string; tone: Tone } {
  const l = left(g);
  if (l < 0.02) return { text: "Bag empty", tone: "bad" };
  if (l < 0.9) return { text: `${Math.round(l * 100)}% left`, tone: "so" };
  return { text: "Still full", tone: "good" };
}

export function linesOf(r: Receipt): Line[] {
  const out: Line[] = [{ label: "Worth now", value: money(r.worth) }];
  if (r.top && r.worth) {
    const down = 1 - r.worth / r.top;
    out.push({ label: "Highest ever", value: money(r.top), note: down < 0.01 ? "It is at its top right now." : `Down ${pct(down * 100)}. It needs +${pct((r.top / r.worth - 1) * 100)} to get back.` });
  }
  if (r.maker) {
    out.push(r.maker.bought < 0.005
      ? { label: "The maker bought", value: "nothing", note: "No bag at the start.", stamp: { text: "No bag", tone: "good" } }
      : { label: "The maker bought", value: pct(r.maker.bought), note: `Still in that wallet: ${pct(r.maker.holds)}${r.maker.locked >= 0.005 ? `. In the drawer: ${pct(r.maker.locked)}` : ""}`, stamp: bag(makerBag(r.maker)) });
  }
  if (r.side && r.side.wallets > 0) {
    out.push({ label: "Side pockets", value: pct(r.side.bought), note: `${wallets(r.side.wallets)} filled inside the launch itself. Still there: ${pct(r.side.holds)}`, stamp: bag(r.side) });
  }
  if (r.fast) {
    out.push(r.fast.wallets === 0
      ? { label: "Fast hands", value: "nobody", note: "No one bought in the first 10 seconds.", stamp: { text: "Calm start", tone: "good" } }
      : { label: "Fast hands", value: pct(r.fast.bought), note: `${wallets(r.fast.wallets)} in the first 10 seconds. Still there: ${pct(r.fast.holds)}`, stamp: r.fast.bought >= 15 ? { text: "Big grab", tone: "bad" } : r.fast.bought >= 5 ? { text: "Some grab", tone: "so" } : { text: "Calm start", tone: "good" } });
  }
  out.push({ label: "The ramp", value: r.ramp.migrated ? "finished" : r.ramp.unit ? `${(r.ramp.filled * r.ramp.target).toFixed(2)} of ${r.ramp.target} ${r.ramp.unit}` : pct(r.ramp.filled * 100), note: r.ramp.migrated ? "It moved to the big pool." : "At the end it moves to the big pool." });
  out.push({ label: "Fee on each trade", value: `${Number(r.fee.total.toFixed(2))}%`, note: `${Number(r.fee.maker.toFixed(3))}% of the trade goes to the maker's side.` });
  if (r.binned >= 0.005) out.push({ label: "Burned forever", value: pct(r.binned) });
  if (r.drawer && r.drawer.percent >= 0.005) {
    const mine = r.maker?.locked ?? 0;
    const shut = r.drawer.until !== null && r.drawer.until * 1000 > r.at;
    const day = r.drawer.until ? new Date(r.drawer.until * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
    out.push({
      label: "In the drawer", value: pct(r.drawer.percent),
      note: mine < 0.005 ? "Put there by other wallets, not the maker." : shut ? `The maker shut ${pct(mine)}. It starts to open on ${day}.` : `The maker's date has passed. ${pct(mine)} can come out now.`,
      stamp: mine >= 0.005 && shut ? { text: "Locked", tone: "good" } : undefined,
    });
  }
  if (r.stamps) out.push({ label: "Stamps", value: r.stamps.toLocaleString("en-US") });
  return out;
}

/** Till's face follows the facts and says which one it is looking at. It is not advice. */
export function faceOf(r: Receipt): { mood: Mood; says: string } {
  if (r.side && r.side.bought >= 3) return { mood: "shock", says: `${r.side.wallets} side pockets!` };
  if (r.maker && r.maker.bought >= 0.005 && left(makerBag(r.maker)) < 0.02) return { mood: "shock", says: "The maker's bag is empty!" };
  if (r.fast && r.fast.bought >= 15) return { mood: "hmm", says: `Fast hands took ${pct(r.fast.bought)}` };
  if (r.maker && left(makerBag(r.maker)) < 0.9) return { mood: "hmm", says: "The maker's bag got lighter" };
  if (!r.maker) return { mood: "hmm", says: "I could not read the start" };
  return { mood: "happy", says: r.maker.bought < 0.005 ? "The maker took no bag" : "The maker still holds the bag" };
}
