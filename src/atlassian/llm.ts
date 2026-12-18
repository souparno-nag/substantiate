import { chat } from '@forge/llm';

export const REPORT_CLAIMS_TOOL = {
  type: 'function' as const,
  function: {
    name: 'report_claims',
    description: 'Report every checkable factual claim found in the text.',
    parameters: {
      type: 'object',
      properties: {
        claims: {
          type: 'array',
          maxItems: 40,
          items: {
            type: 'object',
            properties: {
              claim_text: { type: 'string', description: 'Exact substring of the input that states the claim, 3-200 characters, copied character for character.' },
              type: { type: 'string', enum: ['availability', 'timing', 'performance', 'security', 'social_proof', 'environmental'] },
              subject: { type: 'string', description: 'Feature, product or company the claim is about, as written. Empty if none.' },
              numbers: { type: 'array', items: { type: 'object', properties: { value: { type: 'number' }, unit: { type: 'string' } }, required: ['value', 'unit'] } },
              period_start: { type: 'string', description: 'ISO date for timing claims, else empty.' },
              period_end: { type: 'string', description: 'ISO date for timing claims, else empty.' },
              universal_scope: { type: 'boolean' },
              establishment: { type: 'boolean', description: 'True if the claim cites tests, studies or data.' },
              standard: { type: 'string', description: 'For security claims: SOC 2, ISO 27001, HIPAA, GDPR, PCI DSS, FedRAMP. Else empty.' },
              env_kind: { type: 'string', enum: ['generic', 'neutrality', 'future_target', 'specific', 'none'] },
              confidence: { type: 'number', minimum: 0, maximum: 1 },
            },
            required: ['claim_text', 'type', 'confidence'],
          },
        },
      },
      required: ['claims'],
    },
  },
};

const SYSTEM =
  "You find checkable factual claims in marketing copy. Today is {today}. Report only these types: availability (something is available now), timing (it will be available by a date or period), performance (measurable speed, size, cost or a comparison, including 'tests show'), security (a security or privacy standard such as SOC 2 or ISO 27001), social_proof (counts of customers, users or teams; ratings), environmental (environmental or climate claims). Ignore opinions and vague praise. Copy claim_text exactly from the input. Resolve relative periods using today's date. Use only subjects that appear in the text. If unsure, give confidence below 0.5. Call report_claims once.";

export interface SpikeChatResult {
  parsed: unknown;
  usage: { input_tokens?: number; output_tokens?: number } | undefined;
  model: string;
}

/** Spike 2. No temperature/top_p (Haiku 5.5 rejects them). Token counts are returned, never page text logged. */
export async function reportClaimsSpike(text: string, today: string, model = 'claude-haiku-5-5'): Promise<SpikeChatResult> {
  const res = await chat({
    model,
    max_completion_tokens: 2000,
    messages: [
      { role: 'system', content: [{ type: 'text', text: SYSTEM.replace('{today}', today) }] },
      { role: 'user', content: [{ type: 'text', text }] },
    ],
    tools: [REPORT_CLAIMS_TOOL],
    tool_choice: { type: 'function', function: { name: 'report_claims' } },
  });
  const call = res.choices[0]?.message.tool_calls?.[0];
  if (!call) throw new Error('No tool call returned');
  // The SDK types arguments as object, the brief says JSON string: accept both.
  const args: unknown = call.function.arguments;
  const parsed = typeof args === 'string' ? JSON.parse(args) : args;
  return { parsed, usage: res.usage, model };
}
