import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { defineChain } from "viem";
import type { Address } from "viem";
import type { Config } from "wagmi";
import { loadChainConfig } from "@vault/contracts";

function readConfig() {
  // Falls back to a placeholder so `next build` (which evaluates this module
  // with no env) never throws; a real VAULT_ADDRESS is supplied at runtime.
  try {
    return loadChainConfig(process.env);
  } catch {
    return {
      chainId: Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 31337),
      rpcUrl: process.env.NEXT_PUBLIC_RPC_URL ?? "http://127.0.0.1:8545",
      vault: "0x0000000000000000000000000000000000000000" as Address,
    };
  }
}

const cfg = readConfig();
const chain = defineChain({
  id: cfg.chainId,
  name: `chain-${cfg.chainId}`,
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [cfg.rpcUrl] } },
});

export const vaultAddress = cfg.vault;
export const wagmiConfig: Config = getDefaultConfig({
  appName: "Vault Dashboard",
  projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "00000000000000000000000000000000",
  chains: [chain],
  ssr: true,
}) as Config;
