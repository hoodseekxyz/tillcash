/** The TillCash contract on X Layer. Empty until it is deployed; the site runs in practice mode until then. */
export const TILL_ADDRESS: string = "";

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
] as const;
