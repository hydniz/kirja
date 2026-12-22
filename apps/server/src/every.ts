/** Repeats something for as long as the process has other work, without keeping it alive. */
export function every(ms: number, run: () => void): void {
  // The tests of the app load the types of React Native too, where a timer is a number.
  (setInterval(run, ms) as unknown as NodeJS.Timeout).unref();
}
