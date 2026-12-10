import type { LLMProvider } from './provider';
import { GeminiProvider } from './gemini';
import { MockLLMProvider } from './mock';

// Decide which LLM provider to use based on the environment.
// This runs once when the server starts.
function createProvider(): LLMProvider {
  // In tests: always use the mock — no real API calls, no key needed
  if (process.env.NODE_ENV === 'test') {
    return new MockLLMProvider();
  }

  // In production/development: use Gemini if an API key is configured
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    return new GeminiProvider(apiKey);
  }

  // No API key set — fall back to mock and warn the developer
  console.warn(
    '[LLM] GEMINI_API_KEY is not set. Skill inference will use the mock provider.',
  );
  return new MockLLMProvider();
}

// Export a single shared instance — created once, used everywhere
export const llmProvider: LLMProvider = createProvider();
