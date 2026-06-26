import { describe, it, expect } from "vitest";
import { createInMemoryContainer } from "@vault/di";
import { runPass } from "./index.js";

describe("runPass", () => {
  it("indexes a deposit and advances head", async () => {
    const vault = "0x52908400098527886E0F7030069857D2E4169EE7" as const;
    const container = createInMemoryContainer({
      vault,
      logSource: {
        headBlock: async () => 7n,
        getLogs: async () => [{ eventName: "Deposit", blockNumber: 6n, logIndex: 0, transactionHash: "0xabc", args: { receiver: vault, assets: 1n, shares: 1n, pricePerShare: 1n } }],
      },
      chainReader: { readState: async () => ({ chainId: 31337, vault, settlement: vault, settlementSymbol: "USDC", settlementDecimals: 6, shareSymbol: "v", shareDecimals: 18, pricePerShare: 1n, totalShares: 1n, totalManagedValue: 1n, liquidity: 1n, paused: false, blockNumber: 7n }), readPosition: async () => ({ vault, account: vault, shares: 1n, value: 1n, poolShareBps: 10000 }) },
    });
    const head = await runPass(container);
    expect(head).toBe(7n);
    expect(await container.eventRepo.lastIndexedBlock(vault)).toBe(6n);
  });
});
