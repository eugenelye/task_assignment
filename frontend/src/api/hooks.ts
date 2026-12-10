import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { CreateTaskInput, Developer, Skill, Task, TaskStatus } from './types';

// React Query hooks — the ONLY way pages talk to the backend.
// Pages call e.g. useTasks() and get { data, isPending, isError } — they never use axios directly.
//
// Query keys name each piece of cached data. After a change (mutation) we
// "invalidate" the affected keys → React Query refetches them → every component
// showing that data updates automatically.
export const queryKeys = {
  tasks:      ['tasks'] as const,
  developers: ['developers'] as const,
  skills:     ['skills'] as const,
};

// True if this task or any of its subtasks (any depth) is still waiting for the LLM
function hasIdentifying(tasks: Task[] | undefined): boolean {
  return (tasks ?? []).some(
    (t) => t.skillsStatus === 'identifying' || hasIdentifying(t.subtasks),
  );
}

// ─── Reads ────────────────────────────────────────────────────────────────────

export function useTasks() {
  return useQuery({
    queryKey: queryKeys.tasks,
    queryFn: async () => (await api.get<Task[]>('/tasks')).data,
    // Poll every 1.5s ONLY while some task is still 'identifying', so the spinner
    // turns into skill pills (or a warning) without a page reload. Stops by itself
    // (returns false) once every task is ready/failed.
    refetchInterval: (query) => (hasIdentifying(query.state.data) ? 1500 : false),
  });
}

export function useDevelopers() {
  return useQuery({
    queryKey: queryKeys.developers,
    queryFn: async () => (await api.get<Developer[]>('/developers')).data,
    // Developers (and their skills) come from the seed; the API cannot change them,
    // so — like skills — fetch once and never refetch while the app runs.
    staleTime: Infinity,
  });
}

export function useSkills() {
  return useQuery({
    queryKey: queryKeys.skills,
    queryFn: async () => (await api.get<Skill[]>('/skills')).data,
    staleTime: Infinity, // skills never change while the app runs — fetch once
  });
}

// ─── Writes (mutations) ───────────────────────────────────────────────────────

// After any task change: mark the cached task list as out of date → React Query
// refetches it → every component showing tasks updates. Only tasks: a change can
// affect OTHER tasks too (e.g. reopening a subtask reopens its parents), so we
// reload the list instead of patching the cache by hand. Developers are not
// refreshed: no task change alters them (the UI uses only their skills).
// It RETURNS the refetch promise: when onSuccess returns a promise, React Query keeps the
// mutation "pending" until it settles — so the dropdown keeps showing the picked value
// until the fresh list has arrived (no flicker back to the old value in between).
function useInvalidateTasks() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
}

export function useCreateTask() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: async (input: CreateTaskInput) => (await api.post<Task>('/tasks', input)).data,
    onSuccess: invalidate,
  });
}

export function useAssignDeveloper() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: async ({ taskId, developerId }: { taskId: number; developerId: number | null }) =>
      (await api.put<Task>(`/tasks/${taskId}/assign`, { developerId })).data,
    onSuccess: invalidate,
  });
}

export function useUpdateStatus() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: async ({ taskId, status }: { taskId: number; status: TaskStatus }) =>
      (await api.put<Task>(`/tasks/${taskId}/status`, { status })).data,
    onSuccess: invalidate,
  });
}

export function useSetTaskSkills() {
  const invalidate = useInvalidateTasks();
  return useMutation({
    mutationFn: async ({ taskId, skillIds }: { taskId: number; skillIds: number[] }) =>
      (await api.put<Task>(`/tasks/${taskId}/skills`, { skillIds })).data,
    onSuccess: invalidate,
  });
}
