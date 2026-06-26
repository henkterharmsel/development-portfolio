"use client";
import { useState } from "react";
import { useAccount } from "wagmi";
import { parseUnits } from "viem";
import { vaultAbi } from "@vault/contracts";
import { vaultAddress } from "../lib/wagmi";
import { useVaultWrite } from "../lib/useVaultWrite";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";

export function RedeemDialog() {
  const { address } = useAccount();
  const [amount, setAmount] = useState("");
  const zero = "0x0000000000000000000000000000000000000000" as const;
  const shares = amount ? parseUnits(amount, 18) : 0n;
  const { errorText, label, submit, disabled } = useVaultWrite({
    address: vaultAddress, abi: vaultAbi, functionName: "redeem",
    args: [shares, address ?? zero, address ?? zero],
    query: { enabled: Boolean(address) && shares > 0n },
  });

  return (
    <Dialog>
      <DialogTrigger asChild><Button size="sm" variant="outline">Redeem</Button></DialogTrigger>
      <DialogContent>
        <DialogTitle className="text-lg font-semibold">Redeem shares</DialogTitle>
        <input className="mt-4 w-full rounded-md border border-zinc-300 px-3 py-2" inputMode="decimal" placeholder="0.0" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Button className="mt-4 w-full" disabled={disabled} onClick={submit}>{label || "Redeem"}</Button>
        {errorText && <p className="mt-2 text-sm text-red-600">{errorText}</p>}
      </DialogContent>
    </Dialog>
  );
}
