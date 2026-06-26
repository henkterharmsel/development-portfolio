import { decodeErrorResult, type Hex } from "viem";
import { vaultAbi } from "./abi.js";

/** Maps a revert data blob to a human message using the vault's custom errors. */
export function decodeVaultError(data: Hex | string): string {
  try {
    const decoded = decodeErrorResult({ abi: vaultAbi, data: data as Hex });
    switch (decoded.errorName) {
      case "InsufficientLiquidity": {
        const [requested, available] = decoded.args as readonly [bigint, bigint];
        return `Not enough on-chain liquidity (requested ${requested}, available ${available})`;
      }
      case "StalePrice": return "Oracle price is stale; redemption is paused until it refreshes";
      case "ZeroPrice": return "Oracle price is zero";
      case "NotIssuable": return "Issuance is currently disabled for this asset";
      case "NotRedeemable": return "Redemption is currently disabled for this asset";
      case "ZeroAmount": case "ZeroShares": return "Amount must be greater than zero";
      default: return decoded.errorName ?? "Transaction reverted";
    }
  } catch {
    return "Transaction reverted";
  }
}
