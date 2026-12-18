import { chat } from '@forge/llm';
import { REPORT_CLAIMS_TOOL, buildSystemPrompt } from '../engine/extract';

export { REPORT_CLAIMS_TOOL };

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
      { role: 'system', content: [{ type: 'text', text: buildSystemPrompt(today) }] },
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
