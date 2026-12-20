import { describe, expect, it } from 'vitest';
import { BATCH_SIZE, refsForEvent, sweepJobs } from '../src/shared/tripwire';
import type { JiraEvent } from '../src/shared/tripwire';

const issue = (items: NonNullable<NonNullable<JiraEvent['changelog']>['items']>, over: Partial<JiraEvent> = {}): JiraEvent => ({
  eventType: 'avi:jira:updated:issue',
  issue: { id: '20001', fields: {} },
  changelog: { items },
  ...over,
});

describe('which Jira events wake the tripwires (brief 7.3 flow 2)', () => {
  it('a fix-version move gives the work item and both versions', () => {
    const refs = refsForEvent(issue([{ field: 'Fix Version', fieldId: 'fixVersions', from: '10041', to: null }, { field: 'Fix Version', fieldId: 'fixVersions', from: null, to: '10042' }]));
    expect(refs).toEqual([{ kind: 'jira_issue', id: '20001' }, { kind: 'jira_version', id: '10041' }, { kind: 'jira_version', id: '10042' }]);
  });

  it.each([
    ['status', 'status'],
    ['resolution', 'resolution'],
    ['duedate', 'duedate'],
  ])('a %s change gives the work item', (field, fieldId) => {
    expect(refsForEvent(issue([{ field, fieldId, from: '1', to: '2' }]))).toEqual([{ kind: 'jira_issue', id: '20001' }]);
  });

  it('ignores other fields, legal review items, the app’s own changes and empty events', () => {
    expect(refsForEvent(issue([{ field: 'description', fieldId: 'description' }, { field: 'summary', fieldId: 'summary' }]))).toEqual([]);
    const status = [{ field: 'status', fieldId: 'status', from: '1', to: '2' }];
    expect(refsForEvent(issue(status, { issue: { id: '9', fields: { labels: ['substantiate-review'] } } }))).toEqual([]);
    expect(refsForEvent(issue(status, { selfGenerated: true }))).toEqual([]);
    expect(refsForEvent({ eventType: 'avi:jira:updated:issue' })).toEqual([]);
  });

  it.each(['avi:jira:released:version', 'avi:jira:unreleased:version', 'avi:jira:updated:version'])('%s gives the version', (eventType) => {
    expect(refsForEvent({ eventType, version: { id: '10041' } })).toEqual([{ kind: 'jira_version', id: '10041' }]);
  });

  it('ignores other version events and self-generated ones', () => {
    expect(refsForEvent({ eventType: 'avi:jira:created:version', version: { id: '1' } })).toEqual([]);
    expect(refsForEvent({ eventType: 'avi:jira:released:version', version: { id: '1' }, selfGenerated: true })).toEqual([]);
  });
});

describe('sweep jobs (scheduled and Run tripwires now)', () => {
  it('batches claims and always ends with the held-back comments', () => {
    const ids = Array.from({ length: BATCH_SIZE * 2 + 1 }, (_, i) => `c${i}`);
    const jobs = sweepJobs(ids, 'scheduled');
    expect(jobs.map((j) => (j.kind === 'claims' ? j.claimIds.length : j.kind))).toEqual([BATCH_SIZE, BATCH_SIZE, 1, 'notices']);
    expect(sweepJobs([], 'manual', 'u1')).toEqual([{ kind: 'notices' }]);
  });
});
