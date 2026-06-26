import type { Address } from "viem";
import { getAddress } from "viem";

export interface ChainConfig { chainId: number; rpcUrl: string; vault: Address; }

type EnvLike = Record<string, string | undefined>;

/** Reads chain config from env. Accepts plain or NEXT_PUBLIC_ prefixed keys. */
export function loadChainConfig(env: EnvLike): ChainConfig {
  const chainId = Number(env.CHAIN_ID ?? env.NEXT_PUBLIC_CHAIN_ID ?? "31337");
  const rpcUrl = env.RPC_URL ?? env.NEXT_PUBLIC_RPC_URL ?? "http://127.0.0.1:8545";
  const raw = env.VAULT_ADDRESS ?? env.NEXT_PUBLIC_VAULT_ADDRESS;
  if (!raw) throw new Error("VAULT_ADDRESS is not set");
  return { chainId, rpcUrl, vault: getAddress(raw) };
}
