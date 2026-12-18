// Regex detectors (brief 9.1). All patterns are case-insensitive. Build fresh instances with
// `re()` so lastIndex state is never shared.
import { MONTH_RE_SRC } from './periods';

export const re = (src: string, flags = 'gi'): RegExp => new RegExp(src, flags);

const NUM = '\\d+(?:\\.\\d+)?';
const COMPARATIVE = 'faster|quicker|more|less|fewer|better|smaller|cheaper';

export const AVAILABILITY = re(
  '\\b(?:available now|now available|now live|is (?:now )?live|out now|launch(?:ed|es) today|generally available|now in GA|you can now|is here)\\b',
);

const PERIOD_AFTER_PREP = `(?:(?:${MONTH_RE_SRC})(?:\\s+\\d{1,2}(?!\\d)(?:st|nd|rd|th)?)?(?:,?\\s*\\d{4})?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:${MONTH_RE_SRC})(?:,?\\s+\\d{4})?|Q[1-4](?:\\s*\\d{4})?|H[12](?:\\s*\\d{4})?|20\\d{2}(?:-\\d{2}-\\d{2})?|(?:month|quarter|year)\\b)`;
export const TIMING = re(
  `\\b(?:coming|launching|arriving|available|ships?|shipping|rolling out)\\b[^.!?\\n]{0,40}?\\b(?:in|by|this|next|from|on)\\s+${PERIOD_AFTER_PREP}`,
);

export const PERF_RATIO = re(`(?<![\\w.])(${NUM})\\s*(x|×|times)\\s+(?:${COMPARATIVE})\\b`);
export const PERF_PERCENT = re(`(?<![\\w.])(${NUM})\\s*%\\s+(?:${COMPARATIVE})\\b`);
export const PERF_SUPERLATIVE = re('\\b(?:fastest|quickest|most accurate|lowest latency|number one)\\b|#1');
export const PERF_ESTABLISHMENT = re('\\b(?:tests?|studies|benchmarks?|data)\\s+(?:show|prove|confirm)s?\\b');

export const STANDARDS: Array<{ name: string; re: RegExp }> = [
  { name: 'SOC 2', re: re('\\bSOC ?2(?:\\s+Type\\s+(?:II|I|1|2))?\\b') },
  { name: 'ISO 27001', re: re('\\bISO[ /]?(?:IEC )?27001\\b') },
  { name: 'ISO 27701', re: re('\\bISO[ /]?(?:IEC )?27701\\b') },
  { name: 'HIPAA', re: re('\\bHIPAA\\b') },
  { name: 'GDPR', re: re('\\bGDPR\\b') },
  { name: 'PCI DSS', re: re('\\bPCI[ -]?DSS\\b') },
  { name: 'FedRAMP', re: re('\\bFedRAMP\\b') },
  { name: 'HITRUST', re: re('\\bHITRUST\\b') },
  { name: 'CSA STAR', re: re('\\bCSA STAR\\b') },
  { name: 'Cyber Essentials', re: re('\\bCyber Essentials\\b') },
];
export const SECURITY_KEYWORD = re('\\b(?:certified|certification|compliant|audited|accredited|attested|report)\\b');
export const CERTIFIED = re('\\b(?:certified|certification)\\b');

const COUNT_UNITS = 'teams|workspaces|customers|companies|businesses|organizations|organisations|brands|users|developers|people|members';
export const SOCIAL_COUNT = re(
  `\\b(?:trusted by|used by|loved by|chosen by|join|over|more than)\\s+(\\d[\\d,]*(?:\\.\\d+)?\\s?[km]?\\+?)\\s*(${COUNT_UNITS})\\b`,
);
export const SOCIAL_RATING = re(`(?<![\\w.])(\\d(?:\\.\\d)?)\\s*(?:\\/\\s*5|out of 5|stars?)\\b`);
export const COUNT_UNIT_WORDS = COUNT_UNITS.split('|');

export const ENV_NEUTRALITY = re(
  '\\b(?:carbon|climate|CO2|CO₂)[- ]neutral(?:ity)?\\b|\\bnet[- ]zero\\b|\\bcarbon[- ]negative\\b|\\bclimate[- ]positive\\b|\\bcarbon[- ]free\\b|\\bzero[- ]emissions\\b',
);
export const ENV_GENERIC = re(
  '\\b(?:eco-friendly|environmentally friendly|green|sustainable|responsible|planet-friendly|climate-friendly|earth-friendly|ecological|eco|natural|biodegradable|energy-efficient|good for the planet)\\b',
);
export const ENV_BY_YEAR = re('\\bby\\s+20\\d{2}\\b');
export const AMBIGUOUS_GENERIC = new Set(['green', 'natural', 'responsible']);

export const UNIVERSAL_SCOPE = re(
  '\\ball (?:plans|workspaces|users|customers|editions|tiers|teams)\\b|\\bevery (?:workspace|plan|user|customer|team|edition|tier)\\b|\\beveryone\\b|\\bany plan\\b',
);
