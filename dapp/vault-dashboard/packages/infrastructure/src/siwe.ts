import { verifyMessage } from "viem";
import { parseSiweMessage } from "viem/siwe";
import type { Address } from "viem";
import type { SiweVerifier } from "@vault/core";

/** viem-backed SIWE parsing and signature recovery. Pure crypto, no chain calls. */
export class ViemSiweVerifier implements SiweVerifier {
  parse(message: string): { address?: Address; nonce?: string; expirationTime?: Date; notBefore?: Date } {
    const fields = parseSiweMessage(message);
    return {
      address: fields.address, nonce: fields.nonce,
      expirationTime: fields.expirationTime, notBefore: fields.notBefore,
    };
  }
  verify(args: { address: Address; message: string; signature: `0x${string}` }): Promise<boolean> {
    return verifyMessage({ address: args.address, message: args.message, signature: args.signature });
  }
}
