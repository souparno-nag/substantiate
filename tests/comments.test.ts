import { describe, expect, it } from 'vitest';
import { escapeXml, inlineCommentStorage, inlineCommentText } from '../src/shared/comments';

describe('inline comment body (brief 11.4)', () => {
  it('has the verdict, reason, suggestion and the closing words', () => {
    expect(inlineCommentText('Contradicted by evidence', "Release Acme 4.2 isn't released yet.", 'Smart Export is coming in February 2027.')).toBe(
      "Substantiate · Contradicted by evidence: Release Acme 4.2 isn't released yet. Suggested: 'Smart Export is coming in February 2027.'. Open Check claims for evidence. Not legal advice.",
    );
  });
  it('leaves out the suggestion when there is no rewrite', () => {
    const t = inlineCommentText('No evidence found', 'No benchmark on file.', null);
    expect(t).not.toContain('Suggested');
    expect(t.endsWith('Not legal advice.')).toBe(true);
  });
  it('escapes markup for the storage format', () => {
    expect(escapeXml('a < b & "c" > d')).toBe('a &lt; b &amp; &quot;c&quot; &gt; d');
    const s = inlineCommentStorage('Stale evidence', '<script>x</script>', null);
    expect(s.startsWith('<p>')).toBe(true);
    expect(s).not.toContain('<script>');
  });
});
