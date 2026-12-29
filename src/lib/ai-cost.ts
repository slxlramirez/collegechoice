// What a model call costs, for the per-family caps. $ per million tokens = millionths of a dollar
// per token: [input, output, cache read].
export const PRICES: Record<string, [number, number, number]> = {
  "claude-opus-5-6": [4, 20, 0.2],
  "claude-sonnet-5-6": [2, 10, 0.1],
  "claude-haiku-5-5": [0.1, 0.5, 0.01],
};
export const SEARCH_MICROS = 10_000; // $10 per 1,000 web searches
