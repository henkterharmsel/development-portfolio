import { describe, it, expect } from "vitest";
import type { ChainReader, EventRepository, LogSource, PositionRepository, VaultState, VaultStateRepository } from "./index.js";
import { getVaultState, indexOnce } from "./usecases.js";

const vault = "0x52908400098527886E0F7030069857D2E4169EE7" as const;
const sampleState: VaultState = {
  chainId: 31337, vault, settlement: vault, settlementSymbol: "USDC", settlementDecimals: 6,
  shareSymbol: "vASSET", shareDecimals: 18, pricePerShare: 1_050_000n, totalShares: 0n,
  totalManagedValue: 0n, liquidity: 0n, paused: false, blockNumber: 5n,
};

function memState(): VaultStateRepository {
  let row: VaultState | null = null;
  return { get: async () => row, save: async (s) => { row = s; } };
}

describe("getVaultState", () => {
  it("reads through and caches on miss", async () => {
    const repo = memState();
    let reads = 0;
    const chain: ChainReader = { readState: async () => { reads++; return sampleState; }, readPosition: async () => { throw new Error("nope"); } };
    const first = await getVaultState({ chainReader: chain, stateRepo: repo }, vault);
    const second = await getVaultState({ chainReader: chain, stateRepo: repo }, vault);
    expect(first.pricePerShare).toBe(1_050_000n);
    expect(second).toEqual(first);
    expect(reads).toBe(1); // second hit served from repo
  });
});

describe("indexOnce", () => {
  it("appends normalized events and advances the cursor", async () => {
    const appended: unknown[] = [];
    const events: EventRepository = {
      append: async (e) => { appended.push(...e); },
      list: async () => [],
      lastIndexedBlock: async () => 0n,
    };
    const logs: LogSource = {
      headBlock: async () => 12n,
      getLogs: async () => [{
        eventName: "Deposit", blockNumber: 11n, logIndex: 0, transactionHash: "0xabc",
        args: { caller: "0x1", receiver: "0x2", assets: 100n, shares: 95n, pricePerShare: 1_050_000n },
      }],
    };
    const chain: ChainReader = { readState: async () => sampleState, readPosition: async () => ({ vault, account: "0x2", shares: 95n, value: 99n, poolShareBps: 10000 }) };
    const state = memState();
    const pos = { get: async () => null, save: async () => {} } as PositionRepository;
    const head = await indexOnce({ chainReader: chain, logSource: logs, eventRepo: events, stateRepo: state, positionRepo: pos }, vault);
    expect(appended).toHaveLength(1);
    expect(head).toBe(12n);
  });
});
