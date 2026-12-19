import React, { useCallback, useEffect, useState } from 'react';
import { Button, Heading, Inline, Label, SectionMessage, Select, Spinner, Stack, Text, Textfield, Toggle } from '@forge/react';
import { ledgerCopy, settingsCopy } from '../../../copy/strings';
import type { Settings } from '../../../shared/settings';
import { call } from '../../api';

type Option = { label: string; value: string };
interface View {
  settings: Settings;
  projects: Array<{ key: string; name: string }>;
}
type NumberKey = 'benchmarkMaxAgeMonths' | 'metricMaxAgeDays' | 'certWarningDays' | 'dailyCheckCap' | 'maxPageChars' | 'maxTextChars';
const NUMBERS: NumberKey[] = ['benchmarkMaxAgeMonths', 'metricMaxAgeDays', 'certWarningDays', 'dailyCheckCap', 'maxPageChars', 'maxTextChars'];
const regionOptions: Option[] = [
  { label: 'EU', value: 'EU' },
  { label: 'US', value: 'US' },
];

/** The settings as typed: numbers stay strings until the resolver validates them. */
type Form = Omit<Settings, NumberKey | 'legalProjectKey'> & Record<NumberKey, string> & { legalProjectKey: string };
const toForm = (s: Settings): Form => ({
  ...s,
  legalProjectKey: s.legalProjectKey ?? '',
  benchmarkMaxAgeMonths: String(s.benchmarkMaxAgeMonths),
  metricMaxAgeDays: String(s.metricMaxAgeDays),
  certWarningDays: String(s.certWarningDays),
  dailyCheckCap: String(s.dailyCheckCap),
  maxPageChars: String(s.maxPageChars),
  maxTextChars: String(s.maxTextChars),
});

/** Settings (brief 11.5). `version` changes when something else (the sample loader) writes settings. */
export const SettingsForm = ({ version }: { version: number }) => {
  const [view, setView] = useState<View | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const r = await call<View>('getSettingsView');
    if (r.ok) {
      setView(r);
      setForm(toForm(r.settings));
    } else setNotice({ ok: false, text: r.error });
  }, []);
  useEffect(() => {
    load();
  }, [load, version]);

  if (!view || !form) return notice ? <SectionMessage appearance="error">{notice.text}</SectionMessage> : <Spinner label={ledgerCopy.loading} />;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const error = (k: string) => (errors[k] ? <Text>{errors[k]}</Text> : null);
  const projectOptions: Option[] = view.projects.map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }));

  const save = async () => {
    setSaving(true);
    setNotice(null);
    setErrors({});
    const r = await call<object>('saveSettingsForm', { ...form });
    setSaving(false);
    if (r.ok) {
      setNotice({ ok: true, text: ledgerCopy.settingsSaved });
      await load();
    } else {
      setNotice({ ok: false, text: r.error });
      setErrors((r as { fieldErrors?: Record<string, string> }).fieldErrors ?? {});
    }
  };

  return (
    <Stack space="space.150">
      <Heading size="medium">{ledgerCopy.settingsHeading}</Heading>
      <Stack space="space.050">
        <Label labelFor="set-regions">{ledgerCopy.regions}</Label>
        <Select inputId="set-regions" isMulti options={regionOptions} value={regionOptions.filter((o) => form.regions.includes(o.value))} onChange={(v: Option[] | null) => set('regions', (v ?? []).map((o) => o.value))} />
        {error('regions')}
      </Stack>
      <Stack space="space.050">
        <Inline space="space.100" alignBlock="center">
          <Toggle id="set-eu" isChecked={form.euConsumerFacing} onChange={() => set('euConsumerFacing', !form.euConsumerFacing)} />
          <Label labelFor="set-eu">{ledgerCopy.euConsumer}</Label>
        </Inline>
        <Text>{ledgerCopy.euConsumerHelp}</Text>
      </Stack>
      {NUMBERS.map((k) => (
        <Stack key={k} space="space.050">
          <Label labelFor={`set-${k}`}>{settingsCopy.labels[k]}</Label>
          <Textfield id={`set-${k}`} value={form[k]} onChange={(e) => set(k, e.target.value)} isInvalid={!!errors[k]} />
          {error(k)}
        </Stack>
      ))}
      <Stack space="space.050">
        <Label labelFor="set-projects">{ledgerCopy.evidenceProjects}</Label>
        <Select inputId="set-projects" isMulti options={projectOptions} value={projectOptions.filter((o) => form.evidenceProjects.includes(o.value))} onChange={(v: Option[] | null) => set('evidenceProjects', (v ?? []).map((o) => o.value))} />
        {error('evidenceProjects')}
      </Stack>
      <Stack space="space.050">
        <Label labelFor="set-legal">{ledgerCopy.legalProject}</Label>
        <Select inputId="set-legal" isClearable placeholder={ledgerCopy.legalProjectPlaceholder} options={projectOptions} value={projectOptions.find((o) => o.value === form.legalProjectKey) ?? null} onChange={(o: Option | null) => set('legalProjectKey', o?.value ?? '')} />
        {error('legalProjectKey')}
      </Stack>
      <Stack space="space.050">
        <Label labelFor="set-model">{ledgerCopy.model}</Label>
        <Textfield id="set-model" value={form.llmModel} onChange={(e) => set('llmModel', e.target.value)} isInvalid={!!errors.llmModel} />
        {error('llmModel')}
      </Stack>
      <Stack space="space.050">
        <Label labelFor="set-company">{ledgerCopy.company}</Label>
        <Textfield id="set-company" value={form.companyName} onChange={(e) => set('companyName', e.target.value)} isInvalid={!!errors.companyName} />
        {error('companyName')}
      </Stack>
      {notice ? <SectionMessage appearance={notice.ok ? 'success' : 'error'}>{notice.text}</SectionMessage> : null}
      <Inline>
        <Button appearance="primary" onClick={save} isDisabled={saving}>
          {ledgerCopy.saveSettings}
        </Button>
      </Inline>
    </Stack>
  );
};
