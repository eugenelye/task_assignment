import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useBlocker, useNavigate } from 'react-router';
import PageHeader from '../components/PageHeader';
import TaskDraftEditor from '../components/create/TaskDraftEditor';
import DiscardChangesDialog from '../components/create/DiscardChangesDialog';
import { useCreateTask, useSkills } from '../api/hooks';
import { getErrorMessage } from '../api/errors';
import { useToast } from '../components/toast/useToast';
import {
  countDrafts,
  hasContent,
  invalidKeys,
  newDraft,
  removeDraft,
  toCreateInput,
  updateDraft,
  type DraftTask,
} from '../lib/draft';
import { MAX_TASKS_PER_REQUEST } from '../lib/limits';

// Create a task with subtasks at any depth, then save the WHOLE tree with one request
// (POST /api/tasks). The backend saves it in one transaction: all of it, or nothing.
export default function CreateTaskPage() {
  const skills = useSkills();
  const createTask = useCreateTask();
  const toast = useToast();
  const navigate = useNavigate();

  // The whole form = one tree of drafts. Starts with one empty task.
  const [root, setRoot] = useState<DraftTask>(newDraft);
  // Errors appear only after the first Save attempt, then update live while typing
  const [showErrors, setShowErrors] = useState(false);

  const invalid = invalidKeys(root);
  const invalidSet = new Set(invalid);
  const { total, automatic } = countDrafts(root);
  const atTaskLimit = total >= MAX_TASKS_PER_REQUEST;

  // ── Unsaved-changes guard ──────────────────────────────────────────────────
  const dirty = hasContent(root);
  // Set just before navigating away after a successful save. A ref, not state:
  // navigate('/') runs in the same click, BEFORE React would re-render with new
  // state — but the blocker function below reads the ref at the moment of
  // navigation, so it already sees `true`.
  const savedRef = useRef(false);

  // 1) Navigation INSIDE the app (Cancel, header links, browser Back/Forward):
  //    useBlocker asks this function before every navigation; `true` = hold it.
  //    The held navigation waits in `blocker` until we call proceed() or reset().
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !savedRef.current && currentLocation.pathname !== nextLocation.pathname,
  );

  // 2) Leaving the APP (refresh, closing the tab, typing another URL): React Router
  //    is not involved, so we ask the browser itself. While the form has content,
  //    a "beforeunload" listener makes the browser show its own "Leave site?" box
  //    (browsers do not allow a custom message here).
  //    useEffect = subscribe to something outside React; the returned cleanup
  //    function unsubscribes when `dirty` changes or the page goes away.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault(); // the standard way to ask for the confirmation
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  // The three changes the editors can report. `prev =>` form: always work on the latest state.
  const handleChange = (key: string, change: (d: DraftTask) => DraftTask) =>
    setRoot((prev) => updateDraft(prev, key, change));
  // The editor already disables "Add subtask" at the limits; this check is a second guard
  const handleAddSubtask = (parentKey: string) =>
    setRoot((prev) =>
      countDrafts(prev).total >= MAX_TASKS_PER_REQUEST
        ? prev
        : updateDraft(prev, parentKey, (d) => ({ ...d, subtasks: [...d.subtasks, newDraft()] })),
    );
  const handleRemove = (key: string) => setRoot((prev) => removeDraft(prev, key));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault(); // stop the browser's own form submit (it would reload the page)
    if (createTask.isPending) return;

    if (invalid.length > 0) {
      setShowErrors(true);
      // Move the cursor to the first empty title, so the user sees what to fix
      document.getElementById(`title-${invalid[0]}`)?.focus();
      return;
    }

    try {
      await createTask.mutateAsync(toCreateInput(root));
      toast.success(
        automatic > 0
          ? `Task created — identifying skills for ${automatic} ${automatic === 1 ? 'task' : 'tasks'}…`
          : 'Task created',
      );
      savedRef.current = true; // saved → leaving is fine, don't ask "Discard?"
      navigate('/'); // back to the list; it polls until the identified skills arrive
    } catch (err) {
      // Nothing was saved (one transaction) → the form stays filled in, the user can retry
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title="Create Task" // wording from the brief's wireframe
        subtitle="Add subtasks at any depth. Leave skills empty and they will be identified automatically."
      />

      {skills.isPending ? (
        <div className="h-48 animate-pulse rounded-lg border border-slate-200 bg-white" aria-busy="true" aria-label="Loading form" />
      ) : skills.isError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700" role="alert">
          Couldn't load skills: {getErrorMessage(skills.error)}
        </div>
      ) : (
        // noValidate: we show our own error messages instead of the browser's pop-ups
        <form onSubmit={handleSubmit} noValidate className="max-w-3xl">
          <TaskDraftEditor
            draft={root}
            skills={skills.data}
            invalid={invalidSet}
            showErrors={showErrors}
            atTaskLimit={atTaskLimit}
            onChange={handleChange}
            onAddSubtask={handleAddSubtask}
            onRemove={handleRemove}
          />

          {/* Sticky footer: Save stays reachable even with a long tree */}
          <div className="sticky bottom-0 mt-6 flex items-center justify-between gap-3 border-t border-slate-200 bg-canvas/95 py-4 backdrop-blur">
            <p className="min-w-0 text-xs text-slate-500 sm:text-sm">
              {total} {total === 1 ? 'task' : 'tasks'}
              {total > 1 && ` (1 + ${total - 1} ${total - 1 === 1 ? 'subtask' : 'subtasks'})`}
              {atTaskLimit && (
                // Explains why every "Add subtask" button is disabled (they point here with aria-describedby)
                <span id="task-limit-note" className="ml-2 text-amber-700">
                  · limit of {MAX_TASKS_PER_REQUEST} tasks per save reached
                </span>
              )}
              {showErrors && invalid.length > 0 && (
                <span className="ml-2 text-red-600">
                  · {invalid.length} {invalid.length === 1 ? 'title is' : 'titles are'} missing
                </span>
              )}
            </p>
            <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
              <Link to="/" className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-200/60">
                Cancel
              </Link>
              <button
                type="submit"
                disabled={createTask.isPending}
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700 disabled:cursor-wait disabled:opacity-60"
              >
                {createTask.isPending ? 'Saving…' : 'Save task'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* blocker.state is 'blocked' while a navigation is being held */}
      <DiscardChangesDialog
        open={blocker.state === 'blocked'}
        onKeepEditing={() => blocker.reset?.()}  // cancel the navigation, stay here
        onDiscard={() => blocker.proceed?.()}    // let the held navigation continue
      />
    </>
  );
}
