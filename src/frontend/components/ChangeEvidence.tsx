import React, { useEffect, useState } from 'react';
import { Button, Inline, Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition, SectionMessage, Select, Spinner, Stack, Tab, TabList, TabPanel, Tabs, Text, Textfield } from '@forge/react';
import { panelCopy } from '../../copy/strings';
import type { PickerHit } from '../../atlassian/jira';
import type { EvidenceChoices } from '../../resolvers/flows';
import type { CardDTO } from '../../shared/panel';
import { shortClaim } from '../../shared/panel';
import { call } from '../api';

type Option = { label: string; value: string };
type Pick = { kind: 'issue' | 'version'; id: string; label: string };
const pickValue = (p: { kind: string; id: string }) => `${p.kind}:${p.id}`;

/** Change evidence (brief 11.3): Jira (search epics, work items and versions), Register (pick entries), None. Save re-verifies at once. */
export const ChangeEvidence = ({ card, onClose, onSaved }: { card: CardDTO; onClose: () => void; onSaved: () => void }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [register, setRegister] = useState<Option[]>([]);
  const [regPicked, setRegPicked] = useState<Option[]>([]);
  const [picked, setPicked] = useState<Pick[]>([]);
  const [results, setResults] = useState<Pick[]>([]);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [tab, setTab] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    call<EvidenceChoices>('changeEvidenceInit', { claimId: card.id }).then((r) => {
      if (!r.ok) {
        setError(r.error);
      } else {
        const opts = r.register.map((e) => ({ label: `${e.title}${e.subject ? ` (${e.subject})` : ''}`, value: e.id }));
        setRegister(opts);
        setRegPicked(opts.filter((o) => r.current.evidenceIds.includes(o.value)));
        setPicked(r.current.jira);
        if (r.current.none) setTab(2);
      }
      setLoading(false);
    });
  }, [card.id]);

  const search = async () => {
    setSearching(true);
    setError(null);
    const r = await call<{ hits: PickerHit[] }>('searchEvidence', { query });
    if (r.ok) setResults(r.hits.map((h) => ({ kind: h.kind, id: h.id, label: `${h.label}${h.hint ? ` (${h.hint})` : ''}` })));
    else setError(r.error);
    setSearching(false);
    setSearched(true);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    const payload = tab === 2 ? { claimId: card.id, none: true } : { claimId: card.id, jira: picked.map(({ kind, id }) => ({ kind, id })), evidenceIds: regPicked.map((o) => o.value) };
    const r = await call<{ card: CardDTO | null }>('saveEvidence', payload);
    setSaving(false);
    if (r.ok) onSaved();
    else setError(r.error);
  };

  const jiraOptions: Option[] = [...picked, ...results.filter((r) => !picked.some((p) => pickValue(p) === pickValue(r)))].map((p) => ({ label: p.label, value: pickValue(p) }));
  const jiraValue: Option[] = picked.map((p) => ({ label: p.label, value: pickValue(p) }));

  return (
    <ModalTransition>
      <Modal onClose={onClose} width="medium">
        <ModalHeader>
          <ModalTitle>{panelCopy.changeTitle(shortClaim(card.claimText))}</ModalTitle>
        </ModalHeader>
        <ModalBody>
          {loading ? (
            <Spinner label={panelCopy.saving} />
          ) : (
            <Stack space="space.200">
              {error ? <SectionMessage appearance="error">{error}</SectionMessage> : null}
              <Tabs id="change-evidence-tabs" selected={tab} onChange={(i) => setTab(i)}>
                <TabList>
                  <Tab>{panelCopy.tabJira}</Tab>
                  <Tab>{panelCopy.tabRegister}</Tab>
                  <Tab>{panelCopy.tabNone}</Tab>
                </TabList>
                <TabPanel>
                  <Stack space="space.150">
                    <Text>{panelCopy.jiraHelp}</Text>
                    <Inline space="space.100" alignBlock="end">
                      <Textfield name="evidence-query" placeholder={panelCopy.jiraSearchPlaceholder} value={query} onChange={(e) => setQuery(e.target.value)} />
                      <Button onClick={search} isDisabled={searching || query.trim().length < 2}>
                        {panelCopy.jiraSearch}
                      </Button>
                    </Inline>
                    {searching ? <Spinner label={panelCopy.jiraSearch} /> : null}
                    {searched && !searching && results.length === 0 ? <Text>{panelCopy.jiraNoResults}</Text> : null}
                    <Select
                      isMulti
                      isSearchable
                      options={jiraOptions}
                      value={jiraValue}
                      onChange={(v: Option[] | null) => {
                        const next = new Set((v ?? []).map((o) => o.value));
                        const all = [...picked, ...results];
                        setPicked(all.filter((p, i) => next.has(pickValue(p)) && all.findIndex((q) => pickValue(q) === pickValue(p)) === i));
                      }}
                      placeholder={panelCopy.jiraSearchPlaceholder}
                    />
                  </Stack>
                </TabPanel>
                <TabPanel>
                  <Stack space="space.150">
                    <Text>{register.length ? panelCopy.registerHelp : panelCopy.registerEmpty}</Text>
                    {register.length ? <Select isMulti isSearchable options={register} value={regPicked} onChange={(v: Option[] | null) => setRegPicked(v ?? [])} /> : null}
                  </Stack>
                </TabPanel>
                <TabPanel>
                  <Text>{panelCopy.noneHelp}</Text>
                </TabPanel>
              </Tabs>
            </Stack>
          )}
        </ModalBody>
        <ModalFooter>
          <Button appearance="subtle" onClick={onClose}>
            {panelCopy.cancel}
          </Button>
          <Button appearance="primary" onClick={save} isDisabled={loading || saving}>
            {saving ? panelCopy.saving : panelCopy.save}
          </Button>
        </ModalFooter>
      </Modal>
    </ModalTransition>
  );
};
