import { invoke } from '@forge/bridge';
import { panelCopy } from '../copy/strings';

/** Resolver call that never throws: a failure becomes `{ ok: false, error }` with a short message. */
export async function call<T extends object>(name: string, payload?: Record<string, unknown>): Promise<({ ok: true } & T) | { ok: false; error: string }> {
  try {
    const r = (await invoke(name, payload)) as ({ ok: true } & T) | { ok: false; error?: string } | null;
    if (r && typeof r === 'object' && 'ok' in r) return r.ok ? (r as { ok: true } & T) : { ok: false, error: r.error ?? panelCopy.actionFailed };
    return { ok: false, error: panelCopy.actionFailed };
  } catch {
    return { ok: false, error: panelCopy.actionFailed };
  }
}
