import { createPublicClient, createWalletClient, custom, defineChain, fallback, http, parseAbi, parseUnits, type Address, type EIP1193Provider } from "viem";
import { TILL_ABI, TILL_ADDRESS } from "../lib/till.js";

export const xlayer = defineChain({
  id: 196,
  name: "X Layer",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.xlayer.tech", "https://xlayerrpc.okx.com"] } },
  blockExplorers: { default: { name: "OKX Explorer", url: "https://web3.okx.com/explorer/x-layer/evm" } },
});
const reader = createPublicClient({ chain: xlayer, transport: fallback([http("https://rpc.xlayer.tech"), http("https://xlayerrpc.okx.com")]) });
const COIN = parseAbi(["function symbol() view returns (string)", "function decimals() view returns (uint8)", "function balanceOf(address) view returns (uint256)", "function allowance(address,address) view returns (uint256)", "function approve(address,uint256) returns (bool)"]);
const TILL = TILL_ADDRESS as Address;

export type SlipRow = { id: bigint; token: Address; symbol: string; amount: string; until: number; taken: boolean };

function provider(): EIP1193Provider {
  const w = window as unknown as { okxwallet?: EIP1193Provider; ethereum?: EIP1193Provider };
  const p = w.okxwallet ?? w.ethereum;
  if (!p) throw new Error("No wallet found. Open this page inside the OKX Wallet browser, or add a wallet to this one.");
  return p;
}
export async function connect(): Promise<Address> {
  const c = createWalletClient({ chain: xlayer, transport: custom(provider()) });
  const [a] = await c.requestAddresses();
  if ((await c.getChainId()) !== 196) {
    try {
      await c.switchChain({ id: 196 });
    } catch {
      await c.addChain({ chain: xlayer });
      await c.switchChain({ id: 196 });
    }
  }
  return a;
}
export function plain(e: unknown): string {
  // The contract's own reason sits deeper than the short message.
  let m = "";
  for (let x = e as { shortMessage?: string; message?: string; data?: { errorName?: string }; cause?: unknown } | undefined, i = 0; x && i < 6; x = x.cause as typeof x, i++) {
    m ||= x.shortMessage ?? x.message ?? "";
    if (x.data?.errorName) { m = x.data.errorName; break; }
  }
  if (/reject|denied/i.test(m)) return "You said no in your wallet. Nothing happened.";
  if (/insufficient funds/i.test(m)) return "You need a little OKB in this wallet to pay for gas.";
  if (/AlreadyStamped/.test(m)) return "You already stamped this one.";
  if (/TooEarly/.test(m)) return "Not yet. The drawer opens on its date.";
  if (/NotACoin|CoinRefused/.test(m)) return "This coin cannot go in the drawer. Check its address.";
  if (/BadDate/.test(m)) return "Pick a later date.";
  if (/AlreadyTaken/.test(m)) return "You already took this one out.";
  return m.split("\n")[0].slice(0, 160) || "That did not work. Try once more.";
}
type Fn = "shut" | "open" | "stamp";
async function send(from: Address, functionName: Fn, args: readonly unknown[]) {
  const { request } = await reader.simulateContract({ account: from, address: TILL, abi: TILL_ABI, functionName, args } as never);
  const hash = await createWalletClient({ account: from, chain: xlayer, transport: custom(provider()) }).writeContract(request as never);
  const done = await reader.waitForTransactionReceipt({ hash });
  if (done.status !== "success") throw new Error("X Layer refused it. Nothing moved.");
}
export const stampCoin = (from: Address, token: string) => send(from, "stamp", [token]);
export const openSlip = (from: Address, id: bigint) => send(from, "open", [id]);
export const hasStamped = (from: Address, token: string) => reader.readContract({ address: TILL, abi: TILL_ABI, functionName: "stamped", args: [from, token as Address] });

export async function shutDrawer(from: Address, token: Address, amount: string, until: number, say: (s: string) => void) {
  const decimals = await reader.readContract({ address: token, abi: COIN, functionName: "decimals" });
  const units = parseUnits(amount as `${number}`, decimals);
  const [have, allowed] = await Promise.all([
    reader.readContract({ address: token, abi: COIN, functionName: "balanceOf", args: [from] }),
    reader.readContract({ address: token, abi: COIN, functionName: "allowance", args: [from, TILL] }),
  ]);
  if (units <= 0n) throw new Error("Type how many coins to put in.");
  if (have < units) throw new Error("This wallet does not hold that many.");
  if (allowed < units) {
    say("1 of 2: let the drawer take these coins");
    const hash = await createWalletClient({ account: from, chain: xlayer, transport: custom(provider()) }).writeContract({ address: token, abi: COIN, functionName: "approve", args: [TILL, units] });
    await reader.waitForTransactionReceipt({ hash });
  }
  say("Shut the drawer in your wallet");
  await send(from, "shut", [token, units, BigInt(until)]);
}
export async function mySlips(owner: Address): Promise<SlipRow[]> {
  const [ids, list] = await reader.readContract({ address: TILL, abi: TILL_ABI, functionName: "slipsOfOwner", args: [owner, 0n, 30n] });
  return Promise.all(list.map(async (s, i) => {
    const [symbol, d] = await Promise.all([
      reader.readContract({ address: s.token, abi: COIN, functionName: "symbol" }).catch(() => "?"),
      reader.readContract({ address: s.token, abi: COIN, functionName: "decimals" }).catch(() => 18),
    ]);
    return { id: ids[i], token: s.token, symbol, amount: (Number(s.amount) / 10 ** d).toLocaleString("en-US", { maximumFractionDigits: 2 }), until: Number(s.until), taken: s.taken };
  }));
}
