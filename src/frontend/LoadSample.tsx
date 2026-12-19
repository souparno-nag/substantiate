import React, { useEffect, useState } from 'react';
import { Button, Heading, Inline, Link, Lozenge, SectionMessage, Select, Spinner, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { sampleCopy as t } from '../copy/strings';
import type { LoadSampleResponse, RemoveSampleResponse } from '../resolvers/ledger';

type Option = { label: string; value: string };
interface Status {
  recorded: boolean;
  project: string;
  counts: { version: number; epic: number; page: number; register: number };
}
interface Targets {
  projects: Array<{ key: string; name: string }>;
  skipped: Array<{ key: string; name: string }>;
  spaces: Array<{ id: string; key: string; name: string }>;
  status: Status | null;
}

/** Load sample launch card (brief 11.5 Settings). `onChanged` runs after a load or removal (they write settings). */
export const LoadSample = ({ onChanged }: { onChanged?: () => void }) => {
  const [targets, setTargets] = useState<Targets | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [project, setProject] = useState<Option | null>(null);
  const [space, setSpace] = useState<Option | null>(null);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<LoadSampleResponse | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [removed, setRemoved] = useState<RemoveSampleResponse | null>(null);

  const refreshStatus = async () => setStatus((await invoke('sampleStatus')) as Status);

  useEffect(() => {
    invoke('listSampleTargets')
      .then((r) => {
        setTargets(r as Targets);
        setStatus((r as Targets).status);
      })
      .catch(() => setLoadError(true));
  }, []);

  const load = async () => {
    if (!project || !space) return;
    setBusy(true);
    setOut(null);
    setRemoved(null);
    try {
      setOut((await invoke('loadSample', { projectKey: project.value, spaceId: space.value })) as LoadSampleResponse);
    } catch {
      setOut({ ok: false, error: t.errorTitle });
    }
    await refreshStatus().catch(() => undefined);
    onChanged?.();
    setBusy(false);
  };

  const remove = async () => {
    setConfirming(false);
    setBusy(true);
    setOut(null);
    try {
      setRemoved((await invoke('removeSample')) as RemoveSampleResponse);
    } catch {
      setRemoved({ ok: false, error: t.errorTitle });
    }
    await refreshStatus().catch(() => undefined);
    onChanged?.();
    setBusy(false);
  };

  if (loadError) return <SectionMessage appearance="error" title={t.errorTitle}><Text>{t.loadFailedBody}</Text></SectionMessage>;
  if (!targets) return <Text>{t.loadingTargets}</Text>;

  return (
    <Stack space="space.200">
      <Heading size="medium">{t.cardTitle}</Heading>
      <Text>{t.cardIntro}</Text>
      {targets.projects.length === 0 && <SectionMessage appearance="warning"><Text>{t.noProjects}</Text></SectionMessage>}
      {targets.skipped.length > 0 && <Text>{t.skippedProjects(targets.skipped.map((p) => `${p.name} (${p.key})`).join(', '))}</Text>}
      {targets.spaces.length === 0 && <SectionMessage appearance="warning"><Text>{t.noSpaces}</Text></SectionMessage>}
      <Text>{t.projectLabel}</Text>
      <Select
        inputId="sample-project"
        placeholder={t.projectPlaceholder}
        options={targets.projects.map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }))}
        onChange={(o: Option) => setProject(o)}
      />
      <Text>{t.spaceLabel}</Text>
      <Select
        inputId="sample-space"
        placeholder={t.spacePlaceholder}
        options={targets.spaces.map((s) => ({ label: `${s.name} (${s.key})`, value: s.id }))}
        onChange={(o: Option) => setSpace(o)}
      />
      <Inline space="space.100" alignBlock="center">
        <Button appearance="primary" isDisabled={!project || !space || busy} onClick={load}>
          {t.load}
        </Button>
        <Button isDisabled={busy || !status?.recorded} onClick={() => setConfirming(true)}>
          {t.removeSample}
        </Button>
        {busy && <Spinner />}
      </Inline>
      {busy && <Text>{t.loading}</Text>}
      {!status?.recorded && <Text>{t.nothingToRemove}</Text>}
      {confirming && status && (
        <SectionMessage appearance="warning" title={t.removeSample}>
          <Stack space="space.100">
            <Text>{t.removeConfirm(status.counts.version, status.counts.epic, status.counts.page, status.counts.register, status.project)}</Text>
            <Inline space="space.100">
              <Button appearance="danger" onClick={remove}>{t.removeConfirmButton}</Button>
              <Button onClick={() => setConfirming(false)}>{t.removeCancel}</Button>
            </Inline>
          </Stack>
        </SectionMessage>
      )}
      {removed && !removed.ok && <SectionMessage appearance="error" title={t.errorTitle}><Text>{removed.error}</Text></SectionMessage>}
      {removed?.ok && removed.result && (
        <Stack space="space.100">
          <SectionMessage appearance={removed.result.failed.length ? 'warning' : 'success'} title={t.removedTitle}>
            <Text>{removed.result.nothingRecorded ? t.removedNothing : removed.result.failed.length ? t.removeFailedNote : t.removedSummary(removed.result.deleted.length, removed.result.alreadyGone.length)}</Text>
          </SectionMessage>
          {[
            ...removed.result.deleted.map((i) => ({ ...i, tag: t.removedTag, appearance: 'removed' as const })),
            ...removed.result.alreadyGone.map((i) => ({ ...i, tag: t.goneTag, appearance: 'default' as const })),
            ...removed.result.failed.map((i) => ({ ...i, tag: t.failedTag, appearance: 'removed' as const })),
          ].map((i) => (
            <Inline key={`${i.kind}-${i.label}-${i.tag}`} space="space.100" alignBlock="center">
              <Lozenge appearance={i.appearance}>{i.tag}</Lozenge>
              <Text>{t.kind[i.kind]}: {i.label}</Text>
              {i.why ? <Text>{t.failedWhy(i.why)}</Text> : null}
              {i.jiraSays ? <Text>{t.failedJiraSays(i.jiraSays)}</Text> : null}
            </Inline>
          ))}
        </Stack>
      )}
      {out && !out.ok && <SectionMessage appearance="error" title={t.errorTitle}><Text>{out.error}</Text></SectionMessage>}
      {out?.ok && out.result && (
        <Stack space="space.100">
          <SectionMessage appearance="success" title={t.doneTitle}>
            <Text>{t.doneSummary(out.result.items.filter((i) => i.status === 'created').length, out.result.items.filter((i) => i.status !== 'created').length)}</Text>
          </SectionMessage>
          {out.result.warnings.map((w) => (
            <SectionMessage key={w} appearance="warning"><Text>{w}</Text></SectionMessage>
          ))}
          {out.result.items.map((i) => (
            <Inline key={`${i.kind}-${i.label}`} space="space.100" alignBlock="center">
              <Lozenge appearance={i.status === 'created' ? 'success' : 'default'}>{i.status === 'created' ? t.createdTag : t.reusedTag}</Lozenge>
              <Text>{t.kind[i.kind]}:</Text>
              {i.url ? <Link href={i.url}>{i.label}</Link> : <Text>{i.label}</Text>}
            </Inline>
          ))}
          {out.result.launchPageUrl && <Link href={out.result.launchPageUrl}>{t.openLaunchPage}</Link>}
        </Stack>
      )}
    </Stack>
  );
};
