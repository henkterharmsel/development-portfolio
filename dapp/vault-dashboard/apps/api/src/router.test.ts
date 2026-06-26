import { describe, it, expect } from "vitest";
import { createInMemoryContainer } from "@vault/di";
import { appRouter } from "./router.js";
import type { VaultState } from "@vault/core";

const vault = "0x52908400098527886E0F7030069857D2E4169EE7" as const;
const state: VaultState = {
  chainId: 31337, vault, settlement: vault, settlementSymbol: "USDC", settlementDecimals: 6,
  shareSymbol: "vASSET", shareDecimals: 18, pricePerShare: 1_050_000n, totalShares: 0n,
  totalManagedValue: 0n, liquidity: 0n, paused: false, blockNumber: 5n,
};

function caller(address: `0x${string}` | null = null) {
  const container = createInMemoryContainer({
    vault,
    chainReader: { readState: async () => state, readPosition: async () => ({ vault, account: address ?? vault, shares: 0n, value: 0n, poolShareBps: 0 }) },
  });
  return appRouter.createCaller({ container, address, secret: "test-secret", setSession: () => {} });
}

describe("vault.getState", () => {
  it("returns state with bigint intact", async () => {
    const s = await caller().vault.getState();
    expect(s.pricePerShare).toBe(1_050_000n);
  });
});

describe("position.me", () => {
  it("requires auth", async () => {
    await expect(caller(null).position.me()).rejects.toThrow();
  });
  it("returns the caller's position when authed", async () => {
    const p = await caller("0x52908400098527886E0F7030069857D2E4169EE7").position.me();
    expect(p.account).toBe("0x52908400098527886E0F7030069857D2E4169EE7");
  });
});
