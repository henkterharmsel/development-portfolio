import type { Address } from "viem";
import type { DecodedVaultLog } from "./ports.js";
import type { VaultEvent, VaultEventKind } from "./entities.js";

function asAddr(v: unknown): Address | null { return typeof v === "string" ? (v as Address) : null; }
function asBig(v: unknown): bigint | null { return typeof v === "bigint" ? v : null; }

const EMPTY = { account: null, assets: null, shares: null, pricePerShare: null } as const;

export function normalizeVaultLog(vault: Address, log: DecodedVaultLog): VaultEvent | null {
  const head = {
    vault, blockNumber: log.blockNumber, logIndex: log.logIndex, txHash: log.transactionHash,
  };
  const a = log.args;
  let body: Pick<VaultEvent, "kind" | "account" | "assets" | "shares" | "pricePerShare">;
  switch (log.eventName as VaultEventKind | string) {
    case "Deposit":
      body = { ...EMPTY, kind: "deposit", account: asAddr(a.receiver), assets: asBig(a.assets), shares: asBig(a.shares), pricePerShare: asBig(a.pricePerShare) };
      break;
    case "Redeem":
      body = { ...EMPTY, kind: "redeem", account: asAddr(a.owner), assets: asBig(a.assets), shares: asBig(a.shares), pricePerShare: asBig(a.pricePerShare) };
      break;
    case "LiquidityProvisioned":
      body = { ...EMPTY, kind: "liquidityProvisioned", account: asAddr(a.from), assets: asBig(a.assets) };
      break;
    case "LiquidityWithdrawn":
      body = { ...EMPTY, kind: "liquidityWithdrawn", account: asAddr(a.to), assets: asBig(a.assets) };
      break;
    case "OracleUpdated":
      body = { ...EMPTY, kind: "oracleUpdated", account: asAddr(a.current) };
      break;
    case "MaxStalenessUpdated":
      body = { ...EMPTY, kind: "maxStalenessUpdated" };
      break;
    default:
      return null;
  }
  return { ...head, ...body };
}
