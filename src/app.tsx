import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { COIN_ADDRESS, TELEGRAM, TILL_ADDRESS } from "../lib/till.js";
import type { Receipt, Shelf, ShelfCoin } from "../lib/types.js";
import { faceOf, money, pct, type Mood } from "./facts.js";
import { Pic } from "./pic.js";
import { Slip } from "./slip.js";
import { play, setSound, soundOn } from "./sound.js";
import { Till } from "./till.js";

const LIVE = TILL_ADDRESS !== "";
const isAddress = (s: string) => /^0x[0-9a-fA-F]{40}$/.test(s);
const wallet = () => import("./wallet.js");

function usePath() {
  const [path, set] = useState(location.pathname);
  useEffect(() => {
    const f = () => set(location.pathname);
    addEventListener("popstate", f);
    return () => removeEventListener("popstate", f);
  }, []);
  const go = useCallback((to: string) => {
    if (to !== location.pathname) history.pushState(null, "", to);
    set(to);
  }, []);
  return [path, go] as const;
}
function A({ to, go, children, className, current }: { to: string; go: (p: string) => void; children: ReactNode; className?: string; current?: boolean }) {
  return (
    <a href={to} className={className} aria-current={current ? "page" : undefined} onClick={(e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      go(to);
      scrollTo(0, 0);
    }}>{children}</a>
  );
}

const CARD = "till-card";
function readCard(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CARD) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function App() {
  const [path, go] = usePath();
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [shelfBad, setShelfBad] = useState(false);
  const [sound, setS] = useState(soundOn());
  const [card, setCard] = useState<string[]>(readCard);

  useEffect(() => {
    let on = true;
    const read = async () => {
      try {
        const res = await fetch("/api/shelf");
        if (!res.ok) throw new Error();
        const s = (await res.json()) as Shelf;
        if (on) (setShelf(s), setShelfBad(false));
      } catch {
        if (on) setShelfBad(true);
      }
    };
    void read();
    const id = setInterval(() => !document.hidden && read(), 60_000);
    return () => ((on = false), clearInterval(id));
  }, []);

  const addStamp = useCallback((address: string) => {
    setCard((old) => {
      if (old.includes(address)) return old;
      const next = [...old, address].slice(-500);
      try {
        localStorage.setItem(CARD, JSON.stringify(next));
      } catch {
        /* private window */
      }
      return next;
    });
  }, []);

  const links = [["/", "Checkout"], ["/drawer", "The drawer"], ["/card", "My card"], ["/how", "How it works"]] as const;
  return (
    <>
      <header className="top">
        <A to="/" go={go} className="brand">TillCash</A>
        <nav aria-label="Pages">
          {links.map(([to, label]) => <A key={to} to={to} go={go} current={path === to || (to === "/" && path.startsWith("/r/"))}>{label}</A>)}
        </nav>
        <a className="tg" href={TELEGRAM} target="_blank" rel="noreferrer"><Plane /><span><i>Join </i>Telegram</span></a>
        <button type="button" className="sound" aria-pressed={sound} onClick={() => {
          setSound(!sound);
          setS(!sound);
          play("beep");
        }}>{sound ? "Sound on" : "Sound off"}</button>
      </header>
      {COIN_ADDRESS ? <OurCoin go={go} /> : null}
      {path === "/drawer" ? <Drawer go={go} /> : path === "/card" ? <Card card={card} go={go} /> : path === "/how" ? <How go={go} /> : (
        <Checkout key="checkout" path={path} go={go} shelf={shelf} shelfBad={shelfBad} card={card} addStamp={addStamp} />
      )}
      <footer className="foot">
        <div className="foot-tg">
          <p>News and help are in one place: <b>@TillCash</b> on Telegram.</p>
          <a className="tg" href={TELEGRAM} target="_blank" rel="noreferrer"><Plane /><span><i>Join </i>Telegram</span></a>
        </div>
        {COIN_ADDRESS
          ? <p><b>TillCash has one coin.</b> Its address is at the top of this page. Any other one is not ours.</p>
          : <p><b>There is no TillCash coin yet.</b> If one comes, its address will be on this page. If someone sells you one now, it is not ours.</p>}
        <p>We are not Xeno, OKX or X Layer. We only read what is on the chain. A receipt shows facts, and it is not advice.</p>
      </footer>
    </>
  );
}

const Plane = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 11.2 21.5 3.4c.9-.3 1.6.2 1.3 1.4l-3.3 15.5c-.2 1.1-.9 1.4-1.8.9l-5-3.7-2.4 2.3c-.3.3-.5.5-1 .5l.4-5.1 9.2-8.3c.4-.4-.1-.6-.6-.2L6.9 13.8 2 12.3c-1-.3-1-.8 0-1.1z" fill="currentColor" /></svg>;

/** Our own coin gets the same treatment as every other one: its address, and what its maker holds. */
function OurCoin({ go }: { go: (p: string) => void }) {
  const [copied, setCopied] = useState(false);
  const [r, setR] = useState<Receipt | null>(null);
  useEffect(() => {
    let on = true;
    fetch(`/api/receipt?token=${COIN_ADDRESS.toLowerCase()}`).then((x) => (x.ok ? x.json() : null)).then((x) => on && setR(x)).catch(() => {});
    return () => void (on = false);
  }, []);
  const m = r?.maker;
  const day = r?.drawer?.until ? new Date(r.drawer.until * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
  return (
    <section className="ours" aria-label="The TillCash coin">
      <div>
        <h2>{r ? `$${r.symbol} is on Xeno` : "Our coin is on Xeno"}</h2>
        {m ? <p>We bought {pct(m.bought)} at the start. {m.locked >= 0.005 ? `${pct(m.locked)} is shut in the drawer until ${day}. ` : ""}{pct(m.holds)} is in the maker's wallet now.</p> : <p>This is the only real address.</p>}
      </div>
      <button type="button" className="ca" onClick={async () => {
        try {
          await navigator.clipboard.writeText(COIN_ADDRESS);
          setCopied(true);
          play("beep");
          setTimeout(() => setCopied(false), 2000);
        } catch {
          /* the address can still be selected by hand */
        }
      }}><span>{COIN_ADDRESS}</span><b aria-live="polite">{copied ? "Copied" : "Copy"}</b></button>
      <div className="ours-go">
        <a href={`https://xeno.cash/token/${COIN_ADDRESS}`} target="_blank" rel="noreferrer">See it on Xeno</a>
        <A to={`/r/${COIN_ADDRESS}`} go={go}>Read our receipt</A>
      </div>
    </section>
  );
}

function Checkout({ path, go, shelf, shelfBad, card, addStamp }: { path: string; go: (p: string) => void; shelf: Shelf | null; shelfBad: boolean; card: string[]; addStamp: (a: string) => void }) {
  const wanted = path.startsWith("/r/") && isAddress(path.slice(3)) ? path.slice(3) : null;
  const [text, setText] = useState("");
  const [r, setR] = useState<Receipt | null>(null);
  const [mood, setMood] = useState<Mood>("idle");
  const [says, setSays] = useState("Pick a coin!");
  const [note, setNote] = useState("");
  const out = useRef<HTMLDivElement>(null);
  const turn = useRef(0);

  const ring = useCallback(async (address: string) => {
    const mine = ++turn.current;
    setR(null);
    setNote("");
    setMood("scan");
    setSays("Beep! Reading the chain…");
    play("beep");
    const slow = setTimeout(() => mine === turn.current && setSays("First time I see this one. Looking for its first second…"), 3500);
    try {
      const res = await fetch(`/api/receipt?token=${address.toLowerCase()}`);
      const body = await res.json();
      if (mine !== turn.current) return;
      if (!res.ok) {
        setMood("lost");
        play("sad");
        setSays(body.error === "not-xeno" ? "I do not sell that one" : "The chain is busy");
        setNote(body.error === "not-xeno" ? "This address is not a coin launched on Xeno. Check that you copied the coin's address and not a wallet." : "X Layer did not answer in time. Press the button again.");
        return;
      }
      const f = faceOf(body as Receipt);
      setR(body as Receipt);
      setMood(f.mood);
      setSays(f.says);
      play("print");
      setTimeout(() => play("ching"), 850);
      if (matchMedia("(max-width: 900px)").matches) setTimeout(() => out.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }), 250);
    } catch {
      if (mine !== turn.current) return;
      setMood("lost");
      setSays("No line");
      setNote("Your internet did not answer. Check it and press the button again.");
    } finally {
      clearTimeout(slow);
    }
  }, []);

  useEffect(() => {
    if (wanted) {
      setText(wanted);
      void ring(wanted);
    } else {
      turn.current++;
      setR(null);
      setMood("idle");
      setSays("Pick a coin!");
    }
  }, [wanted, ring]);

  const choose = (a: string) => {
    scrollTo({ top: 0, behavior: "smooth" });
    if (path === `/r/${a}`) void ring(a);
    else go(`/r/${a}`);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const a = text.trim().match(/0x[0-9a-fA-F]{40}/)?.[0];
    if (!a) {
      setNote("A coin's address starts with 0x and has 42 letters and numbers. Copy it from its Xeno page.");
      return;
    }
    choose(a);
  };

  return (
    <main>
      <div className="awning" aria-hidden="true" />
      <section className="scene">
        <div className="desk">
          <p className="bubble" aria-live="polite">{says}</p>
          <Till mood={mood} says={says} open={!!r} />
          <form onSubmit={submit} className="ask">
            <label htmlFor="ca">Paste a coin's address</label>
            <div>
              <input id="ca" value={text} onChange={(e) => setText(e.target.value)} placeholder="0x…" autoComplete="off" spellCheck={false} />
              <button type="submit" disabled={mood === "scan"}>{mood === "scan" ? "Ringing…" : "Ring it up"}</button>
            </div>
            {note ? <p className="note" role="alert">{note}</p> : null}
          </form>
        </div>
        <div className="printer" ref={out}>
          <div className="slot" aria-hidden="true" />
          {r ? <div className="paper" key={r.address + r.at}><Slip r={r} stamped={card.includes(r.address)} /></div> : (
            <div className="paper paper-idle">
              <div className="slip slip-hello">
                <h1>Every coin has a receipt.</h1>
                <p>Tap a coin on the belt. Till reads the chain and prints who made it, who grabbed it first, and who already left.</p>
              </div>
            </div>
          )}
          {r ? <Actions r={r} stamped={card.includes(r.address)} addStamp={addStamp} /> : null}
        </div>
      </section>
      <Belt coins={shelf?.trending ?? []} choose={choose} />
      <Aisles shelf={shelf} bad={shelfBad} choose={choose} />
    </main>
  );
}

function Actions({ r, stamped, addStamp }: { r: Receipt; stamped: boolean; addStamp: (a: string) => void }) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const link = `https://www.tillcash.fun/r/${r.address}`;
  const save = async () => {
    setBusy(true);
    try {
      const { pictureOf } = await import("./picture.js");
      const blob = await pictureOf(r);
      const file = new File([blob], `tillcash-${r.symbol.replace(/[^\p{L}\p{N}]/gu, "") || "coin"}.png`, { type: "image/png" });
      if (/Mobi|Android/i.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: link });
      else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        setMsg("Picture saved.");
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setMsg("The picture did not print. Try again.");
    }
    setBusy(false);
  };
  const stamp = async () => {
    setBusy(true);
    setMsg("");
    try {
      if (LIVE) {
        const w = await wallet();
        const from = await w.connect();
        if (!(await w.hasStamped(from, r.address))) await w.stampCoin(from, r.address);
      }
      play("stamp");
      addStamp(r.address);
    } catch (e) {
      setMsg((await wallet()).plain(e));
    }
    setBusy(false);
  };
  return (
    <div className="acts">
      <button type="button" onClick={stamp} disabled={busy || stamped} className="act-stamp">{stamped ? "Stamped" : "Stamp my card"}</button>
      <button type="button" onClick={save} disabled={busy}>Save the picture</button>
      <button type="button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(link);
          setMsg("Link copied.");
        } catch {
          setMsg(link);
        }
      }}>Copy the link</button>
      <a href={`https://xeno.cash/token/${r.address}`} target="_blank" rel="noreferrer">See it on Xeno</a>
      <p aria-live="polite">{msg}</p>
    </div>
  );
}

function Belt({ coins, choose }: { coins: ShelfCoin[]; choose: (a: string) => void }) {
  const list = coins.slice(0, 16);
  const run = (copy: boolean) => (
    <ul aria-hidden={copy || undefined}>
      {list.map((c) => (
        <li key={c.address}>
          <button type="button" tabIndex={copy ? -1 : 0} onClick={() => choose(c.address)} aria-label={`Ring up ${c.symbol}`}>
            <span className="tin"><Pic coin={c} /></span>
            <span className="tag">{c.symbol}</span>
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <section className="belt" aria-label="Coins on the belt">
      <div className="belt-run" style={{ animationDuration: `${Math.max(20, list.length * 4)}s` }}>
        {list.length ? <>{run(false)}{run(true)}</> : <ul aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <li key={i}><span className="tin tin-empty" /></li>)}</ul>}
      </div>
      <div className="belt-edge" aria-hidden="true" />
    </section>
  );
}

const AISLES = { busy: "Busy now", fresh: "Just arrived", done: "Finished the ramp" } as const;
function Aisles({ shelf, bad, choose }: { shelf: Shelf | null; bad: boolean; choose: (a: string) => void }) {
  const [tab, setTab] = useState<keyof typeof AISLES>("busy");
  const list = !shelf ? [] : tab === "busy" ? shelf.trending : tab === "fresh" ? shelf.fresh : shelf.trending.filter((c) => c.migrated);
  return (
    <section className="aisles">
      <div className="aisle-tabs" role="tablist" aria-label="Shelves">
        {(Object.keys(AISLES) as (keyof typeof AISLES)[]).map((k) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{AISLES[k]}</button>)}
      </div>
      <p className="aisle-note">{tab === "busy" ? "Xeno coins that changed hands the most in the last ten minutes." : tab === "fresh" ? "The newest coins from Xeno. Brand new coins are the riskiest ones." : "Busy coins that raised the full amount and moved to the big pool."}</p>
      {list.length ? (
        <ul className="shelf">
          {list.map((c) => (
            <li key={c.address}>
              <button type="button" onClick={() => choose(c.address)}>
                <Pic coin={c} />
                <b>{c.symbol}</b>
                <span className="price">{money(c.worth)}</span>
                <span className="ramp" aria-label={c.migrated ? "Ramp finished" : `Ramp ${Math.round(c.ramp * 100)}% full`}><i style={{ width: `${Math.max(3, c.ramp * 100)}%` }} className={c.migrated ? "full" : ""} /></span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="shelf-empty">{bad && !shelf ? "The shelves did not load. X Layer may be busy; we try again every minute." : !shelf ? "Filling the shelves…" : "Nothing on this shelf right now. Try another one."}</p>}
    </section>
  );
}

const TIMES = [["1 day", 1], ["3 days", 3], ["1 week", 7], ["2 weeks", 14], ["1 month", 30], ["3 months", 90], ["6 months", 180], ["12 months", 365]] as const;
function Drawer({ go }: { go: (p: string) => void }) {
  const [token, setToken] = useState("");
  const [amount, setAmount] = useState("");
  const [days, setDays] = useState(30);
  const [shut, setShut] = useState<{ amount: string; until: number } | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState<`0x${string}` | null>(null);
  const [rows, setRows] = useState<import("./wallet.js").SlipRow[]>([]);
  const date = (t: number) => new Date(t * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  const act = async (work: (w: Awaited<ReturnType<typeof wallet>>, a: `0x${string}`) => Promise<void>) => {
    setBusy(true);
    setMsg("");
    const w = await wallet();
    try {
      const a = await w.connect();
      setFrom(a);
      await work(w, a);
      setRows(await w.mySlips(a));
    } catch (e) {
      setMsg(w.plain(e));
    }
    setBusy(false);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = amount.trim();
    if (!/^\d+(\.\d+)?$/.test(n) || Number(n) <= 0) return setMsg("Type how many coins to put in, like 1000.");
    if (LIVE && !isAddress(token.trim())) return setMsg("Paste the coin's address. It starts with 0x.");
    const until = Math.floor(Date.now() / 1000) + days * 86400;
    if (LIVE) {
      if (!confirm(`Put ${n} coins in the drawer until ${date(until)}?\n\nNobody can take them out before that date. Not even you.`)) return;
      await act(async (w, a) => {
        await w.shutDrawer(a, token.trim() as `0x${string}`, n, until, setMsg);
        setMsg("");
        setShut({ amount: n, until });
        play("ching");
      });
    } else {
      setMsg("");
      setShut({ amount: n, until });
      play("ching");
    }
  };
  return (
    <main className="page">
      <div className="awning" aria-hidden="true" />
      <section className="drawer-page">
        <div className="drawer-art">
          <Till mood={shut ? "happy" : "idle"} says={shut ? "Shut!" : "Open"} open={!shut} />
          {shut ? (
            <div className="mini-slip">
              <b>{LIVE ? "Shut in the drawer" : "Practice slip"}</b>
              <span>{Number(shut.amount).toLocaleString("en-US")} coins</span>
              <span>Opens {date(shut.until)}</span>
              <button type="button" onClick={() => setShut(null)}>Do another</button>
            </div>
          ) : null}
        </div>
        <div>
          <h1>Shut your bag in the drawer.</h1>
          <p className="lead">Did you make a coin? Put your own bag in and pick a date. Before that date nobody can take it out, not even you. Your coin's receipt then shows a green mark.</p>
          {!LIVE ? <p className="practice">The real drawer is not on X Layer yet. This one is for practice and moves no coins.</p> : <p className="practice">This is real. Try a small amount first. The code is <a href={`https://repo.sourcify.dev/196/${TILL_ADDRESS}`} target="_blank" rel="noreferrer">open for anyone to read</a> and tested, but no outside firm has checked it.</p>}
          <form onSubmit={submit} className="lock">
            {LIVE ? <label>The coin's address<input value={token} onChange={(e) => setToken(e.target.value)} placeholder="0x…" spellCheck={false} autoComplete="off" /></label> : null}
            <label>How many coins<input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="1000" /></label>
            <fieldset><legend>Until when</legend>{TIMES.map(([t, d]) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}>{t}</button>)}</fieldset>
            <button type="submit" className="big" disabled={busy}>{busy ? "Waiting for your wallet…" : LIVE ? "Shut the drawer" : "Try it"}</button>
            {msg ? <p className="note" role="alert">{msg}</p> : null}
          </form>
          {LIVE ? (
            <div className="slips">
              {!from ? <button type="button" disabled={busy} onClick={() => act(async () => {})}>Show my slips</button> : rows.length === 0 ? <p>This wallet has nothing in the drawer.</p> : (
                <ul>{rows.map((s) => {
                  const ready = Date.now() / 1000 >= s.until;
                  return <li key={String(s.id)}><b>{s.amount} {s.symbol}</b><span>{s.taken ? "Taken out" : ready ? "Ready" : `Opens ${date(s.until)}`}</span>{!s.taken && ready ? <button type="button" disabled={busy} onClick={() => act((w, a) => w.openSlip(a, s.id))}>Take it out</button> : null}</li>;
                })}</ul>
              )}
            </div>
          ) : null}
          <p>Want to check someone else? <A to="/" go={go}>Ring up their coin</A>.</p>
        </div>
      </section>
    </main>
  );
}

function Card({ card, go }: { card: string[]; go: (p: string) => void }) {
  const full = Math.floor(card.length / 10);
  const on = card.length % 10;
  const shown = card.length > 0 && on === 0 ? 10 : on;
  return (
    <main className="page">
      <div className="awning" aria-hidden="true" />
      <section className="card-page">
        <h1>{card.length === 0 ? "Your card is empty." : shown === 10 ? "Card full! Good reader." : `${10 - shown} more to fill this card.`}</h1>
        <div className="loyal" aria-label={`${shown} of 10 stamps`}>
          <p>TillCash reader card</p>
          <div>{Array.from({ length: 10 }, (_, i) => <span key={i} className={i < shown ? "hole hit" : "hole"} style={{ rotate: `${((i * 47) % 30) - 15}deg` }}>{i < shown ? <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 21 l8 9 L32 11" /></svg> : i + 1}</span>)}</div>
        </div>
        <p className="lead">Read a receipt, then press “Stamp my card”. One coin, one stamp. Stamps are for fun: they are not money and never will be.</p>
        {full > 0 ? <p>Full cards: <b>{full}</b></p> : null}
        <p><A to="/" go={go} className="big">Go read a receipt</A></p>
      </section>
    </main>
  );
}

const WORDS: [string, string][] = [
  ["The maker", "The wallet that pressed Launch. Many makers buy some of their own coin first. That is allowed. What matters is what they do with it next."],
  ["Side pockets", "Sometimes one launch fills many wallets at the very same moment. They may all belong to one person. Till counts them for you."],
  ["Fast hands", "Bots can buy in the first seconds, before a person can click. Till counts who bought in the first ten seconds and how much of it is still there."],
  ["The ramp", "A Xeno coin starts on a ramp. When it has raised the full amount, often 60 OKB, it moves to the big pool."],
  ["Getting back", "If a coin falls by half, it must double to get back. A fall of 90% needs a rise of 900%. The receipt does this sum for you."],
  ["The drawer", "A maker can shut their own bag away until a date. It is a small program on X Layer with no boss and no fee."],
];
function How({ go }: { go: (p: string) => void }) {
  return (
    <main className="page">
      <div className="awning" aria-hidden="true" />
      <section className="how-page">
        <h1>What the words on the receipt mean</h1>
        <dl>{WORDS.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
        {LIVE ? <><h2>The drawer's address</h2><p className="addr"><a href={`https://web3.okx.com/explorer/x-layer/evm/address/${TILL_ADDRESS}`} target="_blank" rel="noreferrer">{TILL_ADDRESS}</a></p></> : null}
        <h2>What Till cannot see</h2>
        <p>Till does not know who owns a wallet. A coin that left a wallet may have been sold, sent to a friend, or locked somewhere else. A happy face does not mean a coin is safe. Any coin can go to zero.</p>
        <p><A to="/" go={go} className="big">Ring up a coin</A></p>
      </section>
    </main>
  );
}
