import React, { useState } from 'react';
import { Box, Button, ButtonGroup, Em, Inline, Stack, Tag, Text, TextArea, User, xcss } from '@forge/react';
import { panelCopy } from '../../copy/strings';
import type { CardDTO } from '../../shared/panel';
import { shortClaim } from '../../shared/panel';
import { localDate } from '../../shared/time';
import { useTimeZone } from '../useTimeZone';
import { EvidenceLines } from './EvidenceLines';
import { VerdictLozenge } from './VerdictLozenge';

const cardStyle = xcss({ borderColor: 'color.border', borderStyle: 'solid', borderWidth: 'border.width', borderRadius: 'border.radius', padding: 'space.200' });
const wordingStyle = xcss({ backgroundColor: 'color.background.neutral', padding: 'space.100', borderRadius: 'border.radius' });

export interface CardActions {
  apply(): void;
  pin(): void;
  change(): void;
  legal(note: string): void;
  dismiss(): void;
  restore(): void;
  ask(): void;
}

/** One claim card (brief 11.3): lozenge and type, the claim, the reason, evidence, wording, actions, legal line. */
export const ClaimCard = ({ card, busy, actions, canAsk, canLegal }: { card: CardDTO; busy: boolean; actions: CardActions; canAsk: boolean; canLegal: boolean }) => {
  const zone = useTimeZone();
  const [noting, setNoting] = useState(false);
  const [note, setNote] = useState('');
  const resolved = card.state === 'fixed' || card.state === 'dismissed';
  const q = shortClaim(card.claimText);

  return (
    <Box xcss={cardStyle}>
      <Stack space="space.150">
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <VerdictLozenge card={card} />
          <Tag text={card.typeLabel} />
          {card.pinned ? <Tag text={panelCopy.commentPinned} /> : null}
          {card.pinFailed ? <Tag text={panelCopy.pinFailedTag} /> : null}
          {card.state === 'fixed' ? <Tag text={panelCopy.stateFixed} /> : null}
          {card.state === 'dismissed' ? <Tag text={panelCopy.stateDismissed} /> : null}
        </Inline>

        <Text>
          <Em>“{card.claimText}”</Em>
        </Text>
        <Text>{card.reason}</Text>

        {card.lines.length ? <EvidenceLines lines={card.lines} checkedAt={card.checkedAt} zone={zone} /> : null}

        {card.rewrite && !resolved && card.state !== 'approved_rewrite' ? (
          <Box xcss={wordingStyle}>
            <Stack space="space.050">
              <Text>{panelCopy.suggestedWording}</Text>
              <Text>
                <Em>{card.rewrite}</Em>
              </Text>
            </Stack>
          </Box>
        ) : null}
        {card.suggestion && !resolved ? <Text>{card.suggestion}</Text> : null}

        {card.legalIssueKey && card.state === 'with_legal' ? <Text>{panelCopy.withLegal(card.legalIssueKey)}</Text> : null}
        {card.state === 'approved_rewrite' && card.approval?.at ? (
          <Text>
            {card.approval.wording ? panelCopy.approvedRewrite(localDate(card.approval.at, zone), card.approval.wording) : panelCopy.approvedRewriteHidden(localDate(card.approval.at, zone))}
          </Text>
        ) : card.approval ? (
          <Inline space="space.100" alignBlock="center">
            <Text>{panelCopy.approvedLead}</Text>
            {card.approval.by ? <User accountId={card.approval.by} /> : null}
            <Text>{panelCopy.approvedTail(card.approval.at ? localDate(card.approval.at, zone) : '')}</Text>
          </Inline>
        ) : null}
        {card.state === 'rejected' ? <Text>{panelCopy.legalRejected}</Text> : null}

        {noting ? (
          <Stack space="space.100">
            <TextArea name={`note-${card.id}`} placeholder={panelCopy.legalNotePlaceholder} value={note} onChange={(e) => setNote(e.target.value)} />
            <Inline space="space.100">
              <Button
                appearance="primary"
                isDisabled={busy}
                onClick={() => {
                  actions.legal(note);
                  setNoting(false);
                  setNote('');
                }}
              >
                {panelCopy.sendToLegalConfirm}
              </Button>
              <Button appearance="subtle" onClick={() => setNoting(false)}>
                {panelCopy.cancel}
              </Button>
            </Inline>
          </Stack>
        ) : (
          <ButtonGroup label={panelCopy.actionsFor(q)}>
            {resolved ? (
              card.state === 'dismissed' ? (
                <Button isDisabled={busy} onClick={actions.restore}>
                  {panelCopy.restore}
                </Button>
              ) : null
            ) : (
              <>
                {card.canApply ? (
                  <Button appearance="primary" isDisabled={busy} onClick={actions.apply}>
                    {panelCopy.applyWording}
                  </Button>
                ) : null}
                {card.canPin ? (
                  <Button isDisabled={busy} onClick={actions.pin}>
                    {panelCopy.pinComment}
                  </Button>
                ) : null}
                <Button isDisabled={busy} onClick={actions.change}>
                  {panelCopy.changeEvidence}
                </Button>
                {canLegal && !card.legalIssueKey ? (
                  <Button isDisabled={busy} onClick={() => setNoting(true)}>
                    {panelCopy.sendToLegal}
                  </Button>
                ) : null}
                <Button appearance="subtle" isDisabled={busy} onClick={actions.dismiss}>
                  {panelCopy.dismiss}
                </Button>
                {canAsk ? (
                  <Button appearance="subtle" isDisabled={busy} onClick={actions.ask}>
                    {panelCopy.askCounsel}
                  </Button>
                ) : null}
              </>
            )}
          </ButtonGroup>
        )}
      </Stack>
    </Box>
  );
};
