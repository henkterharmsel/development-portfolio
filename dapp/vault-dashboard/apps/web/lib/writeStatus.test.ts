import { describe, it, expect } from "vitest";
import { writeStatusLabel } from "./writeStatus";

describe("writeStatusLabel", () => {
  it("maps the write lifecycle", () => {
    expect(writeStatusLabel({ isPending: true })).toBe("Confirm in wallet…");
    expect(writeStatusLabel({ isConfirming: true })).toBe("Mining…");
    expect(writeStatusLabel({ isSuccess: true })).toBe("Done");
    expect(writeStatusLabel({ error: "Transaction reverted" })).toBe("Transaction reverted");
    expect(writeStatusLabel({})).toBe("");
  });
});
