import React, { useState } from 'react';
import { Button, DynamicTable, Inline, Link, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import { claimTypeLabels, ledgerCopy } from '../../../copy/strings';
import type { StoredEvidenceEntry } from '../../../data/evidence';
import { fmtDate } from '../../../engine/dates';
import { fmtNum } from '../../../engine/rewrite';
import { EMPTY_FORM, formFromEntry } from '../../../shared/evidenceForm';
import type { EvidenceForm } from '../../../shared/evidenceForm';
import { call } from '../../api';
import { EvidenceFormModal } from './EvidenceFormModal';
import { useLoad } from './useLoad';

const value = (e: StoredEvidenceEntry): string => (e.valueNum !== null ? `${fmtNum(e.valueNum)}${e.valueUnit ? ` ${e.valueUnit}` : ''}` : e.standard ?? e.valueText ?? '');
const dates = (e: StoredEvidenceEntry): string =>
  [e.asOf ? ledgerCopy.asOf(fmtDate(e.asOf)) : '', e.validUntil ? ledgerCopy.validUntil(fmtDate(e.validUntil)) : ''].filter(Boolean).join(' · ');

/** Evidence register (brief 11.5): the table, Add and Edit. */
export const Evidence = () => {
  const { data, error, reload } = useLoad<{ entries: StoredEvidenceEntry[] }>('ledgerEvidence');
  const [editing, setEditing] = useState<{ id: string | null; form: EvidenceForm } | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  if (error) return <SectionMessage appearance="error">{error}</SectionMessage>;
  if (!data) return <Spinner label={ledgerCopy.loading} />;

  const head = {
    cells: [
      { key: 'title', content: ledgerCopy.colTitle, width: 25 },
      { key: 'kind', content: ledgerCopy.colKind },
      { key: 'type', content: ledgerCopy.colType },
      { key: 'value', content: ledgerCopy.colValue },
      { key: 'dates', content: ledgerCopy.colDates },
      { key: 'link', content: ledgerCopy.colLink },
      { key: 'edit', content: '' },
    ],
  };
  const remove = async (id: string) => {
    setBusy(true);
    setSaved(null);
    setFailed(null);
    const r = await call<{ rechecked: number }>('deleteRegisterEntry', { id });
    if (r.ok) setSaved(ledgerCopy.deleted(r.rechecked));
    else setFailed(r.error);
    setDeleting(null);
    await reload();
    setBusy(false);
  };

  const rows = data.entries.map((e) => ({
    key: e.id,
    cells: [
      { key: 'title', content: <Text>{e.title}</Text> },
      { key: 'kind', content: <Text>{ledgerCopy.kinds[e.kind]}</Text> },
      { key: 'type', content: <Text>{claimTypeLabels[e.claimType]}</Text> },
      { key: 'value', content: <Text>{value(e) || ledgerCopy.blank}</Text> },
      { key: 'dates', content: <Text>{dates(e) || ledgerCopy.blank}</Text> },
      {
        key: 'link',
        content: e.sourceUrl ? (
          <Link href={e.sourceUrl} openNewTab>
            {ledgerCopy.openLink}
          </Link>
        ) : (
          <Text>{e.confluencePageId || ledgerCopy.blank}</Text>
        ),
      },
      {
        key: 'edit',
        content: (
          <Inline space="space.050">
            <Button appearance="subtle" onClick={() => setEditing({ id: e.id, form: formFromEntry(e) })}>
              {ledgerCopy.edit}
            </Button>
            <Button appearance="subtle" isDisabled={busy} onClick={() => setDeleting({ id: e.id, title: e.title })}>
              {ledgerCopy.delete}
            </Button>
          </Inline>
        ),
      },
    ],
  }));

  return (
    <Stack space="space.200">
      <Text>{ledgerCopy.evidenceIntro}</Text>
      {saved ? <SectionMessage appearance="success">{saved}</SectionMessage> : null}
      {failed ? <SectionMessage appearance="error">{failed}</SectionMessage> : null}
      {deleting ? (
        <SectionMessage appearance="warning">
          <Stack space="space.100">
            <Text>{ledgerCopy.deleteConfirm(deleting.title)}</Text>
            <Inline space="space.100">
              <Button appearance="danger" isDisabled={busy} onClick={() => remove(deleting.id)}>
                {ledgerCopy.deleteConfirmButton}
              </Button>
              <Button onClick={() => setDeleting(null)}>{ledgerCopy.cancel}</Button>
            </Inline>
          </Stack>
        </SectionMessage>
      ) : null}
      <Inline space="space.100">
        <Button appearance="primary" onClick={() => setEditing({ id: null, form: EMPTY_FORM })}>
          {ledgerCopy.addEvidence}
        </Button>
        <Button onClick={reload}>{ledgerCopy.refresh}</Button>
      </Inline>
      {rows.length ? <DynamicTable head={head} rows={rows} rowsPerPage={20} /> : <Text>{ledgerCopy.evidenceEmpty}</Text>}
      {editing ? (
        <EvidenceFormModal
          id={editing.id}
          initial={editing.form}
          onClose={() => setEditing(null)}
          onSaved={async (message) => {
            setEditing(null);
            setSaved(message);
            await reload();
          }}
        />
      ) : null}
    </Stack>
  );
};
