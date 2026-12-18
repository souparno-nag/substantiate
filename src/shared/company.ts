import { companyCopy } from '../copy/strings';

/**
 * The company name for wording like "{company} has a SOC 2 Type II report": the setting if present, else the
 * capitalised name that starts the claim's sentence ("Acme Notes is SOC 2 certified." → "Acme Notes"), else a plain fallback.
 */
export function companyFor(setting: string, sentence: string): string {
  if (setting.trim()) return setting.trim();
  const m = /^\s*((?:[A-Z][\w&.'-]*)(?:\s+[A-Z][\w&.'-]*){0,3})\s+(?:is|are|has|have|was)\b/.exec(sentence);
  return m ? m[1] : companyCopy.fallback;
}
