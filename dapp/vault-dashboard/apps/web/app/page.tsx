"use client";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { VaultOverview } from "../components/VaultOverview";
import { PositionPanel } from "../components/PositionPanel";
import { ActivityFeed } from "../components/ActivityFeed";

export default function Page() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Tokenized Asset Vault</h1>
        <ConnectButton />
      </header>
      <div className="grid gap-4">
        <VaultOverview />
        <PositionPanel />
        <ActivityFeed />
      </div>
    </main>
  );
}
