import type { LLMProvider } from './provider';

// A deterministic mock used in tests.
// Uses simple keyword matching instead of a real AI call —
// no network requests, no API key needed, always fast.
//
// "Deterministic" means: the same input always produces the same output.
// This is important for tests — you do not want a test to pass sometimes
// and fail other times depending on what the AI returns.

// Keyword patterns.
// \b is a "word boundary": it matches the edge between a letter and a non-letter
// (space, punctuation, start/end of string). Wrapping the list in \b(...)s?\b means
// a keyword only matches as a WHOLE word (optionally plural), never inside another word.
//   Without \b: "build" contains "ui"  → wrongly Frontend
//               "login" contains "log" → wrongly Backend
//   With \b:    "build" and "login" no longer match; "ui", "logs", "page" still do.
// (?:...) is a non-capturing group — it groups the alternatives without saving a match.
// front[- ]?end matches "frontend", "front-end" and "front end".
const FRONTEND_PATTERN =
  /\b(?:ui|frontend|front[- ]?end|page|homepage|view|component|style|css|design|layout|button|form|responsive|picture|image)s?\b/;

const BACKEND_PATTERN =
  /\b(?:api|backend|back[- ]?end|server|database|db|endpoint|auth|authentication|log|migration|query|queries|data|storage|upload|account)s?\b/;

export class MockLLMProvider implements LLMProvider {
  async inferSkills(title: string, availableSkills: string[]): Promise<string[]> {
    const t = title.toLowerCase();

    // Check for frontend-related keywords in the title
    const hasFrontend = availableSkills.includes('Frontend') && FRONTEND_PATTERN.test(t);

    // Check for backend-related keywords in the title
    const hasBackend = availableSkills.includes('Backend') && BACKEND_PATTERN.test(t);

    const result: string[] = [];
    if (hasFrontend) result.push('Frontend');
    if (hasBackend)  result.push('Backend');

    // Fallback: if no keywords matched, return all available skills
    // so tests never get stuck with an empty skills array
    if (result.length === 0) return availableSkills;

    return result;
  }
}
