"use client";
import { trpc } from "../lib/trpc";
import { Card, CardTitle } from "./ui/card";
import { formatTokenAmount } from "@vault/shared";

export function VaultOverview() {
  const { data, isLoading } = trpc.vault.getState.useQuery();
  if (isLoading || !data) {
    return (
      <Card>
        <CardTitle>Vault</CardTitle>
        <p className="mt-2 text-sm">Loading…</p>
      </Card>
    );
  }
  const dp = data.settlementDecimals;
  return (
    <Card>
      <CardTitle>Vault {data.paused ? "(paused)" : ""}</CardTitle>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <dt className="text-zinc-500">Share price</dt>
        <dd>{formatTokenAmount(data.pricePerShare, dp)} {data.settlementSymbol}</dd>
        <dt className="text-zinc-500">Total value</dt>
        <dd>{formatTokenAmount(data.totalManagedValue, dp)} {data.settlementSymbol}</dd>
        <dt className="text-zinc-500">On-chain liquidity</dt>
        <dd>{formatTokenAmount(data.liquidity, dp)} {data.settlementSymbol}</dd>
        <dt className="text-zinc-500">Shares outstanding</dt>
        <dd>{formatTokenAmount(data.totalShares, data.shareDecimals)}</dd>
      </dl>
    </Card>
  );
}
