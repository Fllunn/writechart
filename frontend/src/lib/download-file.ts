export function downloadFile(file: Blob, filename: string): void {
  const urlApi = URL;
  const url = urlApi.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.hidden = true;
  try {
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    // Браузеру нужно время, чтобы начать скачивание до освобождения URL.
    setTimeout(() => urlApi.revokeObjectURL(url), 1000);
  }
}
