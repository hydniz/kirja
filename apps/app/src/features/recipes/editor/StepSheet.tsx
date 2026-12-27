import { equipmentKinds, type Step, type StepTimer } from '@kirja/contracts';
import { parseAmountInput, timerLabel } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { platform } from '@/lib/platform';
import { choosePhotos } from '@/lib/photos';
import { useApp } from '@/features/session/AppProvider';
import { Photo } from '@/features/photos/Photo';
import { radius, space } from '@/theme/tokens';
import { Button, Chip, Field, IconButton, Input, Sheet, Switch } from '@/ui';
import { setStep, type StepRow } from './draft';

interface StepSheetProps {
  /** Null while closed. */
  row: StepRow | null;
  rows: readonly StepRow[];
  language: string;
  onChange: (row: StepRow) => void;
  onRemove: () => void;
  onClose: () => void;
}

/** What the text of a step does not say: timers, order, equipment and photos. */
export function StepSheet({ row, onClose, ...props }: StepSheetProps) {
  const { t } = useTranslation();
  const number = row ? props.rows.findIndex(({ id }) => id === row.id) + 1 : 0;
  return (
    <Sheet open={row !== null} onClose={onClose} title={t('edit.stepNumber', { number })}>
      {row ? <Options key={row.id} row={row} onClose={onClose} {...props} /> : null}
    </Sheet>
  );
}

function Options({
  row,
  rows,
  language,
  onChange,
  onRemove,
  onClose,
}: StepSheetProps & { row: StepRow }) {
  const { t } = useTranslation();
  const { media } = useApp();
  const { step } = row;
  const [hold, setHold] = useState(step.canHoldMin === null ? '' : String(step.canHoldMin));
  const change = (changes: Partial<Step>) => onChange(setStep(row, changes));
  const changeTimer = (id: string, changes: Partial<StepTimer>) =>
    change({
      timers: step.timers.map((timer) => (timer.id === id ? { ...timer, ...changes } : timer)),
    });
  const earlier = rows.slice(
    0,
    rows.findIndex(({ id }) => id === row.id),
  );
  const depends = step.dependsOnStepIds;
  return (
    <View style={styles.form}>
      <Field label={t('edit.timers')}>
        <View style={styles.timers}>
          {step.timers.map((timer) => (
            <TimerFields
              key={timer.id}
              timer={timer}
              onChange={(changes) => changeTimer(timer.id, changes)}
              onRemove={() => change({ timers: step.timers.filter(({ id }) => id !== timer.id) })}
            />
          ))}
          <Button
            icon="plus"
            label={t('common.add')}
            disabled={step.timers.length >= 10}
            onPress={() =>
              change({
                timers: [
                  ...step.timers,
                  {
                    id: platform.newId(),
                    label: timerLabel(row.text, { start: 0, end: row.text.length }, language),
                    durationSec: 600,
                    maxDurationSec: null,
                    kind: 'passive',
                  },
                ],
              })
            }
          />
        </View>
      </Field>
      {earlier.length > 0 ? (
        <Field label={t('edit.dependsOn')}>
          <View style={styles.chips}>
            <Chip
              label={t('edit.previousStep')}
              selected={depends === null}
              onPress={() => change({ dependsOnStepIds: depends === null ? [] : null })}
            />
            {earlier.map(({ id }, index) => (
              <Chip
                key={id}
                label={String(index + 1)}
                selected={depends?.includes(id) ?? false}
                onPress={() =>
                  change({
                    dependsOnStepIds: depends?.includes(id)
                      ? depends.filter((other) => other !== id)
                      : [...(depends ?? []), id],
                  })
                }
              />
            ))}
          </View>
        </Field>
      ) : null}
      <Field label={t('edit.equipment')}>
        <View style={styles.chips}>
          {equipmentKinds.map((kind) => (
            <Chip
              key={kind}
              label={t(`equipment.${kind}`)}
              selected={step.equipment.includes(kind)}
              onPress={() =>
                change({
                  equipment: step.equipment.includes(kind)
                    ? step.equipment.filter((other) => other !== kind)
                    : [...step.equipment, kind],
                })
              }
            />
          ))}
        </View>
      </Field>
      <Input
        label={t('edit.canHold')}
        value={hold}
        inputMode="numeric"
        onChangeText={(text) => {
          setHold(text);
          const value = parseAmountInput(text);
          change({ canHoldMin: value === null ? null : Math.round(value) });
        }}
      />
      <Field label={t('recipe.photos')}>
        <View style={styles.chips}>
          {step.mediaIds.map((id) => (
            <View key={id}>
              <Photo mediaId={id} size="320" title="" style={styles.photo} />
              <View style={styles.removePhoto}>
                <IconButton
                  icon="close"
                  label={t('common.remove')}
                  onPress={() =>
                    change({ mediaIds: step.mediaIds.filter((other) => other !== id) })
                  }
                />
              </View>
            </View>
          ))}
        </View>
        <View style={styles.start}>
          <Button
            icon="image"
            label={t('common.add')}
            onPress={() =>
              void (async () => {
                const uris = await choosePhotos(20 - step.mediaIds.length);
                const added: string[] = [];
                for (const uri of uris) added.push(await media.add(uri, null));
                if (added.length > 0) change({ mediaIds: [...step.mediaIds, ...added] });
              })()
            }
          />
        </View>
      </Field>
      <View style={styles.buttons}>
        <Button
          size="large"
          label={t('common.delete')}
          onPress={() => {
            onClose();
            onRemove();
          }}
        />
        <Button size="large" grow kind="primary" label={t('common.done')} onPress={onClose} />
      </View>
    </View>
  );
}

const show = (seconds: number | null) =>
  seconds === null ? '' : String(Math.round((seconds / 60) * 100) / 100);
const read = (text: string) => {
  const value = parseAmountInput(text);
  return value ? Math.round(value * 60) : null;
};

function TimerFields({
  timer,
  onChange,
  onRemove,
}: {
  timer: StepTimer;
  onChange: (changes: Partial<StepTimer>) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const [from, setFrom] = useState(show(timer.durationSec));
  const [to, setTo] = useState(show(timer.maxDurationSec));
  return (
    <View style={styles.timer}>
      <View style={styles.timerRow}>
        <View style={styles.grow}>
          <Input
            label={t('common.name')}
            value={timer.label}
            maxLength={80}
            onChangeText={(label) => onChange({ label })}
          />
        </View>
        <View style={styles.number}>
          <Input
            label={t('edit.minutes')}
            value={from}
            inputMode="decimal"
            onChangeText={(text) => {
              setFrom(text);
              const durationSec = read(text);
              if (durationSec) onChange({ durationSec });
            }}
          />
        </View>
        <View style={styles.number}>
          <Input
            label={t('edit.maxMinutes')}
            value={to}
            inputMode="decimal"
            onChangeText={(text) => {
              setTo(text);
              const max = read(text);
              onChange({ maxDurationSec: max && max > timer.durationSec ? max : null });
            }}
          />
        </View>
      </View>
      <View style={styles.timerRow}>
        <View style={styles.grow}>
          <Switch
            inline
            label={t('edit.busy')}
            value={timer.kind === 'active'}
            onChange={(active) => onChange({ kind: active ? 'active' : 'passive' })}
          />
        </View>
        <IconButton icon="trash" label={t('common.remove')} onPress={onRemove} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg, paddingTop: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  timers: { gap: space.md, alignItems: 'flex-start' },
  timer: { gap: space.xs, width: '100%' },
  timerRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grow: { flex: 1 },
  number: { width: 84 },
  start: { alignItems: 'flex-start' },
  photo: { width: 96, height: 96, borderRadius: radius.control },
  removePhoto: { position: 'absolute', top: 4, right: 4 },
  buttons: { flexDirection: 'row', gap: space.md },
});
