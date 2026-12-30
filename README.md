# TillCash

Tap a Xeno coin, get its receipt. Live: https://www.tillcash.fun

- **Checkout**: the belt and the shelves show Xeno coins that are changing hands now. A receipt says who made the coin, how much the maker, side pockets and the first ten seconds took, and how much of it is still there.
- **The drawer**: `contracts/src/TillCash.sol`. Shut your own coins away until a date. No owner, no fee, no upgrade.
- **The card**: one stamp per wallet per coin. Worth nothing, on purpose.

Everything on a receipt is read from X Layer (chain 196), except the highest price, which comes from GeckoTerminal, and the OKB price, which comes from OKX.

TillCash has no coin. Not affiliated with Xeno, OKX or X Layer. The contract is tested but has not been audited by an outside firm.

```
npm install
npm run dev            # pages
npm run build
cd contracts && forge install foundry-rs/forge-std --no-git && forge test
```

After the contract is deployed, put its address in `lib/till.ts`. Until then the drawer and the card run in practice mode.
