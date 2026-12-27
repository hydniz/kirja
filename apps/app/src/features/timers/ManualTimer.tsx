import { formatClock, parseNumber } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Button, Chip, Input, Sheet } from '@/ui';
import { useTimers } from './TimerProvider';

const usual = [5, 10, 15, 20, 30, 45].map((minutes) => minutes * 60);

/** A timer that belongs to no recipe step, with the durations used last. */
export function ManualTimer({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? <Form onClose={onClose} /> : null;
}

function Form({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { start, recent } = useTimers();
  const [name, setName] = useState('');
  const [minutes, setMinutes] = useState('');
  const seconds = Math.round((parseNumber(minutes) ?? 0) * 60);
  const choices = [...recent, ...usual.filter((value) => !recent.includes(value))].slice(0, 6);
  const go = (durationSec: number) => {
    if (durationSec <= 0) return;
    void start({ label: name.trim() || t('timers.new'), durationSec });
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title={t('timers.new')}>
      <View style={styles.form}>
        <Input label={t('timers.name')} value={name} onChangeText={setName} />
        <Input
          label={t('timers.minutes')}
          value={minutes}
          inputMode="decimal"
          onChangeText={setMinutes}
          onSubmitEditing={() => go(seconds)}
        />
        <View style={styles.chips}>
          {choices.map((value) => (
            <Chip
              key={value}
              label={formatClock(value)}
              selected={false}
              onPress={() => go(value)}
            />
          ))}
        </View>
        <Button
          size="large"
          kind="primary"
          label={t('timers.start')}
          disabled={seconds <= 0}
          onPress={() => go(seconds)}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
