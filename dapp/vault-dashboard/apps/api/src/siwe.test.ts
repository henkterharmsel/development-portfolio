import { describe, it, expect } from "vitest";
import { privateKeyToAccount } from "viem/accounts";
import { createSiweMessage } from "viem/siwe";
import { verifySiwe } from "@vault/core";
import { InMemoryNonceStore, ViemSiweVerifier } from "@vault/infrastructure";

describe("verifySiwe", () => {
  it("recovers the signer and rejects replay", async () => {
    const account = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
    const store = new InMemoryNonceStore();
    const nonce = "0123456789abcdef";
    await store.issue(nonce, Date.now() + 60_000);
    const message = createSiweMessage({
      address: account.address, chainId: 31337, domain: "localhost", nonce,
      uri: "http://localhost:3000", version: "1", statement: "Sign in",
    });
    const signature = await account.signMessage({ message });
    const recovered = await verifySiwe({ nonceStore: store, siwe: new ViemSiweVerifier() }, { message, signature });
    expect(recovered).toBe(account.address);
    await expect(verifySiwe({ nonceStore: store, siwe: new ViemSiweVerifier() }, { message, signature })).rejects.toThrow();
  });

  it("rejects a message past its expirationTime", async () => {
    const account = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
    const store = new InMemoryNonceStore();
    const nonce = "fedcba9876543210";
    await store.issue(nonce, Date.now() + 60_000);
    const message = createSiweMessage({
      address: account.address, chainId: 31337, domain: "localhost", nonce,
      uri: "http://localhost:3000", version: "1", statement: "Sign in",
      expirationTime: new Date(Date.now() - 1_000),
    });
    const signature = await account.signMessage({ message });
    await expect(
      verifySiwe({ nonceStore: store, siwe: new ViemSiweVerifier() }, { message, signature }),
    ).rejects.toThrow(/expired/);
  });
});
