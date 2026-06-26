import { randomBytes } from "node:crypto";
import { protectedProcedure, publicProcedure, router } from "./trpc.js";
import { listEventsInput, verifySiweInput, addressSchema } from "@vault/shared";
import { getPosition, getVaultState, listVaultEvents, verifySiwe } from "@vault/core";
import { signSession } from "./session.js";

export const appRouter = router({
  vault: router({
    getState: publicProcedure.query(({ ctx }) =>
      getVaultState({ chainReader: ctx.container.chainReader, stateRepo: ctx.container.stateRepo }, ctx.container.vault)),
    listEvents: publicProcedure.input(listEventsInput).query(({ ctx, input }) =>
      listVaultEvents({ eventRepo: ctx.container.eventRepo }, { vault: ctx.container.vault, limit: input.limit, beforeBlock: input.beforeBlock })),
  }),
  position: router({
    getByAddress: publicProcedure.input(addressSchema).query(({ ctx, input }) =>
      getPosition({ chainReader: ctx.container.chainReader, positionRepo: ctx.container.positionRepo }, ctx.container.vault, input)),
    me: protectedProcedure.query(({ ctx }) =>
      getPosition({ chainReader: ctx.container.chainReader, positionRepo: ctx.container.positionRepo }, ctx.container.vault, ctx.address)),
  }),
  auth: router({
    nonce: publicProcedure.query(async ({ ctx }) => {
      const nonce = randomBytes(16).toString("hex");
      await ctx.container.nonceStore.issue(nonce, Date.now() + 5 * 60_000);
      return nonce;
    }),
    verify: publicProcedure.input(verifySiweInput).mutation(async ({ ctx, input }) => {
      const address = await verifySiwe({ nonceStore: ctx.container.nonceStore, siwe: ctx.container.siwe }, { message: input.message, signature: input.signature as `0x${string}` });
      ctx.setSession(await signSession(address, ctx.secret));
      return { address };
    }),
  }),
});

export type AppRouter = typeof appRouter;
