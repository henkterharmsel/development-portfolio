import { serve } from "@hono/node-server";
import { createServer } from "./server.js";

const port = Number(process.env.API_PORT ?? 3003);
serve({ fetch: createServer().fetch, port });
console.log(`api listening on :${port}`);
