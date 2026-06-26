"use client";
import type * as React from "react";
import * as D from "@radix-ui/react-dialog";
import { cn } from "../../lib/cn";

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;

export function DialogContent({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 bg-black/40" />
      <D.Content
        className={cn(
          "fixed left-1/2 top-1/2 w-[90vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg bg-white p-6 shadow-lg",
          className
        )}
      >
        {children}
      </D.Content>
    </D.Portal>
  );
}

export const DialogTitle = D.Title;
