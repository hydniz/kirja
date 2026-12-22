import { requireOptionalNativeModule, type NativeModule } from 'expo';

type KeyboardEvents = { onKey: (event: { key: string }) => void };

/** Keys of a hardware keyboard on iPad. Null where there is no such module. */
export const keyboard =
  requireOptionalNativeModule<InstanceType<typeof NativeModule<KeyboardEvents>>>('KirjaKeyboard');
