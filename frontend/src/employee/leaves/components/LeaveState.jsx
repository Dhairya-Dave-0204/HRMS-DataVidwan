export default function LeaveState({ resource, name, children }) {
  if (resource.loading)
    return (
      <p role="status" className="text-sm text-text-secondary">
        Loading {name}...
      </p>
    );
  if (resource.error)
    return (
      <p role="alert" className="text-sm text-error">
        {resource.error}{" "}
        <button type="button" className="underline" onClick={resource.retry}>
          Retry {name}
        </button>
      </p>
    );
  return resource.data ? children(resource.data) : null;
}
