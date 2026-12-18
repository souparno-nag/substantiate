import { parseSettings, SETTING_DEFAULTS } from '../shared/settings';
import type { Settings } from '../shared/settings';
import { upsertSetting } from './db';
import { query } from './sql';

/** Settings with defaults for anything not stored. A missing table (before migrations) gives the defaults. */
export async function loadSettings(): Promise<Settings> {
  let rows: Array<{ k: string; v: string }> = [];
  try {
    rows = await query<{ k: string; v: string }>('SELECT k, v FROM settings', []);
  } catch {
    rows = [];
  }
  const map: Record<string, string> = {};
  for (const r of rows) map[r.k] = r.v;
  return parseSettings(map);
}

export async function saveSettings(rows: Record<string, string>): Promise<void> {
  for (const [k, v] of Object.entries(rows)) if (k in SETTING_DEFAULTS) await upsertSetting(k, v);
}
