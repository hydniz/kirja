export async function shareText(text: string): Promise<boolean> {
  await navigator.clipboard.writeText(text);
  return true;
}

/** Phones can hand texts to other apps from the browser too, most computers cannot. */
export const canSendText = () => typeof navigator !== 'undefined' && 'share' in navigator;

export async function sendText(text: string): Promise<void> {
  // Closing the choice counts as an error.
  await navigator.share({ text }).catch(() => undefined);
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
