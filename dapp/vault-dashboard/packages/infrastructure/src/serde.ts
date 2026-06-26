import type { VaultEvent } from "@vault/core";
import type { Address, Hex } from "viem";

export interface EventRow {
  vault: string; kind: string; blockNumber: bigint; logIndex: number; txHash: string;
  account: string | null; assets: string | null; shares: string | null; pricePerShare: string | null;
}

const s = (v: bigint | null) => (v === null ? null : v.toString());
const b = (v: string | null) => (v === null ? null : BigInt(v));

export function eventToRow(e: VaultEvent): EventRow {
  return {
    vault: e.vault, kind: e.kind, blockNumber: e.blockNumber, logIndex: e.logIndex, txHash: e.txHash,
    account: e.account, assets: s(e.assets), shares: s(e.shares), pricePerShare: s(e.pricePerShare),
  };
}

export function rowToEvent(r: EventRow): VaultEvent {
  return {
    vault: r.vault as Address, kind: r.kind as VaultEvent["kind"], blockNumber: r.blockNumber,
    logIndex: r.logIndex, txHash: r.txHash as Hex, account: r.account !== null ? (r.account as Address) : null,
    assets: b(r.assets), shares: b(r.shares), pricePerShare: b(r.pricePerShare),
  };
}
