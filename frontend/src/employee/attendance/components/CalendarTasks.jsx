import { useState } from "react";
import { CheckSquare, ListTodo, Plus, Square, Trash2 } from "lucide-react";
import toast from "react-hot-toast";

export default function CalendarTasks({ date, tasks, onChange }) {
  const [newTaskTitle, setNewTaskTitle] = useState("");

  function handleAddTask(event) {
    event.preventDefault();
    const title = newTaskTitle.trim();
    if (!title) return toast.error("Please enter a task.");
    if (
      onChange([...tasks, { id: "task-" + Date.now(), title, done: false }])
    ) {
      setNewTaskTitle("");
      toast.success("Task added for " + date);
    }
  }

  function handleToggleTask(id) {
    onChange(
      tasks.map((task) =>
        task.id === id ? { ...task, done: !task.done } : task,
      ),
    );
  }

  function handleDeleteTask(id) {
    if (onChange(tasks.filter((task) => task.id !== id)))
      toast.success("Task removed.");
  }

  return (
    <div className="pt-3 mt-3 space-y-3 border-t border-border">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <ListTodo size={15} className="text-secondary" />
          <h4 className="text-xs font-bold uppercase tracking-wide text-text-primary">
            Tasks
          </h4>
        </div>
        <span className="text-[11px] font-semibold text-text-muted">
          {tasks.filter((t) => t.done).length}/{tasks.length} Done
        </span>
      </div>

      <form onSubmit={handleAddTask} className="flex gap-2">
        <input
          type="text"
          value={newTaskTitle}
          onChange={(e) => setNewTaskTitle(e.target.value)}
          placeholder={`Add task for ${date}...`}
          className="flex-1 min-w-0 px-3 py-2 text-xs border rounded-xl outline-none bg-background border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white transition-all duration-150 rounded-xl shadow-sm cursor-pointer shrink-0 bg-secondary hover:bg-secondary-hover active:scale-95"
        >
          <Plus size={14} />
          <span>Add</span>
        </button>
      </form>

      {tasks.length === 0 ? (
        <p className="py-2 text-xs text-center text-text-muted">
          No tasks added for this date yet.
        </p>
      ) : (
        <ul className="space-y-2 max-h-48 overflow-y-auto">
          {tasks.map((task) => (
            <li
              key={task.id}
              className="flex items-center justify-between gap-2 p-2.5 border rounded-xl bg-background border-border"
            >
              <button
                type="button"
                onClick={() => handleToggleTask(task.id)}
                className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
              >
                {task.done ? (
                  <CheckSquare size={16} className="text-secondary shrink-0" />
                ) : (
                  <Square size={16} className="text-text-muted shrink-0" />
                )}
                <span
                  className={`text-xs font-medium truncate ${
                    task.done
                      ? "line-through text-text-muted"
                      : "text-text-primary"
                  }`}
                >
                  {task.title}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleDeleteTask(task.id)}
                aria-label={`Remove ${task.title}`}
                className="p-1 transition-colors rounded-lg cursor-pointer text-text-muted hover:text-error hover:bg-error/10 shrink-0"
              >
                <Trash2 size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
