import { useEffect, useState } from 'preact/hooks';
import type { Snapshot, UiCommand, UiResponse } from '../core/messages';

/** Everything the window shows comes from the app's main process; this keeps it current. */
export function useRelayState(convId: string | undefined): Snapshot | undefined {
  const [s, set] = useState<Snapshot>();
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const snap = await window.relay.snapshot(convId);
      if (alive && snap) set(snap);
    };
    void load();
    const off = window.relay.onChange(() => void load());
    return () => {
      alive = false;
      off();
    };
  }, [convId]);
  return s;
}

export async function command(cmd: UiCommand): Promise<UiResponse> {
  try {
    return await window.relay.command(cmd);
  } catch (e) {
    return { ok: false, error: String((e as Error).message ?? e) };
  }
}
