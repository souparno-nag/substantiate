// Pure checks for the SQL helper (brief 8, 15): parameterised, one statement per call.

/**
 * Throws unless the statement is a single statement whose `?` placeholders match the parameters.
 * Forge SQL also refuses a bound LIMIT or OFFSET (it failed on the site with ForgeSQLError), so those are refused here.
 */
export function assertParameterised(statement: string, params: readonly unknown[]): void {
  const body = statement.trim().replace(/;\s*$/, '');
  if (body.includes(';')) throw new Error('One statement per call');
  if (/\b(LIMIT|OFFSET)\s+\?|\bLIMIT\s+\d+\s*,\s*\?/i.test(body)) throw new Error('Forge SQL does not accept a bound LIMIT or OFFSET: use limitTo()');
  const placeholders = (body.match(/\?/g) ?? []).length;
  if (placeholders !== params.length) throw new Error(`Expected ${placeholders} parameters, got ${params.length}`);
}

/**
 * "LIMIT n" written into the statement, because Forge SQL refuses it as a parameter. Only a whole number in
 * range gets through, so nothing from a caller can reach the SQL text.
 */
export function limitTo(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 5000) throw new Error('LIMIT must be a whole number from 1 to 5000');
  return `LIMIT ${n}`;
}

/** "?, ?, ?" for an IN clause. At least one placeholder, so callers must handle an empty list first. */
export const placeholders = (n: number): string => Array.from({ length: n }, () => '?').join(', ');
