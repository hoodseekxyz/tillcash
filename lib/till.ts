/** The TillCash contract on X Layer (chain 196), deployed 31 December 2026. An empty string puts the site in practice mode. */
export const TILL_ADDRESS: string = "0x1a7233d23DE0CdCE43175F3CefEa2836Bfd5DA07";

/** The TillCash coin on Xeno. Empty until it is launched; every page shows it once it is set. */
export const COIN_ADDRESS: string = "0xB7c74601118A64872838177A57195a0206BDc86A";
export const TELEGRAM = "https://t.me/TillCash";

const slip = {
  type: "tuple[]",
  name: "list",
  components: [
    { name: "token", type: "address" },
    { name: "shutAt", type: "uint64" },
    { name: "owner", type: "address" },
    { name: "until", type: "uint64" },
    { name: "taken", type: "bool" },
    { name: "amount", type: "uint256" },
  ],
} as const;
const page = [{ type: "address" }, { type: "uint256" }, { type: "uint256" }] as const;

export const TILL_ABI = [
  { type: "function", name: "shut", stateMutability: "nonpayable", inputs: [{ type: "address" }, { type: "uint256" }, { type: "uint64" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "open", stateMutability: "nonpayable", inputs: [{ type: "uint256" }], outputs: [] },
  { type: "function", name: "stamp", stateMutability: "nonpayable", inputs: [{ type: "address" }], outputs: [] },
  { type: "function", name: "inDrawer", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "stampsOn", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "stampsBy", stateMutability: "view", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "stamped", stateMutability: "view", inputs: [{ type: "address" }, { type: "address" }], outputs: [{ type: "bool" }] },
  { type: "function", name: "slipsOfToken", stateMutability: "view", inputs: page, outputs: [{ type: "uint256[]", name: "ids" }, slip] },
  { type: "function", name: "slipsOfOwner", stateMutability: "view", inputs: page, outputs: [{ type: "uint256[]", name: "ids" }, slip] },
  { type: "error", name: "TooEarly", inputs: [{ type: "uint64" }] },
  { type: "error", name: "AlreadyTaken", inputs: [] },
  { type: "error", name: "NotYours", inputs: [] },
  { type: "error", name: "BadDate", inputs: [] },
  { type: "error", name: "NotACoin", inputs: [] },
  { type: "error", name: "NothingIn", inputs: [] },
  { type: "error", name: "CoinRefused", inputs: [] },
  { type: "error", name: "AlreadyStamped", inputs: [] },
] as const;
