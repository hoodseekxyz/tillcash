import { useState } from "react";
import type { Coin } from "../lib/types.js";

const COLORS = ["#ff70a6", "#2bc48a", "#b14aed", "#7b5cff", "#ff8f3d", "#2f9bff"];
export function Pic({ coin }: { coin: Coin }) {
  const [bad, setBad] = useState(false);
  if (coin.image && !bad) return <img className="pic" src={coin.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} />;
  return <span className="pic pic-letter" style={{ background: COLORS[parseInt(coin.address.slice(2, 6), 16) % COLORS.length] }}>{[...coin.symbol][0]}</span>;
}
