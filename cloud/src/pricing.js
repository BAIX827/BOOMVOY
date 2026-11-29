// What one chat-completions call costs, in US$. Only these models go through, so a call can never use a model
// with no price. Per million tokens: input, cached input, output.
export const CHAT_PRICES = {
  'gpt-4o-mini': [0.15, 0.075, 0.6],
  'gpt-4.1-mini': [0.4, 0.1, 1.6],
  'gpt-5.6-luna': [0.2, 0.02, 1.2],
};
const known = model => {
  const m = String(model || '');
  return Object.keys(CHAT_PRICES).find(name => m === name || new RegExp(`^${name.replace(/[.]/g, '\\.')}-\\d{4}-\\d{2}-\\d{2}$`).test(m)) || null;
};
export const modelAllowed = model => Boolean(known(model));
/** Cost of one chat completion from its `usage`. */
export function chatCost(model, usage) {
  const name = known(model);
  if (!name || !usage) return 0;
  const [inP, cachedP, outP] = CHAT_PRICES[name];
  const input = Number(usage.prompt_tokens) || 0;
  const cached = Math.min(input, Number(usage.prompt_tokens_details?.cached_tokens) || 0);
  const out = Number(usage.completion_tokens) || 0;
  return ((input - cached) * inP + cached * cachedP + out * outP) / 1e6;
}
