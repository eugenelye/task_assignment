import { Link } from 'react-router';

// Shown for any URL that is not one of our routes (e.g. /nope)
export default function NotFoundPage() {
  return (
    <div className="py-24 text-center">
      <p className="text-sm font-semibold text-brand-600">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Page not found</h1>
      <p className="mt-2 text-sm text-slate-500">The page you are looking for does not exist.</p>
      <Link to="/" className="mt-6 inline-block text-sm font-medium text-brand-600 hover:text-brand-700">
        ← Back to tasks
      </Link>
    </div>
  );
}
