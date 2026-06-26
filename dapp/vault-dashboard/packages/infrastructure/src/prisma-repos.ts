import type { Address } from "viem";
import type { PrismaClient } from "@vault/db";
import type {
  EventRepository, NonceStore, Position, PositionRepository,
  VaultEvent, VaultState, VaultStateRepository,
} from "@vault/core";
import { eventToRow, rowToEvent } from "./serde.js";

export class PrismaEventRepository implements EventRepository {
  constructor(private readonly db: PrismaClient) {}
  async append(events: VaultEvent[]): Promise<void> {
    if (events.length === 0) return;
    await this.db.vaultEventRow.createMany({ data: events.map(eventToRow), skipDuplicates: true });
  }
  async list(args: { vault: Address; limit: number; beforeBlock?: bigint }): Promise<VaultEvent[]> {
    const rows = await this.db.vaultEventRow.findMany({
      where: { vault: args.vault, ...(args.beforeBlock ? { blockNumber: { lt: args.beforeBlock } } : {}) },
      orderBy: [{ blockNumber: "desc" }, { logIndex: "desc" }], take: args.limit,
    });
    return rows.map((r) => rowToEvent(r));
  }
  async lastIndexedBlock(vault: Address): Promise<bigint | null> {
    const row = await this.db.vaultEventRow.findFirst({ where: { vault }, orderBy: { blockNumber: "desc" } });
    return row?.blockNumber ?? null;
  }
}

export class PrismaStateRepository implements VaultStateRepository {
  constructor(private readonly db: PrismaClient) {}
  async get(vault: Address): Promise<VaultState | null> {
    const r = await this.db.vaultStateRow.findUnique({ where: { vault } });
    if (!r) return null;
    return {
      chainId: r.chainId, vault: r.vault as Address, settlement: r.settlement as Address,
      settlementSymbol: r.settlementSymbol, settlementDecimals: r.settlementDecimals,
      shareSymbol: r.shareSymbol, shareDecimals: r.shareDecimals, pricePerShare: BigInt(r.pricePerShare),
      totalShares: BigInt(r.totalShares), totalManagedValue: BigInt(r.totalManagedValue),
      liquidity: BigInt(r.liquidity), paused: r.paused, blockNumber: r.blockNumber,
    };
  }
  async save(s: VaultState): Promise<void> {
    const data = {
      chainId: s.chainId, settlement: s.settlement, settlementSymbol: s.settlementSymbol,
      settlementDecimals: s.settlementDecimals, shareSymbol: s.shareSymbol, shareDecimals: s.shareDecimals,
      pricePerShare: s.pricePerShare.toString(), totalShares: s.totalShares.toString(),
      totalManagedValue: s.totalManagedValue.toString(), liquidity: s.liquidity.toString(),
      paused: s.paused, blockNumber: s.blockNumber,
    };
    await this.db.vaultStateRow.upsert({ where: { vault: s.vault }, create: { vault: s.vault, ...data }, update: data });
  }
}

export class PrismaPositionRepository implements PositionRepository {
  constructor(private readonly db: PrismaClient) {}
  async get(vault: Address, account: Address): Promise<Position | null> {
    const r = await this.db.positionRow.findUnique({ where: { vault_account: { vault, account } } });
    if (!r) return null;
    return { vault: r.vault as Address, account: r.account as Address, shares: BigInt(r.shares), value: BigInt(r.value), poolShareBps: r.poolShareBps };
  }
  async save(p: Position): Promise<void> {
    const data = { shares: p.shares.toString(), value: p.value.toString(), poolShareBps: p.poolShareBps };
    await this.db.positionRow.upsert({ where: { vault_account: { vault: p.vault, account: p.account } }, create: { vault: p.vault, account: p.account, ...data }, update: data });
  }
}

export class PrismaNonceStore implements NonceStore {
  constructor(private readonly db: PrismaClient) {}
  async issue(nonce: string, expiresAtMs: number): Promise<void> {
    await this.db.siweNonce.create({ data: { nonce, expiresAt: new Date(expiresAtMs) } });
  }
  async consume(nonce: string): Promise<boolean> {
    // Atomic: the delete is the existence + expiry check, so a nonce can be
    // consumed at most once even under concurrent requests.
    const result = await this.db.siweNonce.deleteMany({ where: { nonce, expiresAt: { gt: new Date() } } });
    return result.count === 1;
  }
}
