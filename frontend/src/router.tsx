import { createBrowserRouter } from 'react-router';
import Layout from './components/Layout';
import TaskListPage from './pages/TaskListPage';
import CreateTaskPage from './pages/CreateTaskPage';
import NotFoundPage from './pages/NotFoundPage';
import RouteErrorPage from './pages/RouteErrorPage';

// URL → page. createBrowserRouter uses real URLs (/tasks/new), so the browser's
// back/forward buttons and bookmarks work.
//
// Layout is the PARENT route: it renders the header once, and its <Outlet />
// shows whichever child route matches the URL.
//
// errorElement = what to show if rendering crashes. React Router shows the
// errorElement of the NEAREST route above the crash, in that route's place.
export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    // Last resort: the frame itself crashed → the error page is the whole screen
    errorElement: <RouteErrorPage />,
    children: [
      {
        // A "pathless" route: no URL of its own, it only groups the pages.
        // A crash in any page lands HERE, so the error shows inside the
        // Layout's <Outlet /> and the header (with its links) stays usable.
        errorElement: <RouteErrorPage />,
        children: [
          { index: true, element: <TaskListPage /> },        // "/"          (index = the parent's own URL)
          { path: 'tasks/new', element: <CreateTaskPage /> }, // "/tasks/new"
          { path: '*', element: <NotFoundPage /> },          // anything else
        ],
      },
    ],
  },
]);
