"use client";
import { useEffect } from "react";
import { useSimulateContract, useWriteContract, useWaitForTransactionReceipt, type UseSimulateContractParameters } from "wagmi";
import { BaseError, ContractFunctionRevertedError } from "viem";
import { decodeVaultError } from "@vault/contracts";
import { trpc } from "./trpc";
import { writeStatusLabel } from "./writeStatus";

/** Reads the raw revert bytes out of viem's nested error so the vault's custom
 *  errors decode to a real message instead of a generic fallback. */
function revertMessage(error: unknown): string | null {
  if (!(error instanceof BaseError)) return null;
  const reverted = error.walk((e) => e instanceof ContractFunctionRevertedError);
  if (reverted instanceof ContractFunctionRevertedError && reverted.raw) {
    return decodeVaultError(reverted.raw);
  }
  return error.shortMessage ?? error.message;
}

export function useVaultWrite(params: UseSimulateContractParameters) {
  const utils = trpc.useUtils();
  const sim = useSimulateContract(params);
  const write = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash: write.data });

  useEffect(() => {
    if (!receipt.isSuccess) return;
    // A confirmed deposit/redeem moves vault totals and the caller's position.
    void utils.vault.invalidate();
    void utils.position.invalidate();
  }, [receipt.isSuccess, utils]);

  const errorText = sim.error ? revertMessage(sim.error) : write.error ? write.error.message : null;
  const label = writeStatusLabel({ isPending: write.isPending, isConfirming: receipt.isLoading, isSuccess: receipt.isSuccess, error: errorText });
  const submit = () => { if (sim.data) write.writeContract(sim.data.request); };
  const disabled = !sim.data || write.isPending || receipt.isLoading;
  return { errorText, label, submit, disabled };
}
