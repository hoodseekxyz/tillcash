import { createPublicClient, decodeAbiParameters, encodeAbiParameters, fallback, getAddress, http, keccak256, pad, parseAbi, type Address, type Hex } from "viem";
import { TILL_ABI, TILL_ADDRESS } from "./till.js";
import type { Receipt, Shelf, ShelfCoin } from "./types.js";

const FACTORY = "0xd8661274B6b7E4c576A18CbD797F7727D73608E4" as Address;
const HOOK = "0xe6962A9523Ae386C231B195892F0C6CD478AE8Ec" as Address;
const POOLS = "0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32" as Address;
const DEAD = "0x000000000000000000000000000000000000dEaD" as Address;
const ZERO = "0x0000000000000000000000000000000000000000";
const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const GECKO = "https://api.geckoterminal.com/api/v2/networks/x-layer";
/** X Layer lands about one block a second, so ten blocks after the launch block are the first ten seconds. */
const FAST_BLOCKS = 10n;

const client = createPublicClient({
  transport: fallback([http("https://rpc.xlayer.tech", { retryCount: 3, timeout: 8000 }), http("https://xlayerrpc.okx.com", { retryCount: 3, timeout: 8000 })]),
});

const COIN = parseAbi([
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function contractURI() view returns (string)",
  "function factory() view returns (address)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
]);
const HOOK_ABI = parseAbi([
  "function launchOf(address) view returns (address quote, uint24 feePpm, uint24 padFeePpm, int24 startTick, int24 targetTick, bool migrated, address payout, uint128 curveLiquidity, uint128 upper, uint128 lower, uint256 creatorFees)",
  "function poolKeyOf(address) view returns ((address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks))",
]);
const POOL_ABI = parseAbi(["function extsload(bytes32) view returns (bytes32)"]);
const MULTI = "0xcA11bde05977b3631167028862bE2a173976CA11" as Address;

type Call = { address: Address; abi: readonly unknown[]; functionName: string; args?: readonly unknown[] };
/** Many reads in one request. A read that fails comes back as null. */
async function read(calls: Call[]): Promise<unknown[]> {
  if (!calls.length) return [];
  const out = await client.multicall({ contracts: calls as never, multicallAddress: MULTI, allowFailure: true });
  return (out as { status: string; result?: unknown }[]).map((r) => (r.status === "success" ? (r.result as unknown) : null));
}

async function getJson<T>(url: string, ms = 5000): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(ms) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

const memo = new Map<string, { at: number; value: unknown }>();
async function keep<T>(key: string, ms: number, make: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.value as T;
  const value = await make();
  if (value !== null) {
    if (memo.size > 2000) memo.clear();
    memo.set(key, { at: Date.now(), value });
  }
  return value;
}

/** The picture a coin names in its own on-chain contractURI. */
async function pictureOf(uri: unknown): Promise<string | null> {
  if (typeof uri !== "string" || !uri.startsWith("https://xeno.cash/")) return null;
  return keep(`pic:${uri}`, 86_400_000, async () => {
    const meta = await getJson<{ image?: string }>(uri, 4000);
    return typeof meta?.image === "string" && /^https:\/\/[^\s"'<>]+$/.test(meta.image) ? meta.image : null;
  });
}

async function okbUsd(): Promise<number | null> {
  return keep("okb", 15_000, async () => {
    const t = await getJson<{ data: { last: string }[] }>("https://www.okx.com/api/v5/market/ticker?instId=OKB-USDT");
    const n = Number(t?.data?.[0]?.last);
    return n > 0 ? n : null;
  });
}

const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, max);

type Launch = { quote: string; feePpm: number; padFeePpm: number; startTick: number; targetTick: number; migrated: boolean };
function launchFrom(v: unknown): Launch | null {
  if (!Array.isArray(v)) return null;
  return { quote: String(v[0]), feePpm: Number(v[1]), padFeePpm: Number(v[2]), startTick: Number(v[3]), targetTick: Number(v[4]), migrated: Boolean(v[5]) };
}
type Key = { currency0: Address; currency1: Address; fee: number; tickSpacing: number; hooks: Address };
const idOf = (key: Key): Hex =>
  keccak256(encodeAbiParameters([{ type: "address" }, { type: "address" }, { type: "uint24" }, { type: "int24" }, { type: "address" }], [key.currency0, key.currency1, key.fee, key.tickSpacing, key.hooks]));
const slotOf = (key: Key): Hex => keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "uint256" }], [idOf(key), 6n]));
const rootOf = (word: unknown) => (typeof word === "string" ? Number(BigInt(word) & ((1n << 160n) - 1n)) / 2 ** 96 : 0);

/** Share of the raise already in: 0 at the start of the curve, 1 at the end. Exact, because the curve is one range. */
function filled(l: Launch, key: Key, root: number): number {
  if (l.migrated) return 1;
  if (!root) return 0;
  const first = l.quote.toLowerCase() === key.currency0.toLowerCase();
  const at = (s: number) => (first ? 1 / s : s);
  const a = at(1.0001 ** (l.startTick / 2));
  const b = at(1.0001 ** (l.targetTick / 2));
  return Math.min(1, Math.max(0, (at(root) - a) / (b - a)));
}

type Log = { address: Address; blockNumber: Hex; transactionHash: Hex; topics: Hex[]; data: Hex };
const hex = (n: bigint) => `0x${n.toString(16)}` as Hex;
/** The public node answers at most 100 blocks at a time. */
async function logs(from: bigint, to: bigint, topics: (Hex | null)[], address?: Address): Promise<Log[]> {
  return (await client.request({ method: "eth_getLogs", params: [{ ...(address ? { address } : {}), topics: topics as never, fromBlock: hex(from), toBlock: hex(to) }] })) as unknown as Log[];
}

const LOOK = 6;

/** The belt: which Xeno coins changed hands most in the last ten minutes, and the newest launches. Counted from the chain. */
export async function readShelf(): Promise<Shelf> {
  const head = await client.getBlock();
  const okb = await okbUsd();
  const spans = Array.from({ length: LOOK }, (_, i) => [head.number - BigInt(100 * i + 99), head.number - BigInt(100 * i)] as const);
  const pool = pad(POOLS.toLowerCase() as Hex);
  const trades = new Map<string, number>();
  const born = new Map<string, number>();
  for (const [a, b] of spans) {
    const [out, back, launches] = await Promise.all([logs(a, b, [TRANSFER, pool]), logs(a, b, [TRANSFER, null, pool]), logs(a, b, [], FACTORY)]);
    for (const l of [...out, ...back]) if (l.topics.length === 3) trades.set(l.address.toLowerCase(), (trades.get(l.address.toLowerCase()) ?? 0) + 1);
    for (const l of launches) if (l.topics.length === 4) born.set(`0x${l.topics[1].slice(26)}`, Number(head.timestamp) - Number(head.number - BigInt(l.blockNumber)));
  }
  const now = Date.now();
  const busy = [...trades].sort((a, b) => b[1] - a[1]).slice(0, 45).map(([a]) => a);
  const fresh = [...born].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([a]) => a);
  const all = [...new Set([...busy, ...fresh])] as Address[];
  const v = await read(all.flatMap((address) => [
    { address, abi: COIN, functionName: "factory" },
    { address, abi: COIN, functionName: "name" },
    { address, abi: COIN, functionName: "symbol" },
    { address, abi: COIN, functionName: "contractURI" },
    { address, abi: COIN, functionName: "totalSupply" },
    { address: HOOK, abi: HOOK_ABI, functionName: "launchOf", args: [address] },
    { address: HOOK, abi: HOOK_ABI, functionName: "poolKeyOf", args: [address] },
  ]));
  const xeno = all.map((address, i) => ({ address, v: v.slice(i * 7, i * 7 + 7) })).filter((c) => String(c.v[0]).toLowerCase() === FACTORY.toLowerCase() && c.v[5] && c.v[6]);
  const slots = await read(xeno.map((c) => ({ address: POOLS, abi: POOL_ABI, functionName: "extsload", args: [slotOf(c.v[6] as Key)] })));
  const coins = new Map<string, ShelfCoin>();
  await Promise.all(xeno.map(async (c, i) => {
    const l = launchFrom(c.v[5])!;
    const key = c.v[6] as Key;
    const root = rootOf(slots[i]);
    coins.set(c.address, {
      address: getAddress(c.address), name: clean(c.v[1], 32), symbol: clean(c.v[2], 12), image: await pictureOf(c.v[3]),
      worth: l.quote === ZERO && okb && root ? (inQuote(key, c.address, root) * okb * Number(c.v[4])) / 1e18 : null,
      trades: trades.get(c.address) ?? 0, born: born.get(c.address) ?? null, ramp: filled(l, key, root), migrated: l.migrated,
    });
  }));
  const pick = (list: string[]) => list.map((a) => coins.get(a)).filter((c): c is ShelfCoin => !!c);
  return { trending: pick(busy).slice(0, 24), fresh: pick(fresh).slice(0, 12), at: now };
}

/** Price of one coin unit in units of the pair. */
const inQuote = (key: Key, token: string, root: number) => (key.currency0.toLowerCase() === token.toLowerCase() ? root * root : 1 / (root * root));

/** The first block that has the coin's code, found by halving. The launchpad is younger than its own first block. */
async function firstBlock(token: Address): Promise<bigint> {
  let hi = await client.getBlockNumber();
  let step = 4096n;
  let lo = hi - step;
  while (await client.getCode({ address: token, blockNumber: lo })) {
    hi = lo;
    step *= 4n;
    lo = hi > step ? hi - step : 0n;
    if (lo === 0n) break;
  }
  while (hi - lo > 40n) {
    const mid = (lo + hi) / 2n;
    if (await client.getCode({ address: token, blockNumber: mid })) hi = mid;
    else lo = mid;
  }
  return lo;
}

type Birth = { block: number; time: number; maker: Address; target: number; bought: number; side: { wallet: Address; got: number }[]; fast: { wallet: Address; got: number }[] };
/** What happened in the launch block and the ten seconds after it. It never changes, so it is read once. */
async function birthOf(token: Address, supply: bigint): Promise<Birth | null> {
  return keep(`birth:${token}`, 86_400_000, async () => {
    const near = await firstBlock(token);
    const log = (await logs(near, near + 45n, [null, pad(token.toLowerCase() as Hex)], FACTORY)).find((l) => l.topics.length === 4 && l.data.length > 64 * 6);
    if (!log) return null;
    const block = BigInt(log.blockNumber);
    const maker = getAddress(`0x${log.topics[2].slice(26)}`);
    const [, , , , , target] = decodeAbiParameters([{ type: "bytes32" }, { type: "address" }, { type: "uint256" }, { type: "uint256" }, { type: "uint256" }, { type: "uint256" }], log.data);
    const moves = await logs(block, block + FAST_BLOCKS, [TRANSFER, pad(POOLS.toLowerCase() as Hex)], token);
    let bought = 0;
    const side = new Map<Address, number>();
    const fast = new Map<Address, number>();
    for (const m of moves) {
      const to = getAddress(`0x${m.topics[2].slice(26)}`);
      const got = (Number(BigInt(m.data)) / Number(supply)) * 100;
      if (to === HOOK) continue;
      if (m.transactionHash === log.transactionHash) {
        if (to === maker) bought += got;
        else side.set(to, (side.get(to) ?? 0) + got);
      }
      else if (to !== maker) fast.set(to, (fast.get(to) ?? 0) + got);
    }
    const head = await client.getBlock({ blockNumber: block });
    return { block: Number(block), time: Number(head.timestamp), maker, target: Number(target), bought, side: [...side].map(([wallet, got]) => ({ wallet, got })), fast: [...fast].map(([wallet, got]) => ({ wallet, got })) };
  });
}

/** Highest price so far and the last one, in dollars, from a public market list. Null when it does not answer. */
async function marketOf(token: string, pool: Hex): Promise<{ top: number; last: number } | null> {
  return keep(`top:${token}`, 180_000, async () => {
    const c = await getJson<{ data: { attributes: { ohlcv_list: number[][] } } }>(`${GECKO}/pools/${pool}/ohlcv/hour?limit=1000&token=${token.toLowerCase()}`);
    const k = c?.data?.attributes?.ohlcv_list;
    return k?.length ? { top: Math.max(...k.map((x) => x[2])), last: k[0][4] } : null;
  });
}

export class NotXeno extends Error {}

export async function readReceipt(input: string): Promise<Receipt> {
  const token = getAddress(input);
  const till = TILL_ADDRESS as Address;
  const base: Call[] = [
    { address: token, abi: COIN, functionName: "factory" },
    { address: token, abi: COIN, functionName: "name" },
    { address: token, abi: COIN, functionName: "symbol" },
    { address: token, abi: COIN, functionName: "contractURI" },
    { address: token, abi: COIN, functionName: "totalSupply" },
    { address: token, abi: COIN, functionName: "balanceOf", args: [DEAD] },
    { address: HOOK, abi: HOOK_ABI, functionName: "launchOf", args: [token] },
    { address: HOOK, abi: HOOK_ABI, functionName: "poolKeyOf", args: [token] },
  ];
  if (till) base.push({ address: till, abi: TILL_ABI, functionName: "inDrawer", args: [token] }, { address: till, abi: TILL_ABI, functionName: "stampsOn", args: [token] });
  const v = await read(base);
  const l = launchFrom(v[6]);
  if (String(v[0]).toLowerCase() !== FACTORY.toLowerCase() || !l || !v[7]) throw new NotXeno();
  const supply = v[4] as bigint;
  const key = v[7] as Key;
  const share = (n: unknown) => (typeof n === "bigint" ? (Number(n) / Number(supply)) * 100 : 0);

  const [slot, okb, image, birth, market] = await Promise.all([
    read([{ address: POOLS, abi: POOL_ABI, functionName: "extsload", args: [slotOf(key)] }]),
    okbUsd(),
    pictureOf(v[3]),
    birthOf(token, supply).catch((e) => (console.error("birth", e?.shortMessage ?? e), null)),
    marketOf(token, idOf(key)),
  ]);
  const root = rootOf(slot[0]);
  const native = l.quote === ZERO;
  const worth = native && okb && root ? (inQuote(key, token, root) * okb * Number(supply)) / 1e18 : market ? (market.last * Number(supply)) / 1e18 : null;
  let maker: Receipt["maker"] = null;
  let side: Receipt["side"] = null;
  let fast: Receipt["fast"] = null;
  let opens: number | null = null;
  if (birth) {
    const now = await read([birth.maker, ...birth.side.map((f) => f.wallet), ...birth.fast.map((f) => f.wallet)].map((w) => ({ address: token, abi: COIN, functionName: "balanceOf", args: [w] })));
    // A wallet may have bought more later; only what it took at the start counts here.
    const group = (list: { got: number }[], at: number) => ({ wallets: list.length, bought: list.reduce((n, f) => n + f.got, 0), holds: list.reduce((n, f, i) => n + Math.min(f.got, share(now[at + i])), 0) });
    // Read by owner, so nobody else can crowd the maker's slips out or pose as the maker.
    const own = till ? (await read([{ address: till, abi: TILL_ABI, functionName: "slipsOfOwner", args: [birth.maker, 0n, 200n] }]))[0] as [bigint[], { token: Address; amount: bigint; until: bigint; taken: boolean }[]] | null : null;
    const slips = own?.[1]?.filter((s) => !s.taken && s.token.toLowerCase() === token.toLowerCase()) ?? [];
    if (slips.length) opens = Math.min(...slips.map((s) => Number(s.until)));
    maker = { wallet: birth.maker, bought: birth.bought, holds: share(now[0]), locked: share(slips.reduce((n, s) => n + s.amount, 0n)) };
    side = group(birth.side, 1);
    fast = group(birth.fast, 1 + birth.side.length);
  }
  const topWorth = market ? (market.top * Number(supply)) / 1e18 : null;
  return {
    address: token, name: clean(v[1], 32), symbol: clean(v[2], 12), image, at: Date.now(), born: birth?.time ?? null,
    worth, top: topWorth && worth ? Math.max(topWorth, worth) : topWorth,
    ramp: { filled: filled(l, key, root), target: native ? Math.round((birth ? birth.target / 1e18 : 60) * 100) / 100 : 0, unit: native ? "OKB" : "", migrated: l.migrated },
    fee: { total: l.feePpm / 1e4, maker: (l.feePpm - l.padFeePpm) / 1e4 },
    maker, side, fast, binned: share(v[5]),
    drawer: till ? { percent: share(v[8]), until: opens } : null,
    stamps: till ? Number(v[9] ?? 0) : null,
  };
}
