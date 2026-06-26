import type { Address } from "viem";
import type {
  ChainReader, EventRepository, LogSource, NonceStore, PositionRepository, SiweVerifier, VaultStateRepository,
} from "@vault/core";
import {
  InMemoryEventRepository, InMemoryNonceStore, InMemoryPositionRepository, InMemoryStateRepository,
  PrismaEventRepository, PrismaNonceStore, PrismaPositionRepository, PrismaStateRepository,
  ViemChainReader, ViemSiweVerifier,
} from "@vault/infrastructure";
import { loadChainConfig, publicClientFor } from "@vault/contracts";
import { prisma } from "@vault/db";

export interface Container {
  vault: Address;
  chainReader: ChainReader;
  logSource: LogSource;
  stateRepo: VaultStateRepository;
  positionRepo: PositionRepository;
  eventRepo: EventRepository;
  nonceStore: NonceStore;
  siwe: SiweVerifier;
}

/** Production wiring: viem reader + Prisma repos, from environment. */
export function createContainer(env: Record<string, string | undefined> = process.env): Container {
  const config = loadChainConfig(env);
  const client = publicClientFor(config);
  const reader = new ViemChainReader({ client, vault: config.vault, chainId: config.chainId });
  return {
    vault: config.vault,
    chainReader: reader,
    logSource: reader,
    stateRepo: new PrismaStateRepository(prisma),
    positionRepo: new PrismaPositionRepository(prisma),
    eventRepo: new PrismaEventRepository(prisma),
    nonceStore: new PrismaNonceStore(prisma),
    siwe: new ViemSiweVerifier(),
  };
}

/** Test wiring: all in-memory, with selective overrides. */
export function createInMemoryContainer(overrides: Partial<Container> = {}): Container {
  const vault = overrides.vault ?? ("0x52908400098527886E0F7030069857D2E4169EE7" as Address);
  const base: Container = {
    vault,
    chainReader: { readState: async () => { throw new Error("no chainReader override"); }, readPosition: async () => { throw new Error("no chainReader override"); } },
    logSource: { headBlock: async () => 0n, getLogs: async () => [] },
    stateRepo: new InMemoryStateRepository(),
    positionRepo: new InMemoryPositionRepository(),
    eventRepo: new InMemoryEventRepository(),
    nonceStore: new InMemoryNonceStore(),
    siwe: new ViemSiweVerifier(),
  };
  return { ...base, ...overrides };
}
