import { Hono } from "hono";
import { cors } from "hono/cors";
import { getCookie, setCookie } from "hono/cookie";
import { trpcServer } from "@hono/trpc-server";
import { createContainer } from "@vault/di";
import { indexOnce } from "@vault/core";
import { appRouter } from "./router.js";
import { readSession } from "./session.js";

export function createServer(container = createContainer()) {
  const app = new Hono();
  const secret = process.env.SESSION_SECRET ?? "dev-only-change-me";
  app.use("*", cors({ origin: process.env.WEB_ORIGIN ?? "http://localhost:3000", credentials: true }));

  app.use("/trpc/*", trpcServer({
    router: appRouter,
    createContext: async (_opts, c) => ({
      container,
      secret,
      address: await readSession(getCookie(c, "vault_session"), secret),
      setSession: (token: string) => { setCookie(c, "vault_session", token, { httpOnly: true, sameSite: "Lax", path: "/", maxAge: 86400 }); },
    }),
  }));

  // Dev/admin catch-up: run one indexing pass on demand (same use case the worker
  // calls). Intentionally unguarded for local use; gate or authenticate for production.
  app.post("/index", async (c) => {
    const head = await indexOnce(container, container.vault);
    return c.json({ head: head.toString() });
  });

  app.get("/health", (c) => c.json({ ok: true }));
  return app;
}
