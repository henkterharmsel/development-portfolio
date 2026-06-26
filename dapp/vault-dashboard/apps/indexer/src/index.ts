import { indexOnce } from "@vault/core";
import { createContainer, type Container } from "@vault/di";

/** One indexing pass. Exported for tests. */
export async function runPass(container: Container): Promise<bigint> {
  return indexOnce(container, container.vault);
}

async function main(): Promise<void> {
  const container = createContainer();
  const intervalMs = Number(process.env.INDEXER_POLL_MS ?? 4000);
  console.log(`indexer polling vault ${container.vault} every ${intervalMs}ms`);
  for (;;) {
    try {
      const head = await runPass(container);
      console.log(`indexed to block ${head}`);
    } catch (err) {
      console.error("index pass failed, retrying next tick:", err);
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

// Don't auto-start the poll loop when a test imports this module.
if (!process.env.VITEST && process.argv[1]?.endsWith("index.ts")) {
  void main();
}
