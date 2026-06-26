import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { Container } from "@vault/di";

export interface ApiContext { container: Container; address: `0x${string}` | null; secret: string; setSession: (token: string) => void; }

const t = initTRPC.context<ApiContext>().create({ transformer: superjson });

export const router = t.router;
export const publicProcedure = t.procedure;
export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.address) throw new TRPCError({ code: "UNAUTHORIZED" });
  return next({ ctx: { ...ctx, address: ctx.address } });
});
