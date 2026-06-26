import { sign, verify } from "hono/jwt";

export async function signSession(address: string, secret: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24; // 24h
  return sign({ sub: address, exp }, secret);
}

export async function readSession(token: string | undefined, secret: string): Promise<`0x${string}` | null> {
  if (!token) return null;
  try {
    const payload = await verify(token, secret, "HS256");
    return (payload.sub as `0x${string}`) ?? null;
  } catch {
    return null;
  }
}
