export interface WriteUiState { isPending?: boolean; isConfirming?: boolean; isSuccess?: boolean; error?: string | null; }

/** Maps a write's lifecycle to one label; error takes priority so a revert is never hidden by a stale pending/success state. */
export function writeStatusLabel(s: WriteUiState): string {
  if (s.error) return s.error;
  if (s.isPending) return "Confirm in wallet…";
  if (s.isConfirming) return "Mining…";
  if (s.isSuccess) return "Done";
  return "";
}
