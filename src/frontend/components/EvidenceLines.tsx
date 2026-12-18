import React from 'react';
import { Icon, Inline, Link, Stack, Text } from '@forge/react';
import { panelCopy } from '../../copy/strings';
import { fmtDate } from '../../engine/dates';
import type { EvidenceLineDTO } from '../../shared/panel';
import { sourceGlyph } from './glyphs';

/** Evidence lines: source icon, label, value, as-of date, link (brief 11.3 item 4). Hidden evidence says so. */
export const EvidenceLines = ({ lines }: { lines: EvidenceLineDTO[] }) => (
  <Stack space="space.050">
    {lines.map((l, i) => (
      <Inline key={`${l.source}-${i}`} space="space.100" alignBlock="center" shouldWrap>
        <Icon glyph={l.hidden ? 'lock' : sourceGlyph[l.source] ?? 'page'} label={l.hidden ? panelCopy.hiddenEvidence : panelCopy.sourceLabel[l.source]} size="small" />
        {l.hidden ? (
          <Text>{l.label}</Text>
        ) : (
          <>
            {l.url ? (
              <Link href={l.url} openNewTab>
                {l.label}
              </Link>
            ) : (
              <Text>{l.label}</Text>
            )}
            {l.value ? <Text>{l.value}</Text> : null}
            {l.asOf ? <Text>{panelCopy.asOf(fmtDate(l.asOf))}</Text> : null}
          </>
        )}
      </Inline>
    ))}
  </Stack>
);
