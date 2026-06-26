"use client";
import { useAccount, useSignMessage } from "wagmi";
import { createSiweMessage } from "viem/siwe";
import { trpc } from "../lib/trpc";
import { Button } from "./ui/button";

export function SignInButton() {
  const { address, chainId } = useAccount();
  const { signMessageAsync, isPending: isSigning } = useSignMessage();
  const utils = trpc.useUtils();
  const verify = trpc.auth.verify.useMutation();
  const me = trpc.position.me.useQuery(undefined, { retry: false });

  async function signIn() {
    if (!address || !chainId) return;
    try {
      const nonce = await utils.auth.nonce.fetch();
      const message = createSiweMessage({
        address, chainId, nonce, domain: window.location.host, uri: window.location.origin,
        version: "1", statement: "Sign in to the vault dashboard",
      });
      const signature = await signMessageAsync({ message });
      await verify.mutateAsync({ message, signature });
      await me.refetch();
    } catch (err) {
      // 4001 is the user rejecting the signature in their wallet; ignore it.
      if ((err as { code?: number }).code !== 4001) console.error(err);
    }
  }

  if (me.data) return <span className="text-sm text-green-700">Signed in</span>;
  const busy = isSigning || verify.isPending;
  return <Button size="sm" variant="outline" onClick={signIn} disabled={!address || busy}>{busy ? "Signing…" : "Sign in (SIWE)"}</Button>;
}
