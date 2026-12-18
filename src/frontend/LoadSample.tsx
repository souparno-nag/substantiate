import React, { useEffect, useState } from 'react';
import { Button, Heading, Inline, Link, Lozenge, SectionMessage, Select, Spinner, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { sampleCopy as t } from '../copy/strings';
import type { LoadSampleResponse } from '../resolvers/ledger';

type Option = { label: string; value: string };
interface Targets {
  projects: Array<{ key: string; name: string }>;
  spaces: Array<{ id: string; key: string; name: string }>;
}

/** Minimal Load sample card (brief 11.5 Settings). The full ledger arrives in M3. */
export const LoadSample = () => {
  const [targets, setTargets] = useState<Targets | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [project, setProject] = useState<Option | null>(null);
  const [space, setSpace] = useState<Option | null>(null);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<LoadSampleResponse | null>(null);

  useEffect(() => {
    invoke('listSampleTargets')
      .then((r) => setTargets(r as Targets))
      .catch(() => setLoadError(true));
  }, []);

  const load = async () => {
    if (!project || !space) return;
    setBusy(true);
    setOut(null);
    try {
      setOut((await invoke('loadSample', { projectKey: project.value, spaceId: space.value })) as LoadSampleResponse);
    } catch {
      setOut({ ok: false, error: t.errorTitle });
    }
    setBusy(false);
  };

  if (loadError) return <SectionMessage appearance="error" title={t.errorTitle}><Text>{t.errorTitle}</Text></SectionMessage>;
  if (!targets) return <Text>{t.loadingTargets}</Text>;

  return (
    <Stack space="space.200">
      <Heading size="medium">{t.cardTitle}</Heading>
      <Text>{t.cardIntro}</Text>
      {targets.projects.length === 0 && <SectionMessage appearance="warning"><Text>{t.noProjects}</Text></SectionMessage>}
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
        {busy && <Spinner />}
      </Inline>
      {busy && <Text>{t.loading}</Text>}
      {out && !out.ok && <SectionMessage appearance="error" title={t.errorTitle}><Text>{out.error}</Text></SectionMessage>}
      {out?.ok && out.result && (
        <Stack space="space.100">
          <SectionMessage appearance="success" title={t.doneTitle}><Text>{t.doneTitle}</Text></SectionMessage>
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
