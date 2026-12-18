import type { Icon } from '@forge/react';
import type { ComponentProps } from 'react';

type Glyph = ComponentProps<typeof Icon>['glyph'];

// Icons per brief 9.2 (verdicts) and 11.3 (evidence sources). Never colour alone: each also has a text label.
export const verdictGlyph: Record<string, Glyph> = {
  check: 'check-circle',
  warning: 'warning',
  clock: 'clock',
  cross: 'cross-circle',
  question: 'question-circle',
  block: 'priority-blocker',
};
export const groupGlyph: Record<'ok' | 'attention' | 'not_supported', Glyph> = { ok: 'check-circle', attention: 'warning', not_supported: 'cross-circle' };
export const sourceGlyph: Record<string, Glyph> = {
  jira: 'issue-raise',
  confluence: 'page',
  register: 'book',
  graph: 'graph-line',
  library: 'star',
};
