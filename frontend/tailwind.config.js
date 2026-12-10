import colors from 'tailwindcss/colors';

/** @type {import('tailwindcss').Config} */
// Tailwind = utility CSS classes (e.g. "px-4 text-sm font-medium") written directly in JSX.
export default {
  // Files Tailwind scans for class names. Only classes actually used end up in the CSS.
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // ── Design tokens ──────────────────────────────────────────────────────
      // Semantic names: components say "brand", not "indigo". To change the
      // accent colour of the whole app, change this ONE line.
      colors: {
        brand: colors.indigo,   // the single accent: primary buttons, active nav, focus rings
        canvas: colors.slate[50], // page background (soft grey behind white surfaces)
      },
      boxShadow: {
        // Very soft shadow for white surfaces (cards, the task table)
        card: '0 1px 2px 0 rgb(15 23 42 / 0.04), 0 1px 3px 0 rgb(15 23 42 / 0.06)',
      },
    },
  },
  plugins: [],
};
