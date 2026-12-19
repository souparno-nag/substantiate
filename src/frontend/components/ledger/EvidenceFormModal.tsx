import React, { useState } from 'react';
import { Button, DatePicker, Label, Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition, SectionMessage, Select, Stack, Text, TextArea, Textfield } from '@forge/react';
import { claimTypeLabels, ledgerCopy } from '../../../copy/strings';
import { CLAIM_TYPES } from '../../../engine/types';
import { EVIDENCE_FLAGS, EVIDENCE_KINDS } from '../../../shared/evidenceForm';
import type { EvidenceForm } from '../../../shared/evidenceForm';
import { call } from '../../api';

type Option = { label: string; value: string };
const L = ledgerCopy.fields;
const kindOptions: Option[] = EVIDENCE_KINDS.map((k) => ({ value: k, label: ledgerCopy.kinds[k] }));
const typeOptions: Option[] = CLAIM_TYPES.map((t) => ({ value: t, label: claimTypeLabels[t] }));
const flagOptions: Option[] = EVIDENCE_FLAGS.map((f) => ({ value: f, label: ledgerCopy.flagLabels[f] }));
type Errors = Partial<Record<keyof EvidenceForm, string>>;

/** Add or edit one register entry. Errors come back from the same validation the resolver runs. */
export const EvidenceFormModal = ({ id, initial, onClose, onSaved }: { id: string | null; initial: EvidenceForm; onClose: () => void; onSaved: (message: string) => void }) => {
  const [form, setForm] = useState<EvidenceForm>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof EvidenceForm>(k: K, v: EvidenceForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setSaving(true);
    setError(null);
    setErrors({});
    const r = await call<{ rechecked: number }>('saveRegisterEntry', { id, form });
    setSaving(false);
    if (r.ok) onSaved(id ? ledgerCopy.savedUpdated(r.rechecked) : ledgerCopy.savedAdded(r.rechecked));
    else {
      setError(r.error);
      setErrors((r as { fieldErrors?: Errors }).fieldErrors ?? {});
    }
  };

  const field = (k: keyof EvidenceForm, label: string, control: React.ReactElement) => (
    <Stack space="space.050">
      <Label labelFor={`ev-${k}`}>{label}</Label>
      {control}
      {errors[k] ? <Text>{errors[k]}</Text> : null}
    </Stack>
  );
  const textInput = (k: 'title' | 'subject' | 'standard' | 'value' | 'unit' | 'versionTested' | 'link', label: string) =>
    field(k, label, <Textfield id={`ev-${k}`} value={form[k]} onChange={(e) => set(k, e.target.value)} isInvalid={!!errors[k]} />);
  const dateInput = (k: 'asOf' | 'validUntil', label: string) => field(k, label, <DatePicker id={`ev-${k}`} value={form[k]} onChange={(v) => set(k, v ?? '')} isInvalid={!!errors[k]} />);

  return (
    <ModalTransition>
      <Modal onClose={onClose} width="medium">
        <ModalHeader>
          <ModalTitle>{id ? ledgerCopy.formEditTitle : ledgerCopy.formAddTitle}</ModalTitle>
        </ModalHeader>
        <ModalBody>
          <Stack space="space.150">
            {error ? <SectionMessage appearance="error">{error}</SectionMessage> : null}
            {field('kind', L.kind, <Select inputId="ev-kind" options={kindOptions} value={kindOptions.find((o) => o.value === form.kind) ?? null} onChange={(o: Option) => set('kind', o.value)} />)}
            {field('claimType', L.claimType, <Select inputId="ev-claimType" options={typeOptions} value={typeOptions.find((o) => o.value === form.claimType) ?? null} onChange={(o: Option) => set('claimType', o.value)} />)}
            {textInput('title', L.title)}
            {textInput('subject', L.subject)}
            {textInput('standard', L.standard)}
            {textInput('value', L.value)}
            {textInput('unit', L.unit)}
            {textInput('versionTested', L.versionTested)}
            {dateInput('asOf', L.asOf)}
            {dateInput('validUntil', L.validUntil)}
            {field('flags', L.flags, <Select inputId="ev-flags" isMulti options={flagOptions} value={flagOptions.filter((o) => form.flags.includes(o.value))} onChange={(v: Option[] | null) => set('flags', (v ?? []).map((o) => o.value))} />)}
            {field('details', L.details, <TextArea id="ev-details" value={form.details} onChange={(e) => set('details', e.target.value)} />)}
            {textInput('link', L.link)}
          </Stack>
        </ModalBody>
        <ModalFooter>
          <Button appearance="subtle" onClick={onClose}>
            {ledgerCopy.cancel}
          </Button>
          <Button appearance="primary" onClick={save} isDisabled={saving}>
            {saving ? ledgerCopy.saving : ledgerCopy.save}
          </Button>
        </ModalFooter>
      </Modal>
    </ModalTransition>
  );
};
