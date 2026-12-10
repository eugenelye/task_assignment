import { Link, NavLink, Outlet } from 'react-router';
import { CheckIcon, PlusIcon } from './icons';

// The frame around every page: header with logo + navigation, then the page itself.
// <Outlet /> is where React Router renders the current page (TaskListPage, CreateTaskPage…).
export default function Layout() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:gap-8 sm:px-6">
          {/* Logo → home */}
          <Link to="/" className="flex items-center gap-2.5 whitespace-nowrap font-semibold text-slate-900">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-600 text-white shadow-sm">
              <CheckIcon className="h-4 w-4" />
            </span>
            Task Assignment
          </Link>

          <nav className="flex items-center gap-1 text-sm" aria-label="Main">
            {/* NavLink knows if its route is the current page (isActive) → highlight it.
                `end` = only active on exactly "/", not on "/tasks/new" too. */}
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `rounded-md px-3 py-1.5 font-medium transition-colors ${
                  isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              Tasks
            </NavLink>
          </nav>

          {/* Primary action, always visible on the right */}
          <Link
            to="/tasks/new"
            aria-label="New task"
            className="ml-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-brand-600 px-2.5 py-2 sm:px-3.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            <PlusIcon />
            {/* Phones: just the + icon (aria-label above keeps the name for screen readers) */}
            <span className="hidden sm:inline">New task</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}
