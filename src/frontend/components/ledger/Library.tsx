import React, { useState } from 'react';
import { Button, DynamicTable, Inline, Lozenge, SectionMessage, Spinner, Stack, Text, User } from '@forge/react';
import { ledgerCopy, reviewCopy } from '../../../copy/strings';
import { shortClaim } from '../../../shared/panel';
import { localDate } from '../../../shared/time';
import { useTimeZone } from '../../useTimeZone';
import { call } from '../../api';
import { LegalQueue } from './LegalQueue';
import type { LibraryRow } from '../../../resolvers/ledgerFlows';
import { useLoad } from './useLoad';

const STATUS: Record<LibraryRow['status'], { text: string; appearance: 'success' | 'moved' | 'default' }> = {
  supported: { text: ledgerCopy.statusSupported, appearance: 'success' },
  changed: { text: ledgerCopy.statusChanged, appearance: 'moved' },
  unused: { text: ledgerCopy.statusUnused, appearance: 'default' },
  retired: { text: ledgerCopy.statusRetired, appearance: 'default' },
};

/** Library (brief 11.5, 11.6): claims waiting for legal, then approved wording and whether evidence still supports it. */
export const Library = () => {
  const { data, error, reload } = useLoad<{ rows: LibraryRow[] }>('ledgerLibrary');
  const zone = useTimeZone();
  const [retiring, setRetiring] = useState<LibraryRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const retire = async (id: string) => {
    setBusy(true);
    const r = await call<{ message: string }>('retireApproval', { id });
    setNotice(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
    setRetiring(null);
    await reload();
    setBusy(false);
  };

  const head = {
    cells: [
      { key: 'wording', content: ledgerCopy.colWording, width: 30 },
      { key: 'type', content: ledgerCopy.colType },
      { key: 'evidence', content: ledgerCopy.colEvidence },
      { key: 'by', content: ledgerCopy.colApprovedBy },
      { key: 'at', content: ledgerCopy.colApprovedAt },
      { key: 'status', content: ledgerCopy.colStatus },
      { key: 'actions', content: '' },
    ],
  };
  const rows = (data?.rows ?? []).map((r) => ({
    key: r.id,
    cells: [
      { key: 'wording', content: <Text>{r.wording}</Text> },
      { key: 'type', content: <Text>{r.typeLabel}</Text> },
      { key: 'evidence', content: <Text>{r.evidence}</Text> },
      { key: 'by', content: r.approvedBy ? <User accountId={r.approvedBy} /> : <Text>{ledgerCopy.unknownOwner}</Text> },
      { key: 'at', content: <Text>{r.approvedAt ? localDate(r.approvedAt, zone) : ledgerCopy.blank}</Text> },
      { key: 'status', content: <Lozenge appearance={STATUS[r.status].appearance}>{STATUS[r.status].text}</Lozenge> },
      {
        key: 'actions',
        content:
          r.status === 'retired' ? (
            <Text>{ledgerCopy.blank}</Text>
          ) : (
            <Button appearance="subtle" isDisabled={busy} onClick={() => setRetiring(r)}>
              {reviewCopy.retire}
            </Button>
          ),
      },
    ],
  }));
  return (
    <Stack space="space.300">
      <LegalQueue onDecided={reload} />
      <Stack space="space.150">
        <Text>{ledgerCopy.libraryIntro}</Text>
        {notice ? <SectionMessage appearance={notice.ok ? 'success' : 'error'}>{notice.text}</SectionMessage> : null}
        {retiring ? (
          <SectionMessage appearance="warning">
            <Stack space="space.100">
              <Text>{reviewCopy.retireConfirm(shortClaim(retiring.wording, 120))}</Text>
              <Inline space="space.100">
                <Button appearance="danger" isDisabled={busy} onClick={() => retire(retiring.id)}>
                  {reviewCopy.retireConfirmButton}
                </Button>
                <Button onClick={() => setRetiring(null)}>{ledgerCopy.cancel}</Button>
              </Inline>
            </Stack>
          </SectionMessage>
        ) : null}
        {error ? <SectionMessage appearance="error">{error}</SectionMessage> : null}
        {!data && !error ? <Spinner label={ledgerCopy.loading} /> : null}
        {data && !data.rows.length ? <Text>{ledgerCopy.libraryEmpty}</Text> : null}
        {rows.length ? <DynamicTable head={head} rows={rows} rowsPerPage={20} /> : null}
      </Stack>
    </Stack>
  );
};
