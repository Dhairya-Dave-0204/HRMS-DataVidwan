export const MAX_FILE_BYTES = 3 * 1024 * 1024;

export function formatBytes(bytes) {
  if (!bytes) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function readAttachment(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        name: file.name,
        size: file.size,
        type: file.type,
        dataUrl: reader.result,
      });
    reader.onerror = () => reject(new Error("File could not be read."));
    reader.readAsDataURL(file);
  });
}

export function downloadReport(report) {
  const link = document.createElement("a");
  if (report.file?.dataUrl?.startsWith("data:")) {
    link.href = report.file.dataUrl;
    link.download = report.file.name;
  } else {
    const summaryContent = [
      `DAILY WORK REPORT`,
      `Title: ${report.title}`,
      `Date: ${report.date} (${report.submittedAt})`,
      `Status: ${report.status}`,
      report.file ? `Attachment: ${report.file.name}` : "",
      "----------------------------------------",
      "",
      report.workText || "(No text entered — file attachment only)",
    ]
      .filter(Boolean)
      .join("\n");

    const blob = new Blob([summaryContent], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = `${report.date}_${report.title.replace(/\s+/g, "_")}.txt`;
  }
  document.body.appendChild(link);
  link.click();
  link.remove();
  if (link.href.startsWith("blob:")) URL.revokeObjectURL(link.href);
}
