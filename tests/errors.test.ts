import { describe, expect, it } from 'vitest';
import { describeError } from '../src/shared/errors';

describe('describeError', () => {
  it('gives the name and codes of a Forge SQL error, never its message', () => {
    const e = Object.assign(new Error("Duplicate entry 'Smart Export is available now' for key"), {
      name: 'ForgeSQLError', code: 'SQL_EXECUTION_ERROR', debug: { code: 'ER_WRONG_ARGUMENTS', errno: 1210, sqlMessage: 'secret page text' },
    });
    expect(describeError(e)).toBe('ForgeSQLError SQL_EXECUTION_ERROR ER_WRONG_ARGUMENTS 1210');
  });
  it('reads debug from context, and an HTTP status', () => {
    expect(describeError(Object.assign(new Error('x'), { context: { debug: { errno: 1064 } } }))).toBe('Error 1064');
    expect(describeError(Object.assign(new Error('x'), { status: 403 }))).toBe('Error 403');
  });
  it('drops a code that is not a plain code, and handles non-errors', () => {
    expect(describeError(Object.assign(new Error('x'), { code: 'Trusted by 500+ teams' }))).toBe('Error');
    expect(describeError('boom')).toBe('error');
  });
});
