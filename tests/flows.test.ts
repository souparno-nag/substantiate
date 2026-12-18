import { describe, expect, it } from 'vitest';
import { makeFlow } from './helpers/flow-fakes';
import * as flows from '../src/resolvers/flows';
import { NONE_BINDING } from '../src/shared/records';

const actor = { accountId: 'user-1' };
const AVAIL = 'Smart Export is available now on all plans.';

describe('loadPanel', () => {
  it('builds the panel from the stored check: counts, order, header details and the legal flag', async () => {
    const t = makeFlow();
    await t.checked();
    const r = await flows.loadPanel(t.ports, '100');
    if (!r.ok) throw new Error(r.error);
    const p = r.panel;
    expect(p.pageTitle).toBe('Acme Notes launch copy (sample)');
    expect(p.summary).toEqual({ ok: 2, attention: 2, not_supported: 3 });
    expect(p.cards.map((c) => c.group)).toEqual(['not_supported', 'not_supported', 'not_supported', 'attention', 'attention', 'ok', 'ok']);
    expect(p.cards.filter((c) => c.group === 'not_supported').map((c) => c.position)).toEqual([...p.cards.filter((c) => c.group === 'not_supported').map((c) => c.position)].sort((a, b) => a - b));
    expect(p).toMatchObject({ pageChanged: false, canLegal: true, basicReason: 'llm', regions: ['EU', 'US'], check: { status: 'done' } });
  });
  it('flags a changed page and shows no legal button without a legal project', async () => {
    const t = makeFlow({ legalProject: '' });
    await t.checked();
    t.page.version = 4;
    const r = await flows.loadPanel(t.ports, '100');
    expect(r.ok && r.panel.pageChanged).toBe(true);
    expect(r.ok && r.panel.canLegal).toBe(false);
  });
  it('masks evidence the viewer cannot see: line, reason and wording, verdict stays', async () => {
    const t = makeFlow();
    await t.checked();
    t.env.hiddenIssues.add('20001'); // ACME-1 Smart Export
    const r = await flows.loadPanel(t.ports, '100');
    if (!r.ok) throw new Error(r.error);
    const avail = r.panel.cards.find((c) => c.claimText === AVAIL)!;
    expect(avail).toMatchObject({ verdict: 'contradicted', hasHidden: true, reason: "Based on evidence in a project you can't view.", rewrite: null, canApply: false });
    expect(avail.lines.some((l) => l.hidden)).toBe(true);
    expect(JSON.stringify(avail)).not.toContain('ACME-1');
    const audit = r.panel.cards.find((c) => c.claimText.startsWith('Audit Log'))!;
    expect(audit.hasHidden).toBe(false);
  });
  it('a page the user cannot see gives an error and no claims', async () => {
    const t = makeFlow();
    await t.checked();
    t.env.pageVisible = false;
    expect(await flows.loadPanel(t.ports, '100')).toMatchObject({ ok: false });
  });
  it('while a check runs the panel reports it', async () => {
    const t = makeFlow();
    await t.checked();
    t.f.checks.set('check-2', { ...t.f.checks.get('check-1')!, id: 'check-2', status: 'running', startedAt: '2026-12-20T09:00:30.000Z', finishedAt: null });
    t.env.now = '2026-12-20T09:01:00.000Z';
    const r = await flows.loadPanel(t.ports, '100');
    expect(r.ok && r.panel.check?.status).toBe('running');
  });
});

describe('startCheck', () => {
  it('first run: stores the flattened page, owner and version, and queues the consumer', async () => {
    const t = makeFlow();
    const r = await flows.startCheck(t.ports, '100', actor);
    expect(r).toMatchObject({ ok: true, reverified: false });
    expect(t.inserted).toHaveLength(1);
    expect(t.inserted[0]).toMatchObject({ contentId: '100', contentVersion: 3, ownerIds: 'owner-1', requestedBy: 'user-1' });
    const stored = JSON.parse(t.inserted[0].flatJson!);
    expect(stored.title).toBe('Acme Notes launch copy (sample)');
    expect(stored.flat.text).toContain(AVAIL);
    expect(stored.truncatedAt).toBeNull();
    expect(t.log.enqueued).toEqual([t.inserted[0].id]);
  });
  it('cuts long pages at max_page_chars and says so', async () => {
    const t = makeFlow({ settings: { max_page_chars: '1000' } });
    t.page.adf = { type: 'doc', version: 1, content: Array.from({ length: 60 }, (_, i) => ({ type: 'paragraph', content: [{ type: 'text', text: `Paragraph number ${i} with some filler words to take space.` }] })) };
    await flows.startCheck(t.ports, '100', actor);
    const stored = JSON.parse(t.inserted[0].flatJson!);
    expect(stored.truncatedAt).toBe(1000);
    expect(stored.flat.text.length).toBe(1000);
  });
  it('same page version checked within 24 hours: re-verifies, queues nothing', async () => {
    const t = makeFlow();
    await t.checked();
    const r = await flows.startCheck(t.ports, '100', actor);
    expect(r).toMatchObject({ ok: true, reverified: true, checkId: 'check-1' });
    expect(t.inserted).toHaveLength(0);
    expect(t.log.enqueued).toEqual([]);
    expect(t.log.reverify).toHaveLength(1);
    expect(t.log.reverify[0]).toHaveLength(7);
  });
  it('page version changed: extracts again', async () => {
    const t = makeFlow();
    await t.checked();
    t.page.version = 4;
    expect(await flows.startCheck(t.ports, '100', actor)).toMatchObject({ ok: true, reverified: false });
    expect(t.inserted).toHaveLength(1);
  });
  it('older than 24 hours: extracts again even if the version is the same', async () => {
    const t = makeFlow();
    await t.checked();
    t.env.now = '2026-12-21T10:00:00.000Z';
    expect(await flows.startCheck(t.ports, '100', actor)).toMatchObject({ reverified: false });
  });
  it('a check already in flight is returned, not duplicated', async () => {
    const t = makeFlow();
    await flows.startCheck(t.ports, '100', actor);
    const again = await flows.startCheck(t.ports, '100', actor);
    expect(again).toMatchObject({ ok: true, checkId: t.inserted[0].id });
    expect(t.inserted).toHaveLength(1);
  });
  it('a page the user cannot read is refused before anything is stored', async () => {
    const t = makeFlow();
    t.env.pageVisible = false;
    expect(await flows.startCheck(t.ports, '100', actor)).toMatchObject({ ok: false });
    expect(t.inserted).toHaveLength(0);
  });
});

describe('pollCheck', () => {
  it('reports status and treats a lost check as failed', async () => {
    const t = makeFlow();
    await flows.startCheck(t.ports, '100', actor);
    const id = t.inserted[0].id;
    expect(await flows.pollCheck(t.ports, id)).toMatchObject({ status: 'queued' });
    t.env.now = '2026-12-20T09:30:00.000Z';
    expect(await flows.pollCheck(t.ports, id)).toMatchObject({ status: 'failed' });
    expect(await flows.pollCheck(t.ports, 'nope')).toBeNull();
  });
});

describe('applyWording (brief 10.6)', () => {
  it('replaces the claim on the page, deletes the pinned comment, marks it fixed, logs and follows the version', async () => {
    const t = makeFlow();
    await t.checked();
    const a = t.f.byText(AVAIL);
    a.inlineCommentId = '77';
    const r = await flows.applyWording(t.ports, a.id, actor);
    expect(r).toEqual({ ok: true });
    expect(JSON.stringify(t.page.adf)).toContain('Smart Export is coming in February 2027.');
    expect(JSON.stringify(t.page.adf)).not.toContain(AVAIL);
    expect(t.page.version).toBe(4);
    expect(t.log.deletedComments).toEqual(['77']);
    expect(t.f.byText(AVAIL)).toMatchObject({ state: 'fixed', inlineCommentId: null });
    expect(t.f.checks.get('check-1')!.contentVersion).toBe(4);
    expect(t.f.calls.events.some((e) => e.kind === 'rewrite_applied')).toBe(true);
    expect(t.log.reverify).toEqual([[a.id]]);
  });
  it('a 409 refetches and retries once', async () => {
    const t = makeFlow();
    await t.checked();
    t.env.conflictsToThrow = 1;
    expect(await flows.applyWording(t.ports, t.f.byText(AVAIL).id, actor)).toEqual({ ok: true });
    expect(t.log.updatePage).toBe(2);
  });
  it('two conflicts: "This page changed; check again first."', async () => {
    const t = makeFlow();
    await t.checked();
    t.env.conflictsToThrow = 2;
    expect(await flows.applyWording(t.ports, t.f.byText(AVAIL).id, actor)).toEqual({ ok: false, error: 'This page changed; check again first.' });
    expect(t.f.byText(AVAIL).state).toBe('open');
  });
  it('the claim text is gone from the page: page changed', async () => {
    const t = makeFlow();
    await t.checked();
    t.page.adf = { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Something else entirely.' }] }] };
    expect(await flows.applyWording(t.ports, t.f.byText(AVAIL).id, actor)).toEqual({ ok: false, error: 'This page changed; check again first.' });
  });
  it('no permission to edit: says so', async () => {
    const t = makeFlow();
    await t.checked();
    t.env.updateStatus = 403;
    expect(await flows.applyWording(t.ports, t.f.byText(AVAIL).id, actor)).toMatchObject({ ok: false, error: expect.stringContaining('permission') });
  });
  it('refuses a claim with no wording, and one whose evidence the user cannot see', async () => {
    const t = makeFlow();
    await t.checked();
    expect(await flows.applyWording(t.ports, t.f.byText('Audit Log is now live for every workspace.').id, actor)).toMatchObject({ ok: false });
    t.env.hiddenIssues.add('20001');
    expect(await flows.applyWording(t.ports, t.f.byText(AVAIL).id, actor)).toMatchObject({ ok: false });
    expect(t.log.updatePage).toBe(0);
  });
  it('refuses a claim on a page the user cannot see, and unknown ids', async () => {
    const t = makeFlow();
    await t.checked();
    const id = t.f.byText(AVAIL).id;
    t.env.pageVisible = false;
    expect(await flows.applyWording(t.ports, id, actor)).toMatchObject({ ok: false });
    expect(await flows.applyWording(t.ports, 'nope', actor)).toMatchObject({ ok: false });
    expect(await flows.applyWording(t.ports, { evil: true }, actor)).toMatchObject({ ok: false });
  });
});

describe('pinComment (brief 11.4)', () => {
  it('posts the comment with the card text, stores its id and logs it', async () => {
    const t = makeFlow();
    await t.checked();
    const a = t.f.byText(AVAIL);
    expect(await flows.pinComment(t.ports, a.id, actor)).toEqual({ ok: true });
    expect(t.log.createdComments).toHaveLength(1);
    expect(t.log.createdComments[0].anchorText).toBe(AVAIL);
    expect(t.log.createdComments[0].body).toContain('Substantiate · Contradicted by evidence:');
    expect(t.log.createdComments[0].body).toContain('Not legal advice.');
    expect(t.f.byText(AVAIL).inlineCommentId).toBe('cm-1');
    expect(t.f.calls.events.some((e) => e.kind === 'comment_posted')).toBe(true);
  });
  it('a comment Confluence cannot anchor is recorded as "failed" and reported', async () => {
    const t = makeFlow();
    await t.checked();
    t.env.pinResult = 'failed';
    const r = await flows.pinComment(t.ports, t.f.byText(AVAIL).id, actor);
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("couldn't anchor") });
    expect(t.f.byText(AVAIL).inlineCommentId).toBe('failed');
    expect(await flows.pinComment(t.ports, t.f.byText(AVAIL).id, actor)).toMatchObject({ ok: false }); // not retried
    expect(t.log.createdComments).toHaveLength(1);
  });
  it('does not pin twice, and has nothing to anchor when the claim has no anchor', async () => {
    const t = makeFlow();
    await t.checked();
    const a = t.f.byText(AVAIL);
    await flows.pinComment(t.ports, a.id, actor);
    expect(await flows.pinComment(t.ports, a.id, actor)).toMatchObject({ ok: false });
    const b = t.f.byText('Audit Log is now live for every workspace.');
    b.anchorText = null;
    expect(await flows.pinComment(t.ports, b.id, actor)).toEqual({ ok: false, error: 'This claim has no single stretch of text to attach a comment to.' });
  });
  it('uses the masked reason when the user cannot see the evidence', async () => {
    const t = makeFlow();
    await t.checked();
    t.env.hiddenIssues.add('20001');
    await flows.pinComment(t.ports, t.f.byText(AVAIL).id, actor);
    expect(t.log.createdComments[0].body).toContain("Based on evidence in a project you can&apos;t view".replace('&apos;', "'"));
    expect(t.log.createdComments[0].body).not.toContain('Acme 4.2');
  });
  it('if pinning adds a page version, the check follows it; if the page had already changed, it stays flagged', async () => {
    const a = makeFlow();
    await a.checked();
    a.env.pinBumpsVersion = true;
    await flows.pinComment(a.ports, a.f.byText(AVAIL).id, actor);
    expect(a.f.checks.get('check-1')!.contentVersion).toBe(4);

    const b = makeFlow();
    await b.checked();
    b.page.version = 5; // edited by someone before pinning
    b.env.pinBumpsVersion = true;
    await flows.pinComment(b.ports, b.f.byText(AVAIL).id, actor);
    expect(b.f.checks.get('check-1')!.contentVersion).toBe(3);
  });
});

describe('dismiss and restore', () => {
  it('dismisses and restores, and leaves other states alone', async () => {
    const t = makeFlow();
    await t.checked();
    const id = t.f.byText(AVAIL).id;
    await flows.dismissClaim(t.ports, id);
    expect(t.f.byText(AVAIL).state).toBe('dismissed');
    await flows.restoreClaim(t.ports, id);
    expect(t.f.byText(AVAIL).state).toBe('open');
    t.f.byText(AVAIL).state = 'with_legal';
    await flows.restoreClaim(t.ports, id);
    expect(t.f.byText(AVAIL).state).toBe('with_legal');
  });
  it('needs access to the page', async () => {
    const t = makeFlow();
    await t.checked();
    t.env.pageVisible = false;
    expect(await flows.dismissClaim(t.ports, t.f.byText(AVAIL).id)).toMatchObject({ ok: false });
    expect(t.f.byText(AVAIL).state).toBe('open');
  });
});

describe('Change evidence', () => {
  it('lists the register and the current user choices', async () => {
    const t = makeFlow();
    await t.checked();
    const id = t.f.byText('Trusted by 500+ teams worldwide.').id;
    t.f.bindings.set(id, [{ refKind: 'evidence', refId: 'ev-teams', source: 'user' }]);
    const r = await flows.changeEvidenceInit(t.ports, id);
    if (!r.ok) throw new Error(r.error);
    expect(r.register.map((e) => e.title)).toContain('Active customer teams');
    expect(r.current).toEqual({ none: false, evidenceIds: ['ev-teams'], jira: [] });
  });
  it('searches Jira through the picker and ignores short queries', async () => {
    const t = makeFlow();
    expect(await flows.searchEvidence(t.ports, 'a')).toEqual([]);
    expect(await flows.searchEvidence(t.ports, 42)).toEqual([]);
    expect((await flows.searchEvidence(t.ports, 'Smart Export'))[0].label).toBe('ACME-1 Smart Export');
  });
  it('saves user bindings, re-verifies at once and returns the new card', async () => {
    const t = makeFlow();
    await t.checked();
    const id = t.f.byText(AVAIL).id;
    const r = await flows.saveEvidence(t.ports, id, { jira: [{ kind: 'version', id: '10040' }] }, actor);
    if (!r.ok) throw new Error(r.error);
    expect(t.f.bindings.get(id)).toEqual([{ refKind: 'jira_version', refId: '10040', source: 'user' }]);
    expect(t.log.reverify).toEqual([[id]]);
    expect(r.card).toMatchObject({ verdict: 'supported', reason: 'Release Acme 4.1 shipped on 30 Nov 2026.' });
    expect(t.f.calls.events.some((e) => e.kind === 'evidence_changed')).toBe(true);
  });
  it('None stores the sentinel and the claim shows No evidence found', async () => {
    const t = makeFlow();
    await t.checked();
    const id = t.f.byText(AVAIL).id;
    const r = await flows.saveEvidence(t.ports, id, { none: true }, actor);
    expect(t.f.bindings.get(id)).toEqual([{ ...NONE_BINDING, source: 'user' }]);
    expect(r.ok && r.card?.verdict).toBe('no_evidence');
  });
  it('refuses an empty choice, unknown register entries and Jira items the user cannot see', async () => {
    const t = makeFlow();
    await t.checked();
    const id = t.f.byText(AVAIL).id;
    expect(await flows.saveEvidence(t.ports, id, {}, actor)).toMatchObject({ ok: false, error: 'Pick at least one item, or choose None.' });
    expect(await flows.saveEvidence(t.ports, id, { evidenceIds: ['nope'] }, actor)).toMatchObject({ ok: false });
    t.env.hiddenIssues.add('20002');
    expect(await flows.saveEvidence(t.ports, id, { jira: [{ kind: 'issue', id: '20002' }] }, actor)).toMatchObject({ ok: false });
    expect(t.log.reverify).toEqual([]);
  });
});

describe('sendToLegal', () => {
  it('creates the work item as the user, labelled, with the card and the note; marks the claim', async () => {
    const t = makeFlow();
    await t.checked();
    const id = t.f.byText(AVAIL).id;
    const r = await flows.sendToLegal(t.ports, id, 'Please check by Monday.', actor);
    expect(r).toEqual({ ok: true, issueKey: 'LEG-1' });
    expect(t.log.legal).toHaveLength(1);
    expect(t.log.legal[0]).toMatchObject({ project: 'LEG', label: 'substantiate-review', summary: `Legal review: ${AVAIL}` });
    const body = JSON.stringify(t.log.legal[0].description);
    for (const s of [AVAIL, 'Contradicted by evidence', 'Please check by Monday.', 'ACME-1 Smart Export', 'Acme Notes launch copy (sample)']) expect(body).toContain(s);
    expect(t.f.byText(AVAIL)).toMatchObject({ state: 'with_legal', legalIssueKey: 'LEG-1' });
    expect(t.f.calls.events.some((e) => e.kind === 'sent_to_legal')).toBe(true);
  });
  it('needs a legal project, refuses a second send, a long note and a failed create (state unchanged)', async () => {
    const none = makeFlow({ legalProject: '' });
    await none.checked();
    expect(await flows.sendToLegal(none.ports, none.f.byText(AVAIL).id, '', actor)).toEqual({ ok: false, error: 'Choose a legal project in the ledger Settings tab first.' });

    const t = makeFlow();
    await t.checked();
    const id = t.f.byText(AVAIL).id;
    expect(await flows.sendToLegal(t.ports, id, 'x'.repeat(1001), actor)).toMatchObject({ ok: false });
    t.env.legalFails = true;
    expect(await flows.sendToLegal(t.ports, id, '', actor)).toMatchObject({ ok: false, error: expect.stringContaining("couldn't be created") });
    expect(t.f.byText(AVAIL).state).toBe('open');
    t.env.legalFails = false;
    await flows.sendToLegal(t.ports, id, '', actor);
    expect(await flows.sendToLegal(t.ports, id, '', actor)).toMatchObject({ ok: false, error: 'This claim is already with legal (LEG-1).' });
    expect(t.log.legal).toHaveLength(1);
  });
  it('hidden evidence stays hidden in the work item', async () => {
    const t = makeFlow();
    await t.checked();
    t.env.hiddenIssues.add('20001');
    await flows.sendToLegal(t.ports, t.f.byText(AVAIL).id, '', actor);
    const body = JSON.stringify(t.log.legal[0].description);
    expect(body).not.toContain('ACME-1');
    expect(body).toContain("Evidence in a project you can't view.");
  });
});
