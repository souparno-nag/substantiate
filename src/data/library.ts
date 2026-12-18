import type { LibraryEntry } from '../engine/types';
import { libraryFromRow } from './mappers';
import { query } from './sql';

export async function listApproved(): Promise<LibraryEntry[]> {
  return (await query<Record<string, unknown>>("SELECT * FROM library WHERE status = 'approved'", [])).map(libraryFromRow);
}
export async function listLibrary(): Promise<LibraryEntry[]> {
  return (await query<Record<string, unknown>>('SELECT * FROM library ORDER BY approved_at DESC LIMIT 200', [])).map(libraryFromRow);
}
