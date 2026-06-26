import type { Address } from "viem";
import type {
  ChainReader, EventRepository, LogSource, NonceStore,
  PositionRepository, SiweVerifier, VaultStateRepository,
} from "./ports.js";
import type { Position, VaultEvent, VaultState } from "./entities.js";
import { normalizeVaultLog } from "./normalize.js";

export async function getVaultState(
  deps: { chainReader: ChainReader; stateRepo: VaultStateRepository },
  vault: Address,
): Promise<VaultState> {
  const cached = await deps.stateRepo.get(vault);
  if (cached) return cached;
  const fresh = await deps.chainReader.readState();
  await deps.stateRepo.save(fresh);
  return fresh;
}

export async function getPosition(
  deps: { chainReader: ChainReader; positionRepo: PositionRepository },
  vault: Address,
  account: Address,
): Promise<Position> {
  const cached = await deps.positionRepo.get(vault, account);
  if (cached) return cached;
  const fresh = await deps.chainReader.readPosition(account);
  await deps.positionRepo.save(fresh);
  return fresh;
}

export function listVaultEvents(
  deps: { eventRepo: EventRepository },
  args: { vault: Address; limit: number; beforeBlock?: bigint },
): Promise<VaultEvent[]> {
  return deps.eventRepo.list(args);
}

/** Pull new logs to chain head, persist events, refresh the state snapshot. Returns new head. */
export async function indexOnce(
  deps: {
    chainReader: ChainReader; logSource: LogSource; eventRepo: EventRepository;
    stateRepo: VaultStateRepository; positionRepo: PositionRepository;
  },
  vault: Address,
): Promise<bigint> {
  const head = await deps.logSource.headBlock();
  const last = (await deps.eventRepo.lastIndexedBlock(vault)) ?? 0n;
  if (head <= last) return head;
  const raw = await deps.logSource.getLogs({ fromBlock: last + 1n, toBlock: head });
  const events = raw
    .map((l) => normalizeVaultLog(vault, l))
    .filter((e): e is VaultEvent => e !== null);
  if (events.length > 0) await deps.eventRepo.append(events);
  // Chain is authoritative for the snapshot; refresh after applying history.
  const state = await deps.chainReader.readState();
  await deps.stateRepo.save(state);
  for (const acct of new Set(events.map((e) => e.account).filter((a): a is Address => a !== null))) {
    await deps.positionRepo.save(await deps.chainReader.readPosition(acct));
  }
  return head;
}

/** Verifies a SIWE message + signature against a single-use nonce. Returns the signer. */
export async function verifySiwe(
  deps: { nonceStore: NonceStore; siwe: SiweVerifier },
  input: { message: string; signature: `0x${string}` },
): Promise<Address> {
  // EIP-4361 domain/uri binding is intentionally not enforced here: this example
  // targets a single local origin. A multi-origin deployment must bind both.
  const fields = deps.siwe.parse(input.message);
  if (!fields.address || !fields.nonce) throw new Error("malformed SIWE message");
  // Honour the message's own validity window before spending the nonce, so an
  // expired or not-yet-valid message cannot burn a nonce the signer still needs.
  const now = Date.now();
  if (fields.expirationTime && fields.expirationTime.getTime() <= now) throw new Error("expired SIWE message");
  if (fields.notBefore && fields.notBefore.getTime() > now) throw new Error("SIWE message not yet valid");
  const ok = await deps.nonceStore.consume(fields.nonce);
  if (!ok) throw new Error("unknown or replayed nonce");
  const valid = await deps.siwe.verify({ address: fields.address, message: input.message, signature: input.signature });
  if (!valid) throw new Error("bad signature");
  return fields.address;
}
