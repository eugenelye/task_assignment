import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite = the dev server + build tool for the frontend.
export default defineConfig({
  // Adds React support: JSX/TSX compilation and Fast Refresh
  // (edit a component → the browser updates instantly, keeping its state).
  plugins: [react()],

  server: {
    // The frontend runs on http://localhost:3000 (the backend's CORS setup expects this).
    port: 3000,
    // strictPort: fail instead of silently moving to 3001 if 3000 is taken —
    // 3001 is the BACKEND's port, so drifting there would be confusing.
    strictPort: true,

    // Dev proxy: any request the browser makes to /api/... on port 3000 is
    // forwarded by Vite to the backend on port 3001.
    // So frontend code always calls the relative path "/api/tasks" — the same
    // code works in development (Vite proxy) and in Docker (nginx proxy, later),
    // and the browser never makes a cross-origin request.
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
});
