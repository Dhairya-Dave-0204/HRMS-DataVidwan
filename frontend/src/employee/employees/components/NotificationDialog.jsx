import { useEffect, useRef } from "react";
import { Send, X } from "lucide-react";
import toast from "react-hot-toast";

export default function NotificationDialog({ employee, onClose, onSend }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  function handleSubmit(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = data.get("title").trim();
    const message = data.get("message").trim();
    if (title.length < 2 || message.length < 3) {
      toast.error(
        "Enter at least 2 characters for the subject and 3 for the message.",
      );
      return;
    }
    onSend({ title, message, priority: data.get("priority") });
  }

  return (
    <dialog
      ref={dialog}
      onCancel={onClose}
      aria-labelledby="send-notification-title"
      className="w-full max-w-md p-6 m-auto space-y-4 border shadow-2xl rounded-2xl bg-card border-border backdrop:bg-black/50 backdrop:backdrop-blur-xs"
    >
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-border">
        <div>
          <h3
            id="send-notification-title"
            className="text-base font-bold text-text-primary"
          >
            Send Notification
          </h3>
          <p className="text-xs text-text-secondary">
            To: <strong>{employee.name}</strong> ({employee.employeeId} •{" "}
            {employee.role})
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="p-1.5 transition-colors rounded-lg cursor-pointer text-text-muted hover:text-text-primary hover:bg-background"
        >
          <X size={18} />
        </button>
      </div>

      <p className="text-xs text-text-secondary">
        Demo only. This stays on your device and is not delivered to the
        recipient.
      </p>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="notify-priority"
            className="block mb-1.5 text-xs font-semibold text-text-primary"
          >
            Priority
          </label>
          <select
            id="notify-priority"
            name="priority"
            className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none bg-background border-border text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20"
          >
            <option value="General">General</option>
            <option value="Reminder">Reminder</option>
            <option value="Urgent">Urgent</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="notify-title"
            className="block mb-1.5 text-xs font-semibold text-text-primary"
          >
            Subject / Title
          </label>
          <input
            type="text"
            id="notify-title"
            name="title"
            required
            placeholder="e.g. Please submit sprint update"
            className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none bg-background border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
          />
        </div>

        <div>
          <label
            htmlFor="notify-message"
            className="block mb-1.5 text-xs font-semibold text-text-primary"
          >
            Message
          </label>
          <textarea
            rows={4}
            id="notify-message"
            name="message"
            required
            placeholder={`Write a direct message for ${employee.name}...`}
            className="w-full px-3.5 py-2.5 text-sm border rounded-xl outline-none resize-y bg-background border-border text-text-primary placeholder:text-text-muted focus:border-secondary focus:ring-2 focus:ring-secondary/20"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold transition-colors border cursor-pointer rounded-xl bg-background border-border text-text-secondary hover:text-text-primary"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white transition-all duration-200 rounded-xl shadow-sm cursor-pointer bg-primary hover:bg-primary-hover hover:shadow-md active:scale-95"
          >
            <Send size={15} />
            <span>Send</span>
          </button>
        </div>
      </form>
    </dialog>
  );
}
