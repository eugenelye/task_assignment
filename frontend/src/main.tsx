import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
// react-router/dom = the browser version of RouterProvider (recommended in React Router 7)
import { RouterProvider } from 'react-router/dom';
import { router } from './router';
import { ToastProvider } from './components/toast/ToastProvider';
import './index.css';

// React Query's cache: stores server data (tasks, developers, skills) so components
// can share it, show loading/error states, and refetch when it may be stale.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,                    // retry a failed read once (default 3 makes errors slow to appear)
      refetchOnWindowFocus: true,  // coming back to the tab refreshes data (someone else may have changed it)
    },
  },
});

// Find <div id="root"> in index.html and render the app into it.
createRoot(document.getElementById('root')!).render(
  // StrictMode: development-only extra checks (e.g. warns about unsafe patterns).
  <StrictMode>
    {/* Makes the query cache available to every component below */}
    <QueryClientProvider client={queryClient}>
      {/* Lets any component show a toast with useToast() */}
      <ToastProvider>
        {/* Renders the page that matches the current URL (see router.tsx) */}
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
