/** Shows a notification while the tab is in the background, the page itself shows the rest. */
export function notify(title: string, body: string, tag: string) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') return;
  new Notification(title, { body, tag });
}
