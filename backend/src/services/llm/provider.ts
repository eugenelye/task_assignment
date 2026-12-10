// This interface defines the "contract" that every LLM provider must follow.
// Any class that implements this interface must have an inferSkills method
// with exactly this signature.
//
// This means the rest of the code never imports GeminiProvider or MockLLMProvider
// directly — it only ever talks to this interface. Swapping providers is then
// just a one-line change in index.ts.

export interface LLMProvider {
  /**
   * Given a task title and the list of valid skill names,
   * returns the subset of skills the task requires.
   *
   * @param title           - the task title (e.g. "Build a responsive homepage")
   * @param availableSkills - the full list of skill names from the DB (e.g. ["Frontend", "Backend"])
   * @returns               - the skills this task needs (e.g. ["Frontend"])
   */
  inferSkills(title: string, availableSkills: string[]): Promise<string[]>;
}
