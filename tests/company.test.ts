import { describe, expect, it } from 'vitest';
import { companyFor } from '../src/shared/company';

describe('companyFor', () => {
  it('prefers the setting', () => expect(companyFor(' Acme Notes ', 'Other Co is SOC 2 certified.')).toBe('Acme Notes'));
  it('takes the capitalised name before "is" in the sentence', () => {
    expect(companyFor('', 'Acme Notes is SOC 2 certified.')).toBe('Acme Notes');
    expect(companyFor('', 'Initech has SOC 2.')).toBe('Initech');
  });
  it('falls back when the sentence does not start with a name', () => {
    expect(companyFor('', 'Trusted by 500+ teams, it is SOC 2 certified.')).toBe('Our company');
    expect(companyFor('', 'We passed our SOC 2 audit.')).toBe('Our company');
    expect(companyFor('', '')).toBe('Our company');
  });
});
