"use client";
import { trpc } from "../lib/trpc";
import { Card, CardTitle } from "./ui/card";
import { truncateAddress } from "@vault/shared";

export function ActivityFeed() {
  const { data } = trpc.vault.listEvents.useQuery({ limit: 25 });
  return (
    <Card>
      <CardTitle>Recent activity</CardTitle>
      <ul className="mt-3 divide-y divide-zinc-100 text-sm">
        {(data ?? []).map((e) => (
          <li key={`${e.blockNumber}-${e.logIndex}`} className="flex justify-between py-2">
            <span className="font-medium">{e.kind}</span>
            <span className="text-zinc-500">
              {e.account ? truncateAddress(e.account) : "—"} · block {e.blockNumber.toString()}
            </span>
          </li>
        ))}
        {(!data || data.length === 0) && (
          <li className="py-2 text-zinc-500">No events indexed yet.</li>
        )}
      </ul>
    </Card>
  );
}
