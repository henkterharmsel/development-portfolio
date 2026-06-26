"use client";
import { useState } from "react";
import { useAccount } from "wagmi";
import { parseUnits } from "viem";
import { vaultAbi } from "@vault/contracts";
import { vaultAddress } from "../lib/wagmi";
import { trpc } from "../lib/trpc";
import { useVaultWrite } from "../lib/useVaultWrite";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";

export function DepositDialog() {
  const { address } = useAccount();
  const [amount, setAmount] = useState("");
  const { data: state } = trpc.vault.getState.useQuery();
  const decimals = state?.settlementDecimals ?? 6;
  const assets = amount ? parseUnits(amount, decimals) : 0n;
  const { errorText, label, submit, disabled } = useVaultWrite({
    address: vaultAddress, abi: vaultAbi, functionName: "deposit",
    args: [assets, address ?? "0x0000000000000000000000000000000000000000"],
    query: { enabled: Boolean(address) && assets > 0n },
  });

  return (
    <Dialog>
      <DialogTrigger asChild><Button size="sm">Deposit</Button></DialogTrigger>
      <DialogContent>
        <DialogTitle className="text-lg font-semibold">Deposit settlement</DialogTitle>
        <input className="mt-4 w-full rounded-md border border-zinc-300 px-3 py-2" inputMode="decimal" placeholder="0.0" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Button className="mt-4 w-full" disabled={disabled} onClick={submit}>{label || "Deposit"}</Button>
        {errorText && <p className="mt-2 text-sm text-red-600">{errorText}</p>}
      </DialogContent>
    </Dialog>
  );
}
