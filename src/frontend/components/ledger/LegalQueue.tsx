import React, { useState } from 'react';
import { Box, Button, ButtonGroup, Em, Heading, Inline, Link, SectionMessage, Spinner, Stack, Tag, Text, TextArea, xcss } from '@forge/react';
import { panelCopy, reviewCopy } from '../../../copy/strings';
import type { LegalRow } from '../../../resolvers/legalFlows';
import type { Decision } from '../../../shared/legal';
import { shortClaim } from '../../../shared/panel';
import { call } from '../../api';
import { useTimeZone } from '../../useTimeZone';
import { EvidenceLines } from '../EvidenceLines';
import { VerdictLozenge } from '../VerdictLozenge';
import { useLoad } from './useLoad';

const cardStyle = xcss({ borderColor: 'color.border', borderStyle: 'solid', borderWidth: 'border.width', borderRadius: 'border.radius', padding: 'space.200' });

/** Waiting for legal (brief 11.6): each claim read-only, with its work item and the three decisions. */
export const LegalQueue = ({ onDecided }: { onDecided: () => void }) => {
  const { data, error, reload } = useLoad<{ rows: LegalRow[] }>('legalQueue');
  const zone = useTimeZone();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const decide = async (row: LegalRow, decision: Decision) => {
    setBusy(true);
    setNotice(null);
    const r = await call<{ message: string }>('decideClaim', {
      claimId: row.card.id,
      decision,
      note: notes[row.card.id] ?? '',
      seenVerdict: row.card.verdict,
      seenWording: row.card.rewrite,
    });
    setNotice(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
    await reload();
    onDecided();
    setBusy(false);
  };

  return (
    <Stack space="space.150">
      <Heading size="medium">{reviewCopy.heading}</Heading>
      {notice ? <SectionMessage appearance={notice.ok ? 'success' : 'error'}>{notice.text}</SectionMessage> : null}
      {error ? <SectionMessage appearance="error">{error}</SectionMessage> : null}
      {!data && !error ? <Spinner /> : null}
      {data && !data.rows.length ? <Text>{reviewCopy.empty}</Text> : null}
      {data?.rows.length ? <Text>{reviewCopy.intro}</Text> : null}
      {data?.rows.map((row) => (
        <Box key={row.card.id} xcss={cardStyle}>
          <Stack space="space.100">
            <Inline space="space.100" alignBlock="center" shouldWrap>
              <VerdictLozenge card={row.card} />
              <Tag text={row.card.typeLabel} />
              {row.issueUrl ? (
                <Link href={row.issueUrl} openNewTab>
                  {row.issueKey}
                </Link>
              ) : (
                <Text>{row.issueKey}</Text>
              )}
              {row.page.url ? <Link href={row.page.url}>{row.page.title}</Link> : <Text>{row.page.title}</Text>}
            </Inline>
            <Text>
              <Em>“{row.card.claimText}”</Em>
            </Text>
            <Text>{row.card.reason}</Text>
            {row.card.lines.length ? <EvidenceLines lines={row.card.lines} checkedAt={row.card.checkedAt} zone={zone} /> : null}
            {row.card.rewrite ? (
              <Stack space="space.050">
                <Text>{panelCopy.suggestedWording}</Text>
                <Text>
                  <Em>{row.card.rewrite}</Em>
                </Text>
              </Stack>
            ) : null}
            <TextArea
              name={`review-note-${row.card.id}`}
              placeholder={reviewCopy.notePlaceholder}
              value={notes[row.card.id] ?? ''}
              onChange={(e) => setNotes((n) => ({ ...n, [row.card.id]: e.target.value }))}
            />
            <ButtonGroup label={panelCopy.actionsFor(shortClaim(row.card.claimText))}>
              <Button appearance="primary" isDisabled={busy} onClick={() => decide(row, 'written')}>
                {reviewCopy.approveWritten}
              </Button>
              {row.card.rewrite ? (
                <Button isDisabled={busy} onClick={() => decide(row, 'suggested')}>
                  {reviewCopy.approveSuggested}
                </Button>
              ) : null}
              <Button appearance="danger" isDisabled={busy} onClick={() => decide(row, 'reject')}>
                {reviewCopy.reject}
              </Button>
            </ButtonGroup>
          </Stack>
        </Box>
      ))}
    </Stack>
  );
};
