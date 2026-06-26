import { describe, it, expect } from "vitest";
import { createInMemoryContainer } from "./container.js";

describe("createInMemoryContainer", () => {
  it("applies overrides and defaults the rest", async () => {
    const c = createInMemoryContainer({
      chainReader: { readState: async () => ({ pricePerShare: 7n } as never), readPosition: async () => ({} as never) },
    });
    const s = await c.chainReader.readState();
    expect((s as { pricePerShare: bigint }).pricePerShare).toBe(7n);
    expect(await c.eventRepo.lastIndexedBlock(c.vault)).toBeNull();
  });
});
