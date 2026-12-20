# How Substantiate decides

A language model finds the factual claims in your copy. **Fixed rules decide the result**, by comparing each claim with
evidence in Jira, Confluence and the evidence register. The same claim and the same evidence always give the same result.

These rules are simplified summaries, written to flag wording for a person to look at. **They are not legal advice, and a
result is not a legal conclusion.** Legal makes the call.

## The six results

| Result | Group | What it means |
|---|---|---|
| Supported | Supported | Matches the evidence on file. It does not mean "cleared by legal" |
| Needs qualifier | Need attention | True only with a qualifier or a wording change |
| Stale evidence | Need attention | Evidence exists but is too old or out of date |
| Contradicted by evidence | Not supported | The evidence on file says otherwise |
| No evidence found | Not supported | Nothing on file supports this yet |
| Restricted wording (EU) | Not supported | This wording isn't allowed for EU consumers without specific proof |

Every result shows the evidence behind it, with its source and date. Missing evidence is never treated as support.

## The rules by kind of claim

### Availability: "available now", "now live", "generally available"

Evidence: a Jira work item or release with the feature's name.

| The evidence says | Result |
|---|---|
| No matching work item or release | No evidence found |
| The release has shipped | Supported |
| It shipped, the claim says "all plans" or "everyone", and a register note limits the scope | Needs qualifier |
| The release isn't out yet | Contradicted by evidence; the suggestion gives the planned month |
| No release is linked, and the work item is done | Supported |
| No release is linked, and the work item isn't done | Contradicted by evidence |

### Timing: "coming in February", "by Q1", "launching 12 March"

Evidence: the release date in Jira. The first row that fits wins. "Coming soon" is ignored because it can't be checked.

| The evidence says | Result |
|---|---|
| No date or period can be read from the claim, or the release has no date | No evidence found |
| It has already shipped | Stale evidence; say it is available now |
| The promised period has passed without a release | Contradicted by evidence |
| The release is planned for after the promised period | Contradicted by evidence |
| The planned date has passed without a release | Stale evidence |
| The release is planned for before or within the period | Supported |

A month, quarter or half-year without a year means the next one.

### Performance: "2× faster", "30% smaller", "tests show"

Evidence: a benchmark in the register.

| The evidence says | Result |
|---|---|
| No benchmark for this subject | No evidence found |
| The claim is a superlative ("fastest", "#1") | Needs qualifier |
| The copy claims more than was measured | Contradicted by evidence |
| The benchmark is older than 12 months, or ran on an older major version than the current release | Stale evidence |
| The copy says "tests show" and no link to the method is on file | Needs qualifier |
| None of these | Supported |

### Security standards: "SOC 2", "ISO 27001", "HIPAA"

Evidence: a report or certificate in the register.

| The evidence says | Result |
|---|---|
| Nothing on file for that standard | No evidence found |
| The latest one is past its valid-until date | Stale evidence |
| SOC 2, and the copy says "certified" or "certification" | Needs qualifier: SOC 2 is an audit report, not a certification |
| None of these | Supported, with a warning in the last 30 days |

### Customer numbers and ratings: "trusted by 500+ teams", "4.8 out of 5"

Evidence: a count or rating in the register. Teams, organisations and people are separate: a claim about users is never
compared with a count of teams.

| The evidence says | Result |
|---|---|
| No matching count | No evidence found |
| The copy claims more than the count | Contradicted by evidence; the suggestion rounds the real count down |
| The count is older than 90 days | Stale evidence |
| None of these | Supported |

### Environmental: "eco-friendly", "carbon neutral", "net zero by 2030"

The EU rows apply when the site's regions include the EU and its copy is aimed at consumers.

| The claim | Result |
|---|---|
| Carbon or climate neutral; nothing on file shows it isn't based on offsetting (EU) | Restricted wording (EU) |
| The same, with evidence marked "Not based on offsetting" | Needs qualifier: say what is neutral, how, and since when |
| A generic green word (EU) | Restricted wording (EU) |
| The same, with recognised excellent performance on file (not for "sustainable" or "responsible") | Needs qualifier: name the certified attribute |
| A generic green word, for US or business copy | Needs qualifier: name a specific, measurable benefit |
| A future target, without a plan | No evidence found |
| A future target, with a plan but no independent verification | Needs qualifier |
| A future target, with a plan and independent verification | Supported |

## What you can change in Settings

Regions (EU, US or both), whether copy is aimed at EU consumers, the age limits for benchmarks (12 months) and counts
(90 days), and how early to warn about expiry (30 days). The age limits are Substantiate's defaults, not legal limits.

## Suggested wording

It is filled into fixed sentences and uses only numbers, dates and names from the evidence. There is none for restricted
wording or when nothing is on file.

## Where the rules come from

Summarised in our own words. The more detailed notes given to the Rovo agent are in
[`skills/substantiation-rules/references`](../skills/substantiation-rules/references).

| Rule | Source |
|---|---|
| Have proof before you publish; "tests show" needs the proof it implies | [FTC Policy Statement Regarding Advertising Substantiation](https://www.ftc.gov/node/52431), 23 November 1984 |
| "Available now" must be true now; a footnote doesn't fix it | NAD's recommendation to Apple, [reported by MacTech](https://www.mactech.com/2025/04/22/nab-apple-should-discontinue-or-modify-its-availability-claims-for-certain-apple-intelligence-features), 22 April 2025 |
| Features marketed before they ship | [Loeb & Loeb](https://www.loeb.com/zh-hans/insights/passle/2026/05/when-ai-marketing-gets-ahead-of-ai-engineering), 28 May 2026 |
| Objective evidence for performance claims; NAD's focus on AI claims | [Katten in the National Law Review](https://natlawreview.com/article/nad-signals-increased-scrutiny-ai-advertising-claims), 23 February 2026 |
| Superlatives and comparisons need comparative evidence | [DLA Piper](https://www.dlapiper.com/insights/publications/2026/10/nad-ai-washing-cases), 12 October 2026 |
| EU green claims, from 27 September 2026 | [Directive (EU) 2024/825](https://eur-lex.europa.eu/eli/dir/2024/825/eng), adopted 28 February 2024; summaries by [CMS](https://cms.law/en/int/publication/greenwashing-directive-new-rules-and-practices-for-sustainable-communication) (13 March 2025), the [German Environment Agency](https://www.umweltbundesamt.de/en/topics/eu-adopts-new-rules-to-combat-greenwashing-in) (16 May 2024) and the [Irish government](https://www.enterprise.gov.ie/en/what-we-do/the-business-environment/empowering-consumers-for-the-green-transition/) |
| SOC 2 is a report, not a certification | [Drata](https://drata.com/learn/soc-2/certification-or-attestation), 17 April 2026; [Cloud Security Alliance](https://cloudsecurityalliance.org/articles/how-do-i-communicate-my-new-soc-2-report-soc-2-certified), 3 January 2024 |

Links last read 21 December 2026.
