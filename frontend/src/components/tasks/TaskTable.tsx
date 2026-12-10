import type { Task } from '../../api/types';
import type { FilterResult } from '../../lib/filter';
import TaskRow from './TaskRow';

// The white table surface with column headings. Each top-level task is a TaskRow,
// which renders its own subtasks below it.
// filter = null → show everything; otherwise only the ids in filter.visible.
export default function TaskTable({ tasks, filter }: { tasks: Task[]; filter: FilterResult | null }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
      <table className="w-full table-fixed max-lg:block">
        {/* Fixed column widths: the title column takes the remaining space */}
        <colgroup>
          <col />
          <col className="w-56" />
          <col className="w-40" />
          <col className="w-48" />
        </colgroup>
        {/* Headings only make sense as columns → hidden on the card layout
            (each dropdown has its own aria-label, e.g. "Status of Build login page") */}
        <thead className="bg-slate-50/80 max-lg:hidden">
          <tr className="text-left text-xs font-medium uppercase tracking-wide text-slate-500">
            <th scope="col" className="py-2.5 pl-4 pr-3">Task</th>
            <th scope="col" className="px-3 py-2.5">Skills</th>
            <th scope="col" className="px-3 py-2.5">Status</th>
            <th scope="col" className="px-3 py-2.5 pr-4">Assignee</th>
          </tr>
        </thead>
        <tbody className="max-lg:block">
          {tasks.map((task) => (
            <TaskRow key={task.id} task={task} filter={filter} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
