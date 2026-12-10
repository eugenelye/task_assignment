import axios from 'axios';

// One shared axios instance for every API call.
// baseURL '/api' → api.get('/tasks') requests /api/tasks on the SAME origin;
// the Vite dev proxy (vite.config.ts) forwards it to the backend on port 3001.
export const api = axios.create({
  baseURL: '/api',
  timeout: 15_000, // give up after 15s instead of waiting forever
});
