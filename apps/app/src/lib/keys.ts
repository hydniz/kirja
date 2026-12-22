import { TextInput } from 'react-native';
import { keyboard } from '../../native/keyboard';
import { isDialogOpen } from './open-dialogs';

/** Calls back for single keys. The listener says whether it used the key. */
export function listenToKeys(listener: (key: string) => boolean): () => void {
  const subscription = keyboard?.addListener('onKey', ({ key }) => {
    // The hardware reports keys to everyone, also while a text field takes them.
    if (TextInput.State.currentlyFocusedInput() || isDialogOpen()) return;
    listener(key);
  });
  return () => subscription?.remove();
}
