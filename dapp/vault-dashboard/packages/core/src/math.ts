/** One whole share in vault fixed-point (matches ONE_SHARE in the contract). */
export const ONE_SHARE = 10n ** 18n;

/** Account share of the pool in basis points (0..10000). */
export function computePoolShareBps(shares: bigint, totalShares: bigint): number {
  if (totalShares === 0n) return 0;
  return Number((shares * 10_000n) / totalShares);
}

/** Settlement value of `shares` at `pricePerShare` (price is value of ONE_SHARE). */
export function computePositionValue(shares: bigint, pricePerShare: bigint): bigint {
  return (shares * pricePerShare) / ONE_SHARE;
}
