import type { Address } from "viem";
import type {
  EventRepository, NonceStore, Position, PositionRepository,
  VaultEvent, VaultState, VaultStateRepository,
} from "@vault/core";

export class InMemoryEventRepository implements EventRepository {
  private rows: VaultEvent[] = [];
  async append(events: VaultEvent[]): Promise<void> { this.rows.push(...events); }
  async list(args: { vault: Address; limit: number; beforeBlock?: bigint }): Promise<VaultEvent[]> {
    return this.rows
      .filter((e) => e.vault === args.vault && (args.beforeBlock === undefined || e.blockNumber < args.beforeBlock))
      .sort((a, b) =>
        a.blockNumber === b.blockNumber
          ? b.logIndex - a.logIndex
          : a.blockNumber < b.blockNumber ? 1 : -1
      )
      .slice(0, args.limit);
  }
  async lastIndexedBlock(vault: Address): Promise<bigint | null> {
    const blocks = this.rows.filter((e) => e.vault === vault).map((e) => e.blockNumber);
    return blocks.length ? blocks.reduce((m, x) => (x > m ? x : m)) : null;
  }
}

export class InMemoryStateRepository implements VaultStateRepository {
  private map = new Map<string, VaultState>();
  async get(vault: Address) { return this.map.get(vault) ?? null; }
  async save(state: VaultState) { this.map.set(state.vault, state); }
}

export class InMemoryPositionRepository implements PositionRepository {
  private map = new Map<string, Position>();
  async get(vault: Address, account: Address) { return this.map.get(`${vault}:${account}`) ?? null; }
  async save(p: Position) { this.map.set(`${p.vault}:${p.account}`, p); }
}

export class InMemoryNonceStore implements NonceStore {
  private map = new Map<string, number>();
  async issue(nonce: string, expiresAtMs: number) { this.map.set(nonce, expiresAtMs); }
  async consume(nonce: string) {
    const exp = this.map.get(nonce);
    this.map.delete(nonce);
    return exp !== undefined && exp > Date.now();
  }
}
