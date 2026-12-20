import type { Pan } from '@kirja/contracts';
import { formatNumber, parseAmountInput } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Button, Input, Sheet, Tabs } from '@/ui';

const shapes = ['round', 'rect', 'square'] as const;
type Shape = (typeof shapes)[number];

/** For example "26 cm" or "20 x 30 cm". */
export function formatPan(pan: Pan, language: string): string {
  const number = (value: number) => formatNumber(value, language, false);
  if (pan.shape === 'round') return `${number(pan.diameterCm)} cm`;
  if (pan.shape === 'square') return `${number(pan.sideCm)} x ${number(pan.sideCm)} cm`;
  return `${number(pan.widthCm)} x ${number(pan.lengthCm)} cm`;
}

interface PanSheetProps {
  open: boolean;
  onClose: () => void;
  pan: Pan | null;
  /** Null when no pan is wanted, or to go back to the one of the recipe. */
  onChange: (pan: Pan | null) => void;
  /** Label of the button that chooses null. */
  clearLabel: string;
}

export function PanSheet({ open, onClose, ...props }: PanSheetProps) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={t('pan.title')}>
      {open ? <PanForm onClose={onClose} {...props} /> : null}
    </Sheet>
  );
}

function PanForm({ onClose, pan, onChange, clearLabel }: Omit<PanSheetProps, 'open'>) {
  const { t, i18n } = useTranslation();
  const show = (value: number | undefined) =>
    value === undefined ? '' : formatNumber(value, i18n.language, false);
  const [shape, setShape] = useState<Shape>(pan?.shape ?? 'round');
  const [first, setFirst] = useState(
    show(
      pan?.shape === 'round' ? pan.diameterCm : pan?.shape === 'rect' ? pan.widthCm : pan?.sideCm,
    ),
  );
  const [second, setSecond] = useState(show(pan?.shape === 'rect' ? pan.lengthCm : undefined));
  const a = parseAmountInput(first);
  const b = parseAmountInput(second);
  const result: Pan | null =
    !a || a > 200 || (shape === 'rect' && (!b || b > 200))
      ? null
      : shape === 'round'
        ? { shape, diameterCm: a }
        : shape === 'square'
          ? { shape, sideCm: a }
          : { shape, widthCm: a, lengthCm: b! };
  const label = { round: t('pan.diameter'), rect: t('pan.width'), square: t('pan.side') }[shape];
  const finish = (value: Pan | null) => {
    onChange(value);
    onClose();
  };
  return (
    <View style={styles.form}>
      <Tabs
        label={t('pan.title')}
        value={shape}
        options={shapes.map((value) => ({ value, label: t(`pan.${value}`) }))}
        onChange={setShape}
      />
      <View style={styles.row}>
        <View style={styles.grow}>
          <Input
            label={`${label} (cm)`}
            value={first}
            onChangeText={setFirst}
            inputMode="decimal"
          />
        </View>
        {shape === 'rect' ? (
          <View style={styles.grow}>
            <Input
              label={`${t('pan.length')} (cm)`}
              value={second}
              onChangeText={setSecond}
              inputMode="decimal"
            />
          </View>
        ) : null}
      </View>
      <View style={styles.row}>
        <Button size="large" label={clearLabel} onPress={() => finish(null)} />
        <Button
          size="large"
          grow
          kind="primary"
          label={t('common.done')}
          disabled={!result}
          onPress={() => finish(result)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg, paddingTop: space.xs },
  row: { flexDirection: 'row', gap: space.md },
  grow: { flex: 1 },
});
