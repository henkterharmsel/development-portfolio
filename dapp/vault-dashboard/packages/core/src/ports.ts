import type { Address } from "viem";
import type { Position, VaultEvent, VaultState } from "./entities.js";

/** A single decoded vault log, the shape the infrastructure log source yields. */
export interface DecodedVaultLog {
  eventName: string;
  args: Record<string, unknown>;
  blockNumber: bigint;
  logIndex: number;
  transactionHash: `0x${string}`;
}

export interface ChainReader {
  readState(): Promise<VaultState>;
  readPosition(account: Address): Promise<Position>;
}

export interface LogSource {
  /** Decoded vault logs in [fromBlock, toBlock]; latest chain head via headBlock(). */
  getLogs(range: { fromBlock: bigint; toBlock: bigint }): Promise<DecodedVaultLog[]>;
  headBlock(): Promise<bigint>;
}

export interface VaultStateRepository {
  get(vault: Address): Promise<VaultState | null>;
  save(state: VaultState): Promise<void>;
}

export interface PositionRepository {
  get(vault: Address, account: Address): Promise<Position | null>;
  save(position: Position): Promise<void>;
}

export interface EventRepository {
  append(events: VaultEvent[]): Promise<void>;
  list(args: { vault: Address; limit: number; beforeBlock?: bigint }): Promise<VaultEvent[]>;
  lastIndexedBlock(vault: Address): Promise<bigint | null>;
}

export interface NonceStore {
  issue(nonce: string, expiresAtMs: number): Promise<void>;
  /** Returns true exactly once per nonce, then invalidates it. */
  consume(nonce: string): Promise<boolean>;
}

export interface SiweVerifier {
  /** Parse a SIWE message into the fields the use case enforces (address, nonce, validity window). */
  parse(message: string): { address?: Address; nonce?: string; expirationTime?: Date; notBefore?: Date };
  /** Recover-and-check a signature against an address (pure crypto, no chain). */
  verify(args: { address: Address; message: string; signature: `0x${string}` }): Promise<boolean>;
}
