import bell from '../../../assets/sounds/bell.wav';
import chime from '../../../assets/sounds/chime.wav';

export const timerSounds = { bell, chime } as const;
export type TimerSound = keyof typeof timerSounds;
export const timerSoundNames = Object.keys(timerSounds) as TimerSound[];

/** The chosen sound, also when a newer version of the app knows more of them. */
export const soundOf = (name: string | undefined): TimerSound =>
  timerSoundNames.find((sound) => sound === name) ?? 'bell';
