import { settingsCopy } from '../copy/strings';
import type { Policy } from '../engine/types';

// Settings (brief 8). Stored as strings in the `settings` table; this is the typed view and its validation.

export interface Settings {
  regions: string[];
  euConsumerFacing: boolean;
  benchmarkMaxAgeMonths: number;
  metricMaxAgeDays: number;
  certWarningDays: number;
  evidenceProjects: string[];
  legalProjectKey: string | null;
  dailyCheckCap: number;
  maxPageChars: number;
  maxTextChars: number;
  llmModel: string;
  /** Used in suggested wording such as "{company} has a SOC 2 report". Empty: taken from the claim's sentence. */
  companyName: string;
}

export const SETTING_DEFAULTS: Record<string, string> = {
  regions: 'EU,US',
  eu_consumer_facing: 'true',
  benchmark_max_age_months: '12',
  metric_max_age_days: '90',
  cert_warning_days: '30',
  evidence_projects: '',
  legal_project_key: '',
  daily_check_cap: '200',
  max_page_chars: '20000',
  max_text_chars: '3000',
  llm_model: 'claude-haiku-5-5',
  company_name: '',
};

const REGIONS = ['EU', 'US'];
const KEY_RE = /^[A-Z][A-Z0-9_]{1,19}$/;

function int(raw: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number(raw);
  return raw !== undefined && raw.trim() !== '' && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}
const list = (s: string | undefined): string[] => (s ?? '').split(',').map((x) => x.trim()).filter(Boolean);

export function parseSettings(rows: Record<string, string | undefined>): Settings {
  const get = (k: string): string | undefined => rows[k] ?? SETTING_DEFAULTS[k];
  const regions = list(get('regions')).map((r) => r.toUpperCase()).filter((r) => REGIONS.includes(r));
  const legal = (get('legal_project_key') ?? '').trim();
  return {
    regions: regions.length ? regions : list(SETTING_DEFAULTS.regions),
    euConsumerFacing: (get('eu_consumer_facing') ?? 'true') !== 'false',
    benchmarkMaxAgeMonths: int(get('benchmark_max_age_months'), 12, 1, 120),
    metricMaxAgeDays: int(get('metric_max_age_days'), 90, 1, 3650),
    certWarningDays: int(get('cert_warning_days'), 30, 0, 365),
    evidenceProjects: list(get('evidence_projects')).map((k) => k.toUpperCase()).filter((k) => KEY_RE.test(k)),
    legalProjectKey: KEY_RE.test(legal.toUpperCase()) ? legal.toUpperCase() : null,
    dailyCheckCap: int(get('daily_check_cap'), 200, 0, 100000),
    maxPageChars: int(get('max_page_chars'), 20000, 1000, 100000),
    maxTextChars: int(get('max_text_chars'), 3000, 100, 3000),
    llmModel: (get('llm_model') ?? '').trim() || SETTING_DEFAULTS.llm_model,
    companyName: (get('company_name') ?? '').trim().slice(0, 80),
  };
}

export function policyOf(s: Settings): Policy {
  return { benchmarkMaxAgeMonths: s.benchmarkMaxAgeMonths, metricMaxAgeDays: s.metricMaxAgeDays, certWarningDays: s.certWarningDays };
}

export type SettingsValidation = { ok: true; rows: Record<string, string> } | { ok: false; errors: Record<string, string> };

/** Validates a form submission (all values as typed) and returns the rows to store. */
export function validateSettings(input: Partial<Record<keyof Settings, unknown>>): SettingsValidation {
  const errors: Record<string, string> = {};
  const rows: Record<string, string> = {};
  const L = settingsCopy.labels;

  const regions = Array.isArray(input.regions) ? (input.regions as unknown[]).map(String) : list(String(input.regions ?? ''));
  const rs = regions.map((r) => r.trim().toUpperCase()).filter(Boolean);
  if (!rs.length || rs.some((r) => !REGIONS.includes(r))) errors.regions = settingsCopy.errors.regions;
  else rows.regions = Array.from(new Set(rs)).join(',');

  rows.eu_consumer_facing = input.euConsumerFacing === false || input.euConsumerFacing === 'false' ? 'false' : 'true';

  const num = (key: keyof Settings, col: string, label: string, min: number, max: number) => {
    const raw = String(input[key] ?? '').trim();
    const n = Number(raw);
    if (!raw || !Number.isInteger(n) || n < min || n > max) errors[key] = settingsCopy.errors.int(label, min, max);
    else rows[col] = String(n);
  };
  num('benchmarkMaxAgeMonths', 'benchmark_max_age_months', L.benchmarkMaxAgeMonths, 1, 120);
  num('metricMaxAgeDays', 'metric_max_age_days', L.metricMaxAgeDays, 1, 3650);
  num('certWarningDays', 'cert_warning_days', L.certWarningDays, 0, 365);
  num('dailyCheckCap', 'daily_check_cap', L.dailyCheckCap, 0, 100000);
  num('maxPageChars', 'max_page_chars', L.maxPageChars, 1000, 100000);
  num('maxTextChars', 'max_text_chars', L.maxTextChars, 100, 3000);

  const projects = Array.isArray(input.evidenceProjects) ? (input.evidenceProjects as unknown[]).map(String) : list(String(input.evidenceProjects ?? ''));
  const keys = projects.map((k) => k.trim().toUpperCase()).filter(Boolean);
  if (keys.some((k) => !KEY_RE.test(k))) errors.evidenceProjects = settingsCopy.errors.projects;
  else rows.evidence_projects = Array.from(new Set(keys)).join(',');

  const legal = String(input.legalProjectKey ?? '').trim().toUpperCase();
  if (legal && !KEY_RE.test(legal)) errors.legalProjectKey = settingsCopy.errors.legalProject;
  else rows.legal_project_key = legal;

  const model = String(input.llmModel ?? '').trim();
  if (!model || model.length > 60) errors.llmModel = settingsCopy.errors.model;
  else rows.llm_model = model;

  const company = String(input.companyName ?? '').trim();
  if (company.length > 80) errors.companyName = settingsCopy.errors.company;
  else rows.company_name = company;

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, rows };
}

/** The effective settings as stored rows (the inverse of parseSettings), for comparing before and after a change. */
export function settingsToRows(s: Settings): Record<string, string> {
  return {
    regions: s.regions.join(','),
    eu_consumer_facing: String(s.euConsumerFacing),
    benchmark_max_age_months: String(s.benchmarkMaxAgeMonths),
    metric_max_age_days: String(s.metricMaxAgeDays),
    cert_warning_days: String(s.certWarningDays),
    evidence_projects: s.evidenceProjects.join(','),
    legal_project_key: s.legalProjectKey ?? '',
    daily_check_cap: String(s.dailyCheckCap),
    max_page_chars: String(s.maxPageChars),
    max_text_chars: String(s.maxTextChars),
    llm_model: s.llmModel,
    company_name: s.companyName,
  };
}

export interface SettingChange {
  key: string;
  from: string;
  to: string;
}
const LIST_KEYS = new Set(['regions', 'evidence_projects']);

/** The keys whose value differs, in the order of the defaults. A different order of a list is not a change. */
export function diffSettings(before: Record<string, string>, after: Record<string, string>): SettingChange[] {
  const same = (key: string, a: string, b: string) => (LIST_KEYS.has(key) ? list(a).sort().join() === list(b).sort().join() : a === b);
  return Object.keys(SETTING_DEFAULTS)
    .filter((k) => k in after && !same(k, before[k] ?? '', after[k]))
    .map((k) => ({ key: k, from: before[k] ?? '', to: after[k] }));
}
