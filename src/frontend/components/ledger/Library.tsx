import React from 'react';
import { DynamicTable, EmptyState, Lozenge, SectionMessage, Spinner, Stack, Text, User } from '@forge/react';
import { ledgerCopy } from '../../../copy/strings';
import { localDate } from '../../../shared/time';
import { useTimeZone } from '../../useTimeZone';
import type { LibraryRow } from '../../../resolvers/ledgerFlows';
import { useLoad } from './useLoad';

const STATUS: Record<LibraryRow['status'], { text: string; appearance: 'success' | 'moved' | 'default' }> = {
  supported: { text: ledgerCopy.statusSupported, appearance: 'success' },
  changed: { text: ledgerCopy.statusChanged, appearance: 'moved' },
  unused: { text: ledgerCopy.statusUnused, appearance: 'default' },
  retired: { text: ledgerCopy.statusRetired, appearance: 'default' },
};

/** Library (brief 11.5): approved claims and whether the evidence still supports them. */
export const Library = () => {
  const { data, error } = useLoad<{ rows: LibraryRow[] }>('ledgerLibrary');
  const zone = useTimeZone();
  if (error) return <SectionMessage appearance="error">{error}</SectionMessage>;
  if (!data) return <Spinner label={ledgerCopy.loading} />;
  if (!data.rows.length) return <EmptyState header={ledgerCopy.tabLibrary} description={ledgerCopy.libraryEmpty} />;

  const head = {
    cells: [
      { key: 'wording', content: ledgerCopy.colWording, width: 30 },
      { key: 'type', content: ledgerCopy.colType },
      { key: 'evidence', content: ledgerCopy.colEvidence },
      { key: 'by', content: ledgerCopy.colApprovedBy },
      { key: 'at', content: ledgerCopy.colApprovedAt },
      { key: 'status', content: ledgerCopy.colStatus },
    ],
  };
  const rows = data.rows.map((r) => ({
    key: r.id,
    cells: [
      { key: 'wording', content: <Text>{r.wording}</Text> },
      { key: 'type', content: <Text>{r.typeLabel}</Text> },
      { key: 'evidence', content: <Text>{r.evidence}</Text> },
      { key: 'by', content: r.approvedBy ? <User accountId={r.approvedBy} /> : <Text>{ledgerCopy.unknownOwner}</Text> },
      { key: 'at', content: <Text>{r.approvedAt ? localDate(r.approvedAt, zone) : ledgerCopy.blank}</Text> },
      { key: 'status', content: <Lozenge appearance={STATUS[r.status].appearance}>{STATUS[r.status].text}</Lozenge> },
    ],
  }));
  return (
    <Stack space="space.200">
      <Text>{ledgerCopy.libraryIntro}</Text>
      <DynamicTable head={head} rows={rows} rowsPerPage={20} />
    </Stack>
  );
};
