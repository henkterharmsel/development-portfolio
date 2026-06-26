import { describe, it, expect } from "vitest";
import { normalizeVaultLog } from "./normalize.js";

const base = { blockNumber: 10n, logIndex: 0, transactionHash: "0xabc" as const };
const vault = "0x52908400098527886E0F7030069857D2E4169EE7" as const;

describe("normalizeVaultLog", () => {
  it("maps Deposit to the receiver", () => {
    const e = normalizeVaultLog(vault, {
      ...base, eventName: "Deposit",
      args: { caller: "0x1", receiver: "0x2", assets: 100n, shares: 95n, pricePerShare: 1_050_000n },
    });
    expect(e).toMatchObject({ kind: "deposit", account: "0x2", assets: 100n, shares: 95n, pricePerShare: 1_050_000n });
  });
  it("maps Redeem to the owner", () => {
    const e = normalizeVaultLog(vault, {
      ...base, eventName: "Redeem",
      args: { caller: "0x1", receiver: "0x2", owner: "0x3", assets: 100n, shares: 95n, pricePerShare: 1_050_000n },
    });
    expect(e?.account).toBe("0x3");
    expect(e?.kind).toBe("redeem");
  });
  it("ignores unknown events", () => {
    expect(normalizeVaultLog(vault, { ...base, eventName: "Transfer", args: {} })).toBeNull();
  });
});
