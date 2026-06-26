import { z } from "zod";
import { getAddress, isAddress } from "viem";

/** Validates and checksums an EVM address into a 0x-string. */
export const addressSchema = z
  .string()
  .refine((v) => isAddress(v), { message: "invalid address" })
  .transform((v) => getAddress(v));

export const listEventsInput = z.object({
  limit: z.number().int().min(1).max(100).default(25),
  beforeBlock: z.bigint().optional(),
});

export const verifySiweInput = z.object({
  message: z.string().min(1),
  signature: z.string().regex(/^0x[0-9a-fA-F]+$/),
});
