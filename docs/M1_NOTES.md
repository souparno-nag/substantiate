# Notes from the M0 spikes, for M1

- **Numbers and units come from code.** Parse numbers and units from `claim_text` in the engine. The LLM returned the unit "x speed improvement" for a "2x faster" claim, so its `numbers` field is not reliable enough to feed a verifier.
- **Don't trust LLM subjects for `social_proof` and `security`.** Derive them in code: security by `standard`, social proof by unit family (§10.3 step 4).
- **Teamwork Graph owner ids** come back as ARIs of the form `ari:cloud:identity::user/<accountId>`. Strip the prefix to get the account id before storing in `checks.owner_ids` or using in a mention.
- **LLM tool-call `arguments`:** the SDK types them as an object, the brief says JSON string. `src/atlassian/llm.ts` accepts both.
- **`followUpPrompt`** is dropped from the agent (decision log, 18 Dec): it makes `forge lint` fail with "Agent not allowed".

## For M6

- **Duplicate tool in Rovo Studio:** "Check claims in text" appears twice under Create agent → Tools (spike 5, 18 Dec). Investigate in M6. Possible causes to check: the action being listed both as an `action` and through `rovo:mcp`, or a stale earlier deployment.
