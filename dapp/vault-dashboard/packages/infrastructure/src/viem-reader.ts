import type { Address, PublicClient } from "viem";
import { parseEventLogs } from "viem";
import { vaultAbi } from "@vault/contracts";
import {
  computePoolShareBps, computePositionValue,
  type ChainReader, type DecodedVaultLog, type LogSource, type Position, type VaultState,
} from "@vault/core";

interface ReaderDeps { client: PublicClient; vault: Address; chainId: number; settlementSymbol?: string; settlementDecimals?: number; }

export class ViemChainReader implements ChainReader, LogSource {
  constructor(private readonly deps: ReaderDeps) {}

  async readState(): Promise<VaultState> {
    const c = { address: this.deps.vault, abi: vaultAbi } as const;
    const [price, totalShares, tmv, liq, asset, shareSymbol, shareDecimals, paused, block] = await Promise.all([
      this.deps.client.readContract({ ...c, functionName: "pricePerShare" }),
      this.deps.client.readContract({ ...c, functionName: "totalSupply" }),
      this.deps.client.readContract({ ...c, functionName: "totalManagedValue" }),
      this.deps.client.readContract({ ...c, functionName: "liquidity" }),
      this.deps.client.readContract({ ...c, functionName: "asset" }),
      this.deps.client.readContract({ ...c, functionName: "symbol" }),
      this.deps.client.readContract({ ...c, functionName: "decimals" }),
      this.deps.client.readContract({ ...c, functionName: "paused" }),
      this.deps.client.getBlockNumber(),
    ]);
    return {
      chainId: this.deps.chainId, vault: this.deps.vault, settlement: asset as Address,
      settlementSymbol: this.deps.settlementSymbol ?? "USDC", settlementDecimals: this.deps.settlementDecimals ?? 6,
      shareSymbol: shareSymbol as string, shareDecimals: Number(shareDecimals),
      pricePerShare: price as bigint, totalShares: totalShares as bigint,
      totalManagedValue: tmv as bigint, liquidity: liq as bigint, paused: paused as boolean, blockNumber: block,
    };
  }

  async readPosition(account: Address): Promise<Position> {
    const c = { address: this.deps.vault, abi: vaultAbi } as const;
    const [shares, totalShares, price] = await Promise.all([
      this.deps.client.readContract({ ...c, functionName: "balanceOf", args: [account] }),
      this.deps.client.readContract({ ...c, functionName: "totalSupply" }),
      this.deps.client.readContract({ ...c, functionName: "pricePerShare" }),
    ]);
    return {
      vault: this.deps.vault, account, shares: shares as bigint,
      value: computePositionValue(shares as bigint, price as bigint),
      poolShareBps: computePoolShareBps(shares as bigint, totalShares as bigint),
    };
  }

  async headBlock(): Promise<bigint> { return this.deps.client.getBlockNumber(); }

  async getLogs(range: { fromBlock: bigint; toBlock: bigint }): Promise<DecodedVaultLog[]> {
    const logs = await this.deps.client.getLogs({ address: this.deps.vault, fromBlock: range.fromBlock, toBlock: range.toBlock });
    const parsed = parseEventLogs({ abi: vaultAbi, logs });
    return parsed.map((l) => ({
      eventName: l.eventName, args: l.args as Record<string, unknown>,
      blockNumber: l.blockNumber!, logIndex: l.logIndex!, transactionHash: l.transactionHash!,
    }));
  }
}
