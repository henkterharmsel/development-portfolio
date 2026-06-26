import { describe, it, expect } from "vitest";
import { eventToRow, rowToEvent } from "./serde.js";
import type { VaultEvent } from "@vault/core";

const e: VaultEvent = {
  vault: "0x52908400098527886E0F7030069857D2E4169EE7", kind: "deposit", blockNumber: 11n, logIndex: 2,
  txHash: "0xabc", account: "0x52908400098527886E0F7030069857D2E4169EE7",
  assets: 123456789012345678901234567890n, shares: 95n, pricePerShare: 1_050_000n,
};

describe("serde", () => {
  it("round-trips without precision loss", () => {
    expect(rowToEvent(eventToRow(e))).toEqual(e);
  });
});
