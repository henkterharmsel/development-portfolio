import { createPublicClient, http, defineChain } from "viem";
import type { ChainConfig } from "./config.js";

export function publicClientFor(config: ChainConfig) {
  const chain = defineChain({
    id: config.chainId,
    name: `chain-${config.chainId}`,
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [config.rpcUrl] } },
  });
  return createPublicClient({ chain, transport: http(config.rpcUrl) });
}
