export async function shareText(text: string): Promise<boolean> {
  await navigator.clipboard.writeText(text);
  return true;
}

/** Downloads a text file. */
export async function shareFile(name: string, text: string, mimeType: string): Promise<void> {
  const address = URL.createObjectURL(new Blob([text], { type: mimeType }));
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  link.click();
  URL.revokeObjectURL(address);
}
