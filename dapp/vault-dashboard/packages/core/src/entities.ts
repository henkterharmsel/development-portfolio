import type { Address, Hex } from "viem";

export type VaultEventKind =
  | "deposit" | "redeem"
  | "liquidityProvisioned" | "liquidityWithdrawn"
  | "oracleUpdated" | "maxStalenessUpdated";

export interface VaultState {
  chainId: number;
  vault: Address;
  settlement: Address;
  settlementSymbol: string;
  settlementDecimals: number;
  shareSymbol: string;
  shareDecimals: number;
  pricePerShare: bigint;
  totalShares: bigint;
  totalManagedValue: bigint;
  liquidity: bigint;
  paused: boolean;
  blockNumber: bigint;
}

export interface Position {
  vault: Address;
  account: Address;
  shares: bigint;
  value: bigint;
  poolShareBps: number;
}

export interface VaultEvent {
  vault: Address;
  kind: VaultEventKind;
  blockNumber: bigint;
  logIndex: number;
  txHash: Hex;
  account: Address | null;
  assets: bigint | null;
  shares: bigint | null;
  pricePerShare: bigint | null;
}
