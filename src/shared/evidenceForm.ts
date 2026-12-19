import type { NewEvidence } from '../data/evidence';
import { ledgerCopy } from '../copy/strings';
import { CLAIM_TYPES } from '../engine/types';
import type { ClaimType, EvidenceKind, RegisterEntry } from '../engine/types';
import { parseISO } from '../engine/dates';

// The Add / Edit evidence form (brief 11.5). Everything is a string as typed; validation is pure.

export const EVIDENCE_KINDS: EvidenceKind[] = ['certificate', 'metric', 'benchmark', 'note'];
export const EVIDENCE_FLAGS = ['recognised_excellence', 'not_offset_based', 'independent_verification', 'plan'] as const;

export interface EvidenceForm {
  kind: string;
  claimType: string;
  title: string;
  subject: string;
  standard: string;
  value: string;
  unit: string;
  versionTested: string;
  asOf: string;
  validUntil: string;
  flags: string[];
  details: string;
  link: string;
}
export const EMPTY_FORM: EvidenceForm = {
  kind: '', claimType: '', title: '', subject: '', standard: '', value: '', unit: '', versionTested: '', asOf: '', validUntil: '', flags: [], details: '', link: '',
};

export function formFromEntry(e: RegisterEntry & { confluencePageId?: string | null }): EvidenceForm {
  return {
    kind: e.kind,
    claimType: e.claimType,
    title: e.title,
    subject: e.subject ?? '',
    standard: e.standard ?? '',
    value: e.valueNum === null ? '' : String(e.valueNum),
    unit: e.valueUnit ?? '',
    versionTested: e.versionTested ?? '',
    asOf: e.asOf ?? '',
    validUntil: e.validUntil ?? '',
    flags: [...e.flags],
    details: e.valueText ?? '',
    link: e.sourceUrl ?? e.confluencePageId ?? '',
  };
}

/** A web link (the page id is picked out of a Confluence page URL) or a bare page id. Null when it is neither. */
export function parseLink(raw: string): { sourceUrl: string | null; confluencePageId: string | null } | null {
  const s = raw.trim();
  if (!s) return { sourceUrl: null, confluencePageId: null };
  if (/^\d{1,30}$/.test(s)) return { sourceUrl: null, confluencePageId: s };
  if (!/^https?:\/\/\S+$/i.test(s) || s.length > 1024) return null;
  return { sourceUrl: s, confluencePageId: /\/wiki\/spaces\/[^/]+\/pages\/(\d+)/.exec(s)?.[1] ?? null };
}

export type EvidenceValidation = { ok: true; value: NewEvidence } | { ok: false; errors: Partial<Record<keyof EvidenceForm, string>> };

export function validateEvidence(f: Partial<EvidenceForm>): EvidenceValidation {
  const errors: Partial<Record<keyof EvidenceForm, string>> = {};
  const L = ledgerCopy.fields;
  const E = ledgerCopy.errors;
  const get = (k: keyof EvidenceForm): string => (typeof f[k] === 'string' ? (f[k] as string).trim() : '');
  const short = (k: keyof EvidenceForm, label: string, max: number): string | null => {
    const v = get(k);
    if (v.length > max) errors[k] = E.tooLong(label, max);
    return v || null;
  };

  const kind = get('kind') as EvidenceKind;
  if (!EVIDENCE_KINDS.includes(kind)) errors.kind = E.choose(L.kind.toLowerCase());
  const claimType = get('claimType') as ClaimType;
  if (!CLAIM_TYPES.includes(claimType)) errors.claimType = E.choose(L.claimType.toLowerCase());
  const title = short('title', L.title, 255);
  if (!title) errors.title = E.required(L.title);
  const subject = short('subject', L.subject, 255);
  const standard = short('standard', L.standard, 40);
  const unit = short('unit', L.unit, 40);
  const versionTested = short('versionTested', L.versionTested, 40);
  const valueText = short('details', L.details, 2000);

  const rawValue = get('value').replace(/,/g, '');
  const valueNum = rawValue ? Number(rawValue) : null;
  if (rawValue && !Number.isFinite(valueNum)) errors.value = E.number;
  if ((kind === 'metric' || kind === 'benchmark') && !rawValue) errors.value = E.required(L.value);
  if (kind === 'metric' && !unit) errors.unit = E.required(L.unit);
  if (kind === 'certificate' && !standard) errors.standard = E.required(L.standard);

  const date = (k: 'asOf' | 'validUntil'): string | null => {
    const v = get(k);
    if (!v) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || !parseISO(v)) errors[k] = E.date;
    return v;
  };
  const asOf = date('asOf');
  const validUntil = date('validUntil');

  const flags = (Array.isArray(f.flags) ? f.flags : []).filter((x) => (EVIDENCE_FLAGS as readonly string[]).includes(x));
  const link = parseLink(get('link'));
  if (!link) errors.link = E.link;

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      kind, claimType, title: title!, subject, standard, valueNum, valueUnit: unit, valueText, versionTested, asOf, validUntil, flags,
      sourceUrl: link!.sourceUrl, confluencePageId: link!.confluencePageId,
    },
  };
}
