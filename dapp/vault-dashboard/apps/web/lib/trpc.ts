import { createTRPCReact, httpBatchLink, type CreateTRPCReact } from "@trpc/react-query";
import type { TRPCClient } from "@trpc/client";
import superjson from "superjson";
import type { AppRouter } from "@vault/api/router";

export const trpc: CreateTRPCReact<AppRouter, unknown> = createTRPCReact<AppRouter>();

export function makeTrpcClient(): TRPCClient<AppRouter> {
  return trpc.createClient({
    links: [
      httpBatchLink({
        url: `${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3003"}/trpc`,
        transformer: superjson,
        fetch: (input, init) => fetch(input, { ...init, credentials: "include" }),
      }),
    ],
  });
}
