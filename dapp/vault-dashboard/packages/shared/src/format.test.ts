import { describe, it, expect } from "vitest";
import { formatTokenAmount, formatBps, truncateAddress } from "./format.js";

describe("formatTokenAmount", () => {
  it("formats with decimals and trims zeros", () => {
    expect(formatTokenAmount(1_050_000n, 6)).toBe("1.05");
    expect(formatTokenAmount(1_000_000n, 6)).toBe("1");
    expect(formatTokenAmount(0n, 6)).toBe("0");
  });
  it("caps fraction digits", () => {
    expect(formatTokenAmount(1_234_567n, 6, 2)).toBe("1.23");
  });
});

describe("formatBps", () => {
  it("renders percent", () => {
    expect(formatBps(1234)).toBe("12.34%");
    expect(formatBps(0)).toBe("0%");
  });
});

describe("truncateAddress", () => {
  it("keeps head and tail", () => {
    expect(truncateAddress("0x1234567890abcdef1234567890abcdef12345678")).toBe("0x1234…5678");
  });
});
