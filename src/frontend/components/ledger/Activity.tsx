import React from 'react';
import { Button, DynamicTable, Inline, Link, SectionMessage, Spinner, Stack, Text, User } from '@forge/react';
import { ledgerCopy } from '../../../copy/strings';
import type { ActivityRow } from '../../../resolvers/ledgerFlows';
import { localDate, relativeTime } from '../../../shared/time';
import { useTimeZone } from '../../useTimeZone';
import { useLoad } from './useLoad';

/** Activity (brief 11.5): the events timeline, newest first. */
export const Activity = () => {
  const { data, error, reload } = useLoad<{ rows: ActivityRow[]; now: string }>('ledgerActivity');
  const zone = useTimeZone();
  if (error) return <SectionMessage appearance="error">{error}</SectionMessage>;
  if (!data) return <Spinner label={ledgerCopy.loading} />;

  const head = {
    cells: [
      { key: 'when', content: ledgerCopy.colWhen },
      { key: 'what', content: ledgerCopy.colWhat, width: 50 },
      { key: 'page', content: ledgerCopy.colPage },
      { key: 'who', content: ledgerCopy.colWho },
    ],
  };
  const rows = data.rows.map((r) => ({
    key: r.id,
    cells: [
      { key: 'when', content: <Text>{`${localDate(r.at, zone)} · ${relativeTime(data.now, r.at)}`}</Text> },
      { key: 'what', content: <Text>{r.text}</Text> },
      { key: 'page', content: r.page ? r.page.url ? <Link href={r.page.url}>{r.page.title}</Link> : <Text>{r.page.title}</Text> : <Text>{ledgerCopy.siteWide}</Text> },
      { key: 'who', content: r.actor ? <User accountId={r.actor} /> : <Text>{ledgerCopy.app}</Text> },
    ],
  }));

  return (
    <Stack space="space.200">
      <Inline>
        <Button onClick={reload}>{ledgerCopy.refresh}</Button>
      </Inline>
      {rows.length ? <DynamicTable head={head} rows={rows} rowsPerPage={25} /> : <Text>{ledgerCopy.activityEmpty}</Text>}
    </Stack>
  );
};
