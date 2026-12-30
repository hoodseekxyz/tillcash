import type { Receipt } from "../lib/types.js";
import { ageOf, linesOf } from "./facts.js";
import { Pic } from "./pic.js";

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const bars = (a: string) => [...a.slice(2)].map((c) => (parseInt(c, 16) % 4) + 1);

export function Slip({ r, stamped }: { r: Receipt; stamped: boolean }) {
  return (
    <article className="slip" aria-label={`Receipt for ${r.symbol}`}>
      <header className="slip-head">
        <strong>TillCash</strong>
        <span>{new Date(r.at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
      </header>
      <div className="slip-coin">
        <Pic coin={r} />
        <div>
          <h2>{r.symbol}</h2>
          <p>{r.name}</p>
          <p>{r.born ? `Made ${ageOf(r.born, r.at)}` : ""}</p>
        </div>
      </div>
      <dl>
        {linesOf(r).map((l) => (
          <div key={l.label} className="slip-line">
            <dt>{l.label}</dt>
            <dd>{l.value}</dd>
            {l.note ? <p>{l.note}</p> : null}
            {l.stamp ? <b className={`mark mark-${l.stamp.tone}`}>{l.stamp.text}</b> : null}
          </div>
        ))}
      </dl>
      <div className="barcode" aria-hidden="true">{bars(r.address).map((w, i) => <i key={i} style={{ width: w, marginRight: ((i * 7) % 3) + 1 }} />)}</div>
      <p className="slip-ca">{r.address}</p>
      <p className="slip-foot">Read from X Layer. A coin that left a wallet was moved, and that is not always a sale. This is not advice.</p>
      {stamped ? <span className="read-stamp">Read it!</span> : null}
    </article>
  );
}
