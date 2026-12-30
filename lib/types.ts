export type Coin = { address: string; name: string; symbol: string; image: string | null };

export type ShelfCoin = Coin & {
  worth: number | null;
  /** Times it changed hands in the last ten minutes. */
  trades: number;
  born: number | null;
  /** 0 to 1 on the ramp; 1 once it has moved to the big pool. */
  ramp: number;
  migrated: boolean;
};
export type Shelf = { trending: ShelfCoin[]; fresh: ShelfCoin[]; at: number };

export type Receipt = Coin & {
  at: number;
  born: number | null;
  worth: number | null;
  top: number | null;
  ramp: { filled: number; target: number; unit: string; migrated: boolean };
  fee: { total: number; maker: number };
  /** What the maker's wallet took inside the launch itself, and what it holds now. Percent of supply. */
  maker: { wallet: string; bought: number; holds: number; /** Shut in the drawer by this same wallet. */ locked: number } | null;
  /** Other wallets filled inside the launch transaction itself. */
  side: { wallets: number; bought: number; holds: number } | null;
  /** Everyone else who bought in the first ten seconds. */
  fast: { wallets: number; bought: number; holds: number } | null;
  binned: number;
  /** Everything of this coin in the drawer, and the first date a slip of the maker opens. */
  drawer: { percent: number; until: number | null } | null;
  stamps: number | null;
};
