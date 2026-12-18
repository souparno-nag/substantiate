// Pure checks for the SQL helper (brief 8, 15): parameterised, one statement per call.

/** Throws unless the statement is a single statement whose `?` placeholders match the parameters. */
export function assertParameterised(statement: string, params: readonly unknown[]): void {
  const body = statement.trim().replace(/;\s*$/, '');
  if (body.includes(';')) throw new Error('One statement per call');
  const placeholders = (body.match(/\?/g) ?? []).length;
  if (placeholders !== params.length) throw new Error(`Expected ${placeholders} parameters, got ${params.length}`);
}

/** "?, ?, ?" for an IN clause. At least one placeholder, so callers must handle an empty list first. */
export const placeholders = (n: number): string => Array.from({ length: n }, () => '?').join(', ');
