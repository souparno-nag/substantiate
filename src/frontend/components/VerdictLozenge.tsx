import React from 'react';
import { Icon, Inline, Lozenge } from '@forge/react';
import type { CardDTO } from '../../shared/panel';
import { verdictGlyph } from './glyphs';

/** Verdict lozenge with its icon and label (brief 9.2: never colour alone). */
export const VerdictLozenge = ({ card }: { card: Pick<CardDTO, 'verdictLabel' | 'lozenge' | 'icon'> }) => (
  <Inline space="space.050" alignBlock="center">
    <Icon glyph={verdictGlyph[card.icon] ?? 'question-circle'} label={card.verdictLabel} size="small" />
    <Lozenge appearance={card.lozenge} isBold>
      {card.verdictLabel}
    </Lozenge>
  </Inline>
);
