// Evidence pools for the three golden states (brief 20, test date 2026-12-20).
import type { JiraItem, JiraVersion, RegisterEntry } from '../../src/engine/types';

export type State = 'initial' | 'moved' | 'released';
export const TODAY = '2026-12-20';

const v41: JiraVersion = { id: '10040', name: 'Acme 4.1', projectKey: 'ACME', released: true, releaseDate: '2026-11-30' };
const v42: JiraVersion = { id: '10041', name: 'Acme 4.2', projectKey: 'ACME', released: false, releaseDate: '2027-02-12' };
const v43: JiraVersion = { id: '10042', name: 'Acme 4.3', projectKey: 'ACME', released: false, releaseDate: '2027-03-12' };

export const register: RegisterEntry[] = [
  {
    id: 'ev-soc2', kind: 'certificate', claimType: 'security', title: 'SOC 2 Type II report', subject: null, standard: 'SOC 2',
    valueNum: null, valueUnit: null, valueText: null, versionTested: null, asOf: null, validUntil: '2027-07-08', flags: [], sourceUrl: null,
  },
  {
    id: 'ev-teams', kind: 'metric', claimType: 'social_proof', title: 'Active customer teams', subject: null, standard: null,
    valueNum: 412, valueUnit: 'teams', valueText: null, versionTested: null, asOf: '2026-12-10', validUntil: null, flags: [], sourceUrl: null,
  },
  {
    id: 'ev-bench', kind: 'benchmark', claimType: 'performance', title: 'Export speed benchmark', subject: 'export speed', standard: null,
    valueNum: 2.1, valueUnit: 'x', valueText: 'than v3.6', versionTested: '3.8', asOf: '2025-10-20', validUntil: null, flags: [],
    sourceUrl: 'https://one-atlas-kslt.atlassian.net/wiki/spaces/SAMPLE/pages/1',
  },
  {
    id: 'ev-renew', kind: 'note', claimType: 'environmental', title: 'Renewable electricity', subject: null, standard: null,
    valueNum: null, valueUnit: null, valueText: 'Our EU data centres run on 100% renewable electricity (2026 audit)', versionTested: null,
    asOf: '2026-07-20', validUntil: null, flags: [], sourceUrl: null,
  },
];

export function acmeState(state: State): { items: JiraItem[]; versions: JiraVersion[]; register: RegisterEntry[] } {
  const smart: JiraItem = {
    id: '20001', key: 'ACME-1', summary: 'Smart Export', issueType: 'Epic', projectKey: 'ACME',
    statusName: 'In Progress', statusCategory: 'indeterminate', resolutionDate: null, fixVersionIds: ['10041'],
  };
  const audit: JiraItem = {
    id: '20002', key: 'ACME-2', summary: 'Audit Log', issueType: 'Epic', projectKey: 'ACME',
    statusName: 'Done', statusCategory: 'done', resolutionDate: '2026-11-30', fixVersionIds: ['10040'],
  };
  if (state === 'initial') return { items: [smart, audit], versions: [v41, v42, v43], register };
  if (state === 'moved') return { items: [{ ...smart, fixVersionIds: ['10042'] }, audit], versions: [v41, v42, v43], register };
  return {
    items: [{ ...smart, fixVersionIds: ['10042'], statusName: 'Done', statusCategory: 'done', resolutionDate: '2026-12-19' }, audit],
    versions: [v41, v42, { ...v43, released: true, releaseDate: '2026-12-19' }],
    register,
  };
}
