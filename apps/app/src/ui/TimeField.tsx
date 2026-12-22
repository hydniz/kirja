import { parseClock, shiftClock } from '@kirja/core';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { IconButton } from './Button';
import { Input } from './Input';
import { Label } from './Label';

const STEP = 15;

export interface TimeFieldProps {
  label: string;
  /** HH:MM */
  value: string;
  onChange: (time: string) => void;
  earlierLabel: string;
  laterLabel: string;
}

/** A time of day, typed or moved in quarters of an hour. */
export function TimeField({ label, value, onChange, earlierLabel, laterLabel }: TimeFieldProps) {
  const [text, setText] = useState<string | null>(null);
  const move = (minutes: number) => {
    setText(null);
    onChange(shiftClock(value, minutes));
  };
  return (
    <View style={styles.field}>
      <Label text={label} />
      <View style={styles.row}>
        <IconButton size="field" icon="minus" label={earlierLabel} onPress={() => move(-STEP)} />
        <View style={styles.input}>
          <Input
            label={label}
            hideLabel
            value={text ?? value}
            inputMode="numeric"
            maxLength={5}
            selectTextOnFocus
            onChangeText={(next) => {
              setText(next);
              // "19" is still being typed, only a full time counts at once.
              const time = next.length >= 4 ? parseClock(next) : null;
              if (time) onChange(time);
            }}
            onBlur={() => {
              const time = text === null ? null : parseClock(text);
              if (time) onChange(time);
              setText(null);
            }}
          />
        </View>
        <IconButton size="field" icon="plus" label={laterLabel} onPress={() => move(STEP)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  input: { width: 96 },
});
