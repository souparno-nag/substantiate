import { describe, expect, it } from 'vitest';
import { makeLegal, REVIEWER } from './helpers/legal-fakes';
import * as flows from '../src/resolvers/flows';
import * as legal from '../src/resolvers/legalFlows';
import { libraryRows, eventText } from '../src/resolvers/ledgerFlows';
import { makeLedger } from './helpers/ledger-fakes';
import { libraryBindings, wordingType } from '../src/shared/legal';

// Brief 7.3 flow 5 and 11.6, decided in the ledger (brief 24).

const AVAIL = 'Smart Export is available now on all plans.';
const TIMING = 'Smart Export is coming in February.';
const WORDING = 'Smart Export is coming in February 2027.';
const writer = { accountId: 'writer-1' };

async function setup() {
  const t = makeLegal();
  await t.checked();
  return t;
}
type Legal = Awaited<ReturnType<typeof setup>>;
const decideAs = async (t: Legal, id: string, decision: 'written' | 'suggested' | 'reject', note = '') => {
  const card = await t.card(id);
  return legal.decide(t.legal, { claimId: id, decision, note, seenVerdict: card.verdict, seenWording: card.rewrite }, REVIEWER);
};

describe('the queue', () => {
  it('lists claims waiting for legal with their work item and page', async () => {
    const t = await setup();
    const a = await t.sent(AVAIL);
    const [row, ...rest] = await legal.legalQueue(t.legal);
    expect(rest).toEqual([]);
    expect(row).toMatchObject({ issueKey: 'LEG-1', issueUrl: 'https://x.atlassian.net/browse/LEG-1', page: { title: 'Acme Notes launch copy (sample)' } });
    expect(row.card).toMatchObject({ id: a.id, rewrite: WORDING });
  });

  it('shows nothing from a page the viewer cannot see, and masks hidden evidence', async () => {
    const t = await setup();
    await t.sent(AVAIL);
    t.env.hiddenIssues.add('20001');
    const [row] = await legal.legalQueue(t.legal);
    expect(row.card.rewrite).toBeNull();
    expect(row.card.lines.every((l) => !l.value.includes('4.2') || l.hidden)).toBe(true);
    t.env.pageVisible = false;
    expect(await legal.legalQueue(t.legal)).toEqual([]);
  });
});

describe('approve as written', () => {
  it('comments as the reviewer, records the wording, finishes the work item and shows who approved', async () => {
    const t = await setup();
    const a = await t.sent(TIMING);
    const r = await decideAs(t, a.id, 'written', 'Fine for launch.');
    expect(r).toEqual({ ok: true, message: 'Approved. LEG-1 has the comment.' });
    expect(t.comments).toHaveLength(1);
    expect(t.comments[0].adf).toContain('approved as written');
    expect(t.comments[0].adf).toContain('Note: Fine for launch.');
    expect(t.moved).toEqual(['LEG-1']);
    expect(t.f.claims.get(a.id)).toMatchObject({ state: 'approved', libraryId: 'lib-1' });
    expect(t.f.env.library).toEqual([expect.objectContaining({ id: 'lib-1', canonicalText: TIMING, claimType: 'timing', approvedBy: 'legal-1', legalIssueKey: 'LEG-1' })]);
    const card = await t.card(a.id);
    expect(card.approval).toEqual({ by: 'legal-1', at: t.env.now });
    expect(card.lines.find((l) => l.source === 'library')!.value).toBe('Approved wording');
    expect(JSON.stringify(card.lines)).not.toContain('legal-1');
  });

  it('keeps the work item and register entries, not the versions read from fix versions', async () => {
    const t = await setup();
    const a = await t.sent(TIMING);
    await decideAs(t, a.id, 'written');
    expect(t.f.env.library[0].bindings).toEqual([{ refKind: 'jira_issue', refId: '20001' }]);
  });

  it('never overrides evidence: after the version moves the approved claim is contradicted, here and on a new page', async () => {
    const t = await setup();
    const a = await t.sent(TIMING);
    await decideAs(t, a.id, 'written');
    t.f.setState('moved');
    await flows.reverifyPage(t.ports, '100', writer);
    expect(t.f.claims.get(a.id)).toMatchObject({ verdict: 'contradicted', state: 'approved' });
    expect((await t.card(a.id)).approval).not.toBeNull();

    t.f.claims.delete(a.id);
    await t.checkAgain();
    const again = t.f.byText(TIMING);
    expect(again.libraryId).toBe('lib-1');
    expect(again.verdict).toBe('contradicted');
  });

  it('keeps the approval when the claim is checked again after a person picked evidence', async () => {
    const t = await setup();
    const a = await t.sent(TIMING);
    await decideAs(t, a.id, 'written');
    t.f.bindings.set(a.id, [{ refKind: 'jira_issue', refId: '20001', source: 'user' }]);
    await t.checkAgain();
    expect(t.f.claims.get(a.id)).toMatchObject({ state: 'approved', libraryId: 'lib-1' });
  });

  it('says so when the work item has no way to Done', async () => {
    const t = await setup();
    const a = await t.sent(TIMING);
    t.jiraSays.noDone = true;
    expect(await decideAs(t, a.id, 'written')).toEqual({ ok: true, message: 'Approved. LEG-1 has the comment. LEG-1 could not be moved to Done; move it by hand.' });
  });
});

describe('approve suggested wording', () => {
  async function approved() {
    const t = await setup();
    const a = await t.sent(AVAIL);
    const r = await decideAs(t, a.id, 'suggested');
    return { t, a, r };
  }

  it('puts the suggestion in the library and leaves the page alone', async () => {
    const { t, a, r } = await approved();
    expect(r).toMatchObject({ ok: true, message: expect.stringContaining('the page is unchanged') });
    expect(t.log.updatePage).toBe(0);
    expect(t.f.claims.get(a.id)).toMatchObject({ state: 'approved_rewrite', libraryId: null });
    expect(t.f.env.library[0]).toMatchObject({ canonicalText: WORDING, claimType: 'timing' });
    expect(t.comments[0].adf).toContain(WORDING);
  });

  it('the card offers the approved wording, and the claim still counts by its verdict', async () => {
    const { t, a } = await approved();
    const card = await t.card(a.id);
    expect(card).toMatchObject({ state: 'approved_rewrite', canApply: true, rewrite: WORDING, approval: { by: 'legal-1', wording: WORDING } });
    const panel = await flows.loadPanel(t.ports, '100');
    expect(panel.ok && panel.panel.cards.map((c) => c.id)).toContain(a.id);
    expect(panel.ok && panel.panel.summary.not_supported).toBe(3);
  });

  it('keeps offering what legal approved when the claim’s own suggestion moves on', async () => {
    const { t, a } = await approved();
    t.f.setState('moved');
    await flows.reverifyPage(t.ports, '100', writer);
    expect(t.f.claims.get(a.id)!.rewrite).toBe('Smart Export is coming in March 2027.');
    expect((await t.card(a.id)).rewrite).toBe(WORDING);
  });

  it('apply, then check again: the new sentence is read and shows who approved it', async () => {
    const { t, a } = await approved();
    expect(await flows.applyWording(t.ports, a.id, writer)).toEqual({ ok: true });
    expect(JSON.stringify(t.page.adf)).toContain(WORDING);
    expect(t.f.claims.get(a.id)!.state).toBe('fixed');

    // Not the 24-hour cache: we changed the text, so it has to be read again.
    expect(await flows.startCheck(t.ports, '100', writer)).toMatchObject({ ok: true, reverified: false });
    await t.checkAgain();
    const fresh = t.f.byText(WORDING);
    expect(fresh).toMatchObject({ libraryId: 'lib-1', verdict: 'supported', state: 'open' });
    expect((await t.card(fresh.id)).approval).toEqual({ by: 'legal-1', at: t.env.now });
  });

  it('does not mark the library entry "Evidence changed" for the old wording', async () => {
    const t = makeLedger();
    await t.checked();
    const claim = t.f.byText(AVAIL);
    claim.state = 'approved_rewrite';
    t.f.env.library.push({ id: 'l', canonicalText: WORDING, claimType: 'timing', status: 'approved', bindings: [] });
    expect((await libraryRows(t.ledger))[0].status).toBe('unused');
  });
});

describe('reject', () => {
  it('comments with the note, records nothing in the library and leaves the work item open', async () => {
    const t = await setup();
    const a = await t.sent(AVAIL);
    expect(await decideAs(t, a.id, 'reject', 'Not until it ships.')).toEqual({ ok: true, message: 'Rejected. LEG-1 has the comment.' });
    expect(t.f.claims.get(a.id)!.state).toBe('rejected');
    expect(t.f.env.library).toEqual([]);
    expect(t.moved).toEqual([]);
    expect(t.comments[0].adf).toContain('Not until it ships.');
    expect(eventText(t.f.calls.events.at(-1) as never)).toContain('rejected');
  });
});

describe('nothing changes unless it may and it is current', () => {
  it('a reviewer who cannot comment changes nothing', async () => {
    const t = await setup();
    const a = await t.sent(AVAIL);
    t.jiraSays.cannotComment = true;
    for (const d of ['written', 'suggested', 'reject'] as const) {
      expect(await decideAs(t, a.id, d)).toEqual({ ok: false, error: "Couldn't comment on LEG-1. You may not have permission, so nothing was changed." });
    }
    expect(t.f.claims.get(a.id)!.state).toBe('with_legal');
    expect(t.f.env.library).toEqual([]);
    expect(t.moved).toEqual([]);
  });

  it('refuses a claim that changed since it was shown', async () => {
    const t = await setup();
    const a = await t.sent(TIMING);
    const seen = await t.card(a.id);
    t.f.setState('moved');
    await flows.reverifyPage(t.ports, '100', writer);
    const r = await legal.decide(t.legal, { claimId: a.id, decision: 'written', seenVerdict: seen.verdict, seenWording: seen.rewrite }, REVIEWER);
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining('changed since') });
    expect(t.comments).toEqual([]);
  });

  it('refuses a second decision, an unsent claim, an unknown decision and a long note', async () => {
    const t = await setup();
    const a = await t.sent(AVAIL);
    const unsent = t.f.byText(TIMING);
    expect(await decideAs(t, unsent.id, 'written')).toMatchObject({ ok: false });
    expect(await legal.decide(t.legal, { claimId: a.id, decision: 'delete', seenVerdict: 'contradicted' }, REVIEWER)).toMatchObject({ ok: false });
    expect(await decideAs(t, a.id, 'written', 'x'.repeat(1001))).toMatchObject({ ok: false });
    await decideAs(t, a.id, 'reject');
    expect(await decideAs(t, a.id, 'written')).toEqual({ ok: false, error: 'This claim is no longer waiting for legal.' });
    expect(t.comments).toHaveLength(1);
  });
});

describe('retire', () => {
  async function approvedTiming() {
    const t = await setup();
    const a = await t.sent(TIMING);
    await decideAs(t, a.id, 'written');
    return { t, a };
  }

  it('reopens the claim so it can be sent again, and keeps its evidence', async () => {
    const { t, a } = await approvedTiming();
    expect(await legal.retire(t.legal, 'lib-1', REVIEWER)).toEqual({ ok: true, message: 'Approval retired. 1 claim reopened.' });
    expect(t.f.claims.get(a.id)).toMatchObject({ state: 'open', legalIssueKey: null, libraryId: null, verdict: 'supported' });
    expect(t.f.bindings.get(a.id)!.some((b) => b.refKind === 'library')).toBe(false);
    expect((await t.card(a.id)).approval).toBeNull();
    expect(t.comments.at(-1)!.adf).toContain('retired the approved wording');
    expect(await flows.sendToLegal(t.ports, a.id, '', writer)).toMatchObject({ ok: true });
  });

  it('turns library-sourced evidence into ordinary bindings on claims bound through it', async () => {
    const { t, a } = await approvedTiming();
    t.f.claims.delete(a.id);
    await t.checkAgain();
    const bound = t.f.byText(TIMING);
    await legal.retire(t.legal, 'lib-1', REVIEWER);
    expect(t.f.bindings.get(bound.id)!.map((b) => `${b.refKind}:${b.source}`).sort()).toEqual(['jira_issue:auto', 'jira_version:auto']);
    expect(t.f.claims.get(bound.id)!.verdict).toBe('supported');
  });

  it('needs the same permission, and works once', async () => {
    const { t } = await approvedTiming();
    t.jiraSays.cannotComment = true;
    expect(await legal.retire(t.legal, 'lib-1', REVIEWER)).toMatchObject({ ok: false });
    expect(t.f.env.library[0].status).toBe('approved');
    t.jiraSays.cannotComment = false;
    await legal.retire(t.legal, 'lib-1', REVIEWER);
    expect(await legal.retire(t.legal, 'lib-1', REVIEWER)).toEqual({ ok: false, error: 'That wording is not approved any more.' });
  });
});

describe('restore after dismiss goes back to where legal had it', () => {
  it.each([
    [null, 'with_legal'],
    ['written', 'approved'],
    ['suggested', 'approved_rewrite'],
    ['reject', 'rejected'],
  ] as const)('after %s: %s', async (decision, state) => {
    const t = await setup();
    const a = await t.sent(AVAIL);
    if (decision) await decideAs(t, a.id, decision);
    await flows.dismissClaim(t.ports, a.id);
    await flows.restoreClaim(t.ports, a.id);
    expect(t.f.claims.get(a.id)!.state).toBe(state);
  });

  it('to open, without the old work item, when the approval was since retired', async () => {
    const t = await setup();
    const a = await t.sent(AVAIL);
    await decideAs(t, a.id, 'suggested');
    await flows.dismissClaim(t.ports, a.id);
    await legal.retire(t.legal, 'lib-1', REVIEWER);
    await flows.restoreClaim(t.ports, a.id);
    expect(t.f.claims.get(a.id)).toMatchObject({ state: 'open', legalIssueKey: null });
  });
});

describe('decision helpers', () => {
  it('keeps hand-picked versions and drops "None" and library refs', () => {
    expect(
      libraryBindings([
        { refKind: 'jira_version', refId: '1', source: 'user' },
        { refKind: 'jira_version', refId: '2', source: 'auto' },
        { refKind: 'evidence', refId: 'none', source: 'user' },
        { refKind: 'evidence', refId: 'e', source: 'auto' },
        { refKind: 'library', refId: 'l', source: 'library' },
      ]),
    ).toEqual([{ refKind: 'jira_version', refId: '1' }, { refKind: 'evidence', refId: 'e' }]);
  });

  it.each([
    ['Smart Export is coming in February 2027.', 'timing'],
    ['Smart Export is available now.', 'availability'],
    ['In our October 2025 benchmark on v3.8, exports ran 2.1× faster than v3.6.', 'performance'],
    ['Trusted by 400+ teams worldwide.', 'social_proof'],
    ['Acme Notes has a SOC 2 Type II report from an independent auditor.', 'security'],
  ])('types the suggested wording %s as %s', (wording, type) => {
    expect(wordingType(wording, '2026-12-20', 'environmental')).toBe(type);
  });
});
