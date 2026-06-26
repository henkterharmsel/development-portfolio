import { describe, it, expect } from "vitest";
import { computePoolShareBps, computePositionValue, ONE_SHARE } from "./math.js";

describe("domain math", () => {
  it("pool share in bps", () => {
    expect(computePoolShareBps(25n, 100n)).toBe(2500);
    expect(computePoolShareBps(5n, 0n)).toBe(0);
  });
  it("position value at price", () => {
    expect(computePositionValue(2n * ONE_SHARE, 1_050_000n)).toBe(2_100_000n);
  });
});
