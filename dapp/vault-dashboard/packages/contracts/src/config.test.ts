import { describe, it, expect } from "vitest";
import { loadChainConfig } from "./config.js";

describe("loadChainConfig", () => {
  it("throws without a vault address", () => {
    expect(() => loadChainConfig({ CHAIN_ID: "31337" })).toThrow(/VAULT_ADDRESS/);
  });
  it("reads NEXT_PUBLIC_ fallbacks", () => {
    const c = loadChainConfig({ NEXT_PUBLIC_CHAIN_ID: "8453", NEXT_PUBLIC_VAULT_ADDRESS: "0x52908400098527886E0F7030069857D2E4169EE7" });
    expect(c.chainId).toBe(8453);
  });
});
