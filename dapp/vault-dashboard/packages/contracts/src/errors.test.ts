import { describe, it, expect } from "vitest";
import { encodeErrorResult } from "viem";
import { vaultAbi } from "./abi.js";
import { decodeVaultError } from "./errors.js";

describe("decodeVaultError", () => {
  it("decodes InsufficientLiquidity", () => {
    const data = encodeErrorResult({ abi: vaultAbi, errorName: "InsufficientLiquidity", args: [100n, 40n] });
    expect(decodeVaultError(data)).toContain("liquidity");
  });
  it("falls back on unknown data", () => {
    expect(decodeVaultError("0xdeadbeef")).toBe("Transaction reverted");
  });
});
