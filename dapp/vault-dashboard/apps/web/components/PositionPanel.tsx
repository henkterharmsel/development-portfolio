"use client";
import { useAccount } from "wagmi";
import { trpc } from "../lib/trpc";
import { Card, CardTitle } from "./ui/card";
import { formatBps, formatTokenAmount } from "@vault/shared";
import { SignInButton } from "./SignInButton";
import { DepositDialog } from "./DepositDialog";
import { RedeemDialog } from "./RedeemDialog";

export function PositionPanel() {
  const { address, isConnected } = useAccount();
  const state = trpc.vault.getState.useQuery();
  const pos = trpc.position.getByAddress.useQuery(address!, {
    enabled: Boolean(address),
  });

  if (!isConnected) {
    return (
      <Card>
        <CardTitle>Your position</CardTitle>
        <p className="mt-2 text-sm">Connect a wallet to view your position.</p>
      </Card>
    );
  }

  const dp = state.data?.settlementDecimals ?? 6;
  return (
    <Card>
      <CardTitle>Your position</CardTitle>
      <div className="mt-2 flex items-center gap-2">
        <SignInButton />
      </div>
      {pos.data && (
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <dt className="text-zinc-500">Shares</dt>
          <dd>{formatTokenAmount(pos.data.shares, state.data?.shareDecimals ?? 18)}</dd>
          <dt className="text-zinc-500">Value</dt>
          <dd>{formatTokenAmount(pos.data.value, dp)} {state.data?.settlementSymbol}</dd>
          <dt className="text-zinc-500">Pool share</dt>
          <dd>{formatBps(pos.data.poolShareBps)}</dd>
        </dl>
      )}
      <div className="mt-4 flex gap-2">
        <DepositDialog />
        <RedeemDialog />
      </div>
    </Card>
  );
}
