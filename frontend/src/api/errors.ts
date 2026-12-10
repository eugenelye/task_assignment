import axios from 'axios';

// Turns any failed request into ONE readable sentence for the UI.
// The backend sends errors as { error: string } or, for Zod validation,
// { error: [{ message, path }, …] } (see backend src/lib/http.ts).
export function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    // No response at all → backend down, proxy problem, or timeout.
    // 502/503/504 = the proxy (nginx in Docker) answered but couldn't reach the
    // backend; its error page is HTML, not our { error } JSON → same message.
    if (!err.response || [502, 503, 504].includes(err.response.status)) {
      return "Can't reach the server. Check that the backend is running.";
    }

    const body = err.response.data as { error?: unknown } | undefined;
    if (typeof body?.error === 'string') return body.error;
    if (Array.isArray(body?.error)) {
      return body.error.map((issue: { message?: string }) => issue.message).join(' · ');
    }
    return `Request failed (${err.response.status}).`;
  }
  return 'Something went wrong. Please try again.';
}
