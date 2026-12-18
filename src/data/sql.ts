import { sql } from '@forge/sql';
import { assertParameterised } from './guard';

// The only place that calls sql.prepare. Every data module goes through query() or exec().

/** Params are SQL primitives; `any` is the SDK's own parameter type. */
type Param = string | number | boolean | null;

export async function query<T>(statement: string, params: Param[] = []): Promise<T[]> {
  assertParameterised(statement, params);
  const res = await sql.prepare(statement).bindParams(...params).execute();
  return res.rows as T[];
}

/** Runs INSERT / UPDATE / DELETE and returns the affected row count. */
export async function exec(statement: string, params: Param[] = []): Promise<number> {
  assertParameterised(statement, params);
  const res = await sql.prepare(statement).bindParams(...params).execute();
  return (res.rows as unknown as { affectedRows?: number }).affectedRows ?? 0;
}
