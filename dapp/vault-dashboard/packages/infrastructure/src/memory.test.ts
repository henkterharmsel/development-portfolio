import { describe, it, expect } from "vitest";
import { InMemoryEventRepository, InMemoryNonceStore } from "./memory.js";
import type { VaultEvent } from "@vault/core";

const v = "0x52908400098527886E0F7030069857D2E4169EE7" as const;
const mk = (block: bigint, logIndex: number): VaultEvent => ({
  vault: v, kind: "deposit", blockNumber: block, logIndex, txHash: "0xabc",
  account: v, assets: 1n, shares: 1n, pricePerShare: 1n,
});

describe("InMemoryEventRepository", () => {
  it("orders desc and honors limit/beforeBlock", async () => {
    const r = new InMemoryEventRepository();
    await r.append([mk(1n, 0), mk(3n, 0), mk(2n, 0)]);
    const all = await r.list({ vault: v, limit: 2 });
    expect(all.map((e) => e.blockNumber)).toEqual([3n, 2n]);
    expect(await r.lastIndexedBlock(v)).toBe(3n);
    const before = await r.list({ vault: v, limit: 10, beforeBlock: 3n });
    expect(before.map((e) => e.blockNumber)).toEqual([2n, 1n]);
  });
});

describe("InMemoryNonceStore", () => {
  it("consumes once", async () => {
    const n = new InMemoryNonceStore();
    await n.issue("abc", Date.now() + 10_000);
    expect(await n.consume("abc")).toBe(true);
    expect(await n.consume("abc")).toBe(false);
  });
});
