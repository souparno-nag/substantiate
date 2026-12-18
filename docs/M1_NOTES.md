# Notes from the M0 spikes, for M1

- **Numbers and units come from code.** Parse numbers and units from `claim_text` in the engine. The LLM returned the unit "x speed improvement" for a "2x faster" claim, so its `numbers` field is not reliable enough to feed a verifier.
- **Don't trust LLM subjects for `social_proof` and `security`.** Derive them in code: security by `standard`, social proof by unit family (§10.3 step 4).
- **Teamwork Graph owner ids** come back as ARIs of the form `ari:cloud:identity::user/<accountId>`. Strip the prefix to get the account id before storing in `checks.owner_ids` or using in a mention.
- **LLM tool-call `arguments`:** the SDK types them as an object, the brief says JSON string. `src/atlassian/llm.ts` accepts both.
- **`followUpPrompt`** is dropped from the agent (decision log, 18 Dec): it makes `forge lint` fail with "Agent not allowed".

## For M6

- **Duplicate tool in Rovo Studio:** "Check claims in text" appears twice under Create agent → Tools (spike 5, 18 Dec). Investigate in M6. Possible causes to check: the action being listed both as an `action` and through `rovo:mcp`, or a stale earlier deployment.

## Decisions made in M1 (engine)

- **Social proof unit families** are teams / organisations / people / rating (brief 9.4 rule 1, decided 18 Dec).
- **Property 2 (timing)** holds for planned releases (date on or after today) only; rule 6 stays (§16, §24).
- **Property 7 (rewrites)** is tested as: every number in a rewrite comes from the evidence bundle, and the replaced social-proof number is `niceFloor(measured)`, which is at most the measured value.
- **LLM environmental claims with `env_kind` `specific` or `none` are dropped**, because §9.4 has no rule for them.
- **Performance uses the Jira item's project** for the current-version rule and binds the Jira item and the benchmark together (the brief's "stop at the first binding" would otherwise leave "Exports" without its benchmark).
- **`tests/fixtures/llm-spike2.json` is the real spike 2 output** (supplied 18 Dec). Note: the real model gave the subject "Smart Export" to the social-proof, performance and security claims. The engine ignores it for social proof and security, but a performance claim keeps it (it appears in the text), and "Smart Export" vs the benchmark subject "export speed" is Jaccard 1/3, below 0.5, so such a claim would bind no benchmark. Worth revisiting in M2 (prefer the code's subject when the claim text names none).

## For M2 (UI copy)

- **"Sample loaded" appears twice** in the Load sample result: once as the `SectionMessage` title and again as its body (`sampleCopy.doneTitle` is used for both in `src/frontend/LoadSample.tsx`; the error and removal messages repeat in the same way). Give the body its own text (for example a one-line summary with the counts) or drop the body, and add the string to `src/copy/strings.ts`.
