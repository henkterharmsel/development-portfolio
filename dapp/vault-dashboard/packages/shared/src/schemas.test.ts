import { describe, it, expect } from "vitest";
import { addressSchema } from "./schemas.js";

describe("addressSchema", () => {
  it("checksums valid input", () => {
    const out = addressSchema.parse("0x52908400098527886e0f7030069857d2e4169ee7");
    expect(out).toBe("0x52908400098527886E0F7030069857D2E4169EE7");
  });
  it("rejects junk", () => {
    expect(() => addressSchema.parse("0x123")).toThrow();
  });
});
