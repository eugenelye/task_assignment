import { useEffect } from 'react';
import { Link, useRouteError } from 'react-router';

// Shown when a page CRASHES while rendering (a bug, or data in an unexpected shape).
// Without it, React Router shows its built-in screen: "Unexpected Application Error!"
// plus the stack trace — unstyled, revealing internals, with no way back.
//
// Used twice in router.tsx:
//  - around the pages → a crashing page shows this INSIDE the frame (header stays)
//  - on the root route → if the frame (Layout) itself crashes, this is the whole screen
export default function RouteErrorPage() {
  // The error that was thrown. React Router catches it and hands it to us here.
  const error = useRouteError();

  // Logging is a "side effect": it talks to something outside React (the browser
  // console). Side effects belong in useEffect, which runs AFTER the screen is drawn,
  // not in the render itself (render must only compute what to show, and React may
  // render more than once — StrictMode does it twice on purpose).
  // [error] = run again only if a different error arrives.
  useEffect(() => {
    console.error('[App] A page crashed while rendering:', error);
  }, [error]);

  return (
    <div className="px-4 py-24 text-center" role="alert">
      <p className="text-sm font-semibold text-red-600">Error</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Something went wrong</h1>
      {/* No error details for the user (they would not help, and may reveal internals).
          Developers find the real error in the browser console. */}
      <p className="mt-2 text-sm text-slate-500">
        This page could not be displayed. Reloading usually fixes it.
      </p>
      <div className="mt-6 flex items-center justify-center gap-4">
        <button
          type="button"
          // A full reload starts the app from scratch (fresh code and data)
          onClick={() => window.location.reload()}
          className="rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          Reload page
        </button>
        <Link to="/" className="text-sm font-medium text-brand-600 hover:text-brand-700">
          ← Back to tasks
        </Link>
      </div>
    </div>
  );
}
