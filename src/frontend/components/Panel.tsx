import React, { useCallback, useEffect, useRef, useState } from 'react';
import { rovo } from '@forge/bridge';
import { Button, Heading, Icon, Inline, SectionMessage, Spinner, Stack, Text } from '@forge/react';
import { extractionCopy, groupLabels, panelCopy, verdictLabels, verdictMeanings } from '../../copy/strings';
import { VERDICTS } from '../../engine/types';
import type { PanelDTO, CardDTO } from '../../shared/panel';
import { POLL_MAX_FAILURES, POLL_MAX_MS, pollDelay, shortClaim } from '../../shared/panel';
import { relativeTime } from '../../shared/time';
import { call } from '../api';
import { ChangeEvidence } from './ChangeEvidence';
import { ClaimCard } from './ClaimCard';
import type { CardActions } from './ClaimCard';
import { groupGlyph } from './glyphs';


type Notice = { kind: 'success' | 'error'; text: string } | null;
type Phase = 'loading' | 'ready' | 'checking' | 'failed' | 'timeout' | 'error';

/** The claims panel (brief 11.3): first run, progress with polling, cards, actions, footer. */
export const Panel = () => {
  const [phase, setPhase] = useState<Phase>('loading');
  const [panel, setPanel] = useState<PanelDTO | null>(null);
  const [errorText, setErrorText] = useState<string>(panelCopy.loadFailed);
  const [checkStatus, setCheckStatus] = useState<'queued' | 'running'>('queued');
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [changing, setChanging] = useState<CardDTO | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [rovoOn, setRovoOn] = useState(false);
  const polling = useRef<{ checkId: string; startedAt: number } | null>(null);

  const load = useCallback(async (): Promise<PanelDTO | null> => {
    const r = await call<{ panel: PanelDTO }>('getPanel');
    if (!r.ok) {
      setErrorText(r.error);
      setPhase('error');
      return null;
    }
    setPanel(r.panel);
    return r.panel;
  }, []);

  const beginPolling = useCallback((checkId: string, status: 'queued' | 'running' = 'queued') => {
    polling.current = { checkId, startedAt: Date.now() };
    setElapsed(0);
    setCheckStatus(status);
    setPhase('checking');
  }, []);

  // first load
  useEffect(() => {
    load().then((p) => {
      if (!p) return;
      if (p.check && (p.check.status === 'queued' || p.check.status === 'running')) beginPolling(p.check.id, p.check.status);
      else setPhase('ready');
    });
    rovo.isEnabled().then(setRovoOn).catch(() => setRovoOn(false));
  }, [load, beginPolling]);

  // polling: one call at a time, 1.5 s apart, slower when it takes long or fails; at most 90 s (brief 7.3)
  useEffect(() => {
    if (phase !== 'checking') return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let attempt = 0;
    let failures = 0;
    const tick = async () => {
      const p = polling.current;
      if (stopped || !p) return;
      const waited = Date.now() - p.startedAt;
      setElapsed(waited);
      if (waited > POLL_MAX_MS) {
        polling.current = null;
        setPhase('timeout');
        return;
      }
      const s = await call<{ status: string }>('getCheck', { checkId: p.checkId });
      if (stopped || polling.current !== p) return;
      if (!s.ok) {
        if (++failures >= POLL_MAX_FAILURES) {
          polling.current = null;
          setPhase('failed');
          return;
        }
      } else if (s.status === 'done') {
        polling.current = null;
        await load();
        setPhase('ready');
        return;
      } else if (s.status === 'queued' || s.status === 'running') {
        failures = 0;
        setCheckStatus(s.status);
      } else {
        polling.current = null;
        setPhase('failed');
        return;
      }
      timer = setTimeout(tick, pollDelay(++attempt, failures));
    };
    timer = setTimeout(tick, pollDelay(0));
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [phase, load]);

  const start = async () => {
    setNotice(null);
    setBusy('check');
    const r = await call<{ checkId: string; reverified: boolean }>('startCheck');
    setBusy(null);
    if (!r.ok) {
      setNotice({ kind: 'error', text: r.error });
      return;
    }
    if (r.reverified) {
      await load();
      setPhase('ready');
    } else beginPolling(r.checkId);
  };

  const reverify = async () => {
    setNotice(null);
    setBusy('reverify');
    const r = await call<object>('reverify');
    if (!r.ok) setNotice({ kind: 'error', text: r.error });
    await load();
    setBusy(null);
  };

  /** Runs a card action, shows its result, and reloads the cards. */
  const act = async (id: string, fn: () => Promise<{ ok: boolean; error?: string }>, success: string | ((r: never) => string)) => {
    setNotice(null);
    setBusy(id);
    const r = await fn();
    setNotice(r.ok ? { kind: 'success', text: typeof success === 'function' ? success(r as never) : success } : { kind: 'error', text: r.error ?? panelCopy.actionFailed });
    await load();
    setBusy(null);
  };

  const actionsFor = (c: CardDTO): CardActions => ({
    apply: () => act(c.id, () => call<object>('applyWording', { claimId: c.id }), panelCopy.applied),
    pin: () => act(c.id, () => call<object>('pinComment', { claimId: c.id }), panelCopy.pinned),
    change: () => setChanging(c),
    legal: (note) => act(c.id, () => call<{ issueKey: string }>('sendToLegal', { claimId: c.id, note }), (r: { issueKey: string }) => panelCopy.legalSent(r.issueKey)),
    dismiss: () => act(c.id, () => call<object>('dismissClaim', { claimId: c.id }), ''),
    restore: () => act(c.id, () => call<object>('restoreClaim', { claimId: c.id }), ''),
    ask: async () => {
      try {
        await rovo.open({
          type: 'forge',
          agentKey: 'claims-counsel',
          agentName: 'Claims Counsel',
          prompt: panelCopy.askPrompt(shortClaim(c.claimText, 200), c.verdictLabel, c.reason),
        });
      } catch {
        setNotice({ kind: 'error', text: panelCopy.askUnavailable });
      }
    },
  });

  // ---------- render ----------
  if (phase === 'loading') return <Spinner label={panelCopy.progressQueued} />;
  if (phase === 'error') return <SectionMessage appearance="error">{errorText}</SectionMessage>;

  const hasCard = !!panel && panel.cards.length + panel.resolved.length > 0;
  const progress = checkStatus === 'queued' ? panelCopy.progressQueued : elapsed < 8000 ? panelCopy.progressFinding : panelCopy.progressChecking;

  if (phase === 'checking') {
    return (
      <Stack space="space.200">
        <Heading size="medium">{panel?.pageTitle ?? ''}</Heading>
        <Inline space="space.100" alignBlock="center">
          <Spinner label={progress} />
          <Text>{progress}</Text>
        </Inline>
        <Footer />
      </Stack>
    );
  }

  const failedOrTimedOut = phase === 'failed' || phase === 'timeout';
  const needsFirstRun = !failedOrTimedOut && !panel?.check && !hasCard;

  return (
    <Stack space="space.200">
      {panel ? <Heading size="medium">{panel.pageTitle}</Heading> : null}

      {failedOrTimedOut ? (
        <SectionMessage appearance="error" title={phase === 'timeout' ? undefined : panelCopy.failedTitle}>
          <Stack space="space.100">
            <Text>{phase === 'timeout' ? panelCopy.timedOut : panelCopy.failedBody}</Text>
            <Button onClick={start} isDisabled={busy === 'check'}>
              {panelCopy.tryAgain}
            </Button>
          </Stack>
        </SectionMessage>
      ) : null}

      {notice && notice.text ? <SectionMessage appearance={notice.kind === 'success' ? 'success' : 'error'}>{notice.text}</SectionMessage> : null}

      {needsFirstRun ? (
        <Stack space="space.150">
          <Heading size="small">{panelCopy.firstRunTitle}</Heading>
          <Text>{panelCopy.firstRunBody}</Text>
          <Inline>
            <Button appearance="primary" onClick={start} isDisabled={busy === 'check'}>
              {panelCopy.checkClaims}
            </Button>
          </Inline>
        </Stack>
      ) : panel ? (
        <>
          <Stack space="space.100">
            <Inline space="space.200" alignBlock="center" shouldWrap>
              {(['ok', 'attention', 'not_supported'] as const).map((g) => (
                <Inline key={g} space="space.050" alignBlock="center">
                  <Icon glyph={groupGlyph[g]} label={groupLabels[g]} size="small" />
                  <Text>{`${panel.summary[g]} ${groupLabels[g]}`}</Text>
                </Inline>
              ))}
            </Inline>
            {panel.check?.finishedAt ? (
              <Text>{panelCopy.headerLine(relativeTime(panel.now, panel.check.finishedAt), panel.check.mode ? panelCopy.modeLabel[panel.check.mode] : '', panel.regions.join(' + '))}</Text>
            ) : null}
            {panel.recheckedAt ? <Text>{panelCopy.rechecked(relativeTime(panel.now, panel.recheckedAt))}</Text> : null}
            <Inline space="space.100">
              <Button onClick={reverify} isDisabled={busy !== null}>
                {panelCopy.reverify}
              </Button>
              <Button onClick={start} isDisabled={busy !== null}>
                {panelCopy.checkAgain}
              </Button>
            </Inline>
          </Stack>

          {panel.pageChanged ? <SectionMessage appearance="warning">{panelCopy.pageChanged}</SectionMessage> : null}
          {panel.check?.mode === 'basic' ? (
            <SectionMessage appearance="information">
              <Stack space="space.050">
                <Text>{extractionCopy.basicNotice}</Text>
                {panel.basicReason === 'cap' && panel.cap !== null ? <Text>{panelCopy.capReached(panel.cap)}</Text> : null}
                {panel.basicReason === 'llm' ? <Text>{panelCopy.llmUnavailable}</Text> : null}
              </Stack>
            </SectionMessage>
          ) : null}
          {panel.truncatedAt ? <SectionMessage appearance="information">{extractionCopy.truncatedNotice(panel.truncatedAt)}</SectionMessage> : null}

          {!hasCard ? (
            <Text>{panelCopy.noClaims}</Text>
          ) : (
            <Stack space="space.150">
              {panel.cards.map((c) => (
                <ClaimCard key={c.id} card={c} busy={busy !== null} actions={actionsFor(c)} canAsk={rovoOn} canLegal={panel.canLegal} />
              ))}
              {panel.resolved.length ? (
                <Stack space="space.150">
                  <Heading size="small">{panelCopy.resolvedHeading(panel.resolved.length)}</Heading>
                  {panel.resolved.map((c) => (
                    <ClaimCard key={c.id} card={c} busy={busy !== null} actions={actionsFor(c)} canAsk={false} canLegal={false} />
                  ))}
                </Stack>
              ) : null}
            </Stack>
          )}
        </>
      ) : null}

      <Footer rules={showRules} onToggle={() => setShowRules((v) => !v)} />

      {changing ? (
        <ChangeEvidence
          card={changing}
          onClose={() => setChanging(null)}
          onSaved={async () => {
            setChanging(null);
            setNotice({ kind: 'success', text: panelCopy.saved });
            await load();
          }}
        />
      ) : null}
    </Stack>
  );
};

/** Footer (brief 11.3): the honesty line and how verdicts work. */
const Footer = ({ rules, onToggle }: { rules?: boolean; onToggle?: () => void }) => (
  <Stack space="space.100">
    <Text>{panelCopy.footer}</Text>
    {onToggle ? (
      <>
        <Inline>
          <Button appearance="subtle" onClick={onToggle}>
            {rules ? panelCopy.hideHowVerdictsWork : panelCopy.howVerdictsWork}
          </Button>
        </Inline>
        {rules ? (
          <Stack space="space.050">
            {VERDICTS.map((v) => (
              <Text key={v}>{`${verdictLabels[v]}: ${verdictMeanings[v]}.`}</Text>
            ))}
          </Stack>
        ) : null}
      </>
    ) : null}
  </Stack>
);
