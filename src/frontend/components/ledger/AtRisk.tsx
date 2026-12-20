import React, { useState } from 'react';
import { Button, DynamicTable, Inline, Link, SectionMessage, Spinner, Stack, Tag, Text, User } from '@forge/react';
import { ledgerCopy, panelCopy } from '../../../copy/strings';
import type { AtRiskRow } from '../../../resolvers/ledgerFlows';
import { shortClaim } from '../../../shared/panel';
import { relativeTime } from '../../../shared/time';
import { call } from '../../api';
import { VerdictLozenge } from '../VerdictLozenge';
import { useLoad } from './useLoad';

/** At risk (brief 11.5): Not supported and Need attention claims across pages. */
export const AtRisk = () => {
  const { data, error, reload } = useLoad<{ rows: AtRiskRow[]; now: string }>('ledgerAtRisk');
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const run = async () => {
    setRunning(true);
    const r = await call<{ claims: number }>('runTripwires');
    setNotice(r.ok ? { ok: true, text: r.claims ? ledgerCopy.tripwiresStarted(r.claims) : ledgerCopy.tripwiresNothing } : { ok: false, text: ledgerCopy.tripwiresFailed });
    setRunning(false);
  };
  if (error) return <SectionMessage appearance="error">{error}</SectionMessage>;
  if (!data) return <Spinner label={ledgerCopy.loading} />;

  const head = {
    cells: [
      { key: 'claim', content: ledgerCopy.colClaim, width: 30 },
      { key: 'verdict', content: ledgerCopy.colVerdict },
      { key: 'page', content: ledgerCopy.colPage },
      { key: 'owner', content: ledgerCopy.colOwner },
      { key: 'changed', content: ledgerCopy.colChanged },
      { key: 'evidence', content: ledgerCopy.colEvidence, width: 25 },
    ],
  };
  const rows = data.rows.map((r) => ({
    key: r.id,
    cells: [
      { key: 'claim', content: <Text>{shortClaim(r.claimText, 120)}</Text> },
      {
        key: 'verdict',
        content: (
          <Stack space="space.050">
            <VerdictLozenge card={r} />
            {r.state === 'with_legal' && r.legalIssueKey ? <Tag text={panelCopy.withLegal(r.legalIssueKey)} /> : null}
          </Stack>
        ),
      },
      { key: 'page', content: r.page.url ? <Link href={r.page.url}>{r.page.title}</Link> : <Text>{r.page.title}</Text> },
      { key: 'owner', content: r.ownerIds.length ? <Stack space="space.050">{r.ownerIds.map((id) => <User key={id} accountId={id} />)}</Stack> : <Text>{ledgerCopy.unknownOwner}</Text> },
      { key: 'changed', content: <Text>{relativeTime(data.now, r.changedAt)}</Text> },
      { key: 'evidence', content: <Text>{r.evidence}</Text> },
    ],
  }));

  return (
    <Stack space="space.200">
      <Text>{ledgerCopy.atRiskIntro}</Text>
      <Inline space="space.100">
        <Button appearance="primary" onClick={run} isDisabled={running}>
          {ledgerCopy.runTripwires}
        </Button>
        <Button onClick={reload}>{ledgerCopy.refresh}</Button>
      </Inline>
      {notice ? <SectionMessage appearance={notice.ok ? 'success' : 'error'}>{notice.text}</SectionMessage> : null}
      {rows.length ? <DynamicTable head={head} rows={rows} rowsPerPage={20} /> : <Text>{ledgerCopy.atRiskEmpty}</Text>}
      <Text>{ledgerCopy.footer}</Text>
    </Stack>
  );
};
