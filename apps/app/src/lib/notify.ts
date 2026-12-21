import * as Notifications from 'expo-notifications';

/** Shows a notification at once, for work that finished in the background. */
export function notify(title: string, body: string, _tag: string) {
  void Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null }).catch(
    () => undefined,
  );
}
