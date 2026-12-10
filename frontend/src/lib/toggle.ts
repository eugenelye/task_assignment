// Add the id if missing, remove it if present → a NEW array (React state must be
// replaced, never changed in place: React compares the old and new array by reference).
// Used for the skill toggles on both pages.
export function toggleId(ids: number[], id: number): number[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}
