import type { IngredientLine, OvenMode, Step, StepTimer, Temperature } from '@kirja/contracts';
import {
  showTemperature,
  splitStep,
  splitTerms,
  type CookingTerm,
  type UnitSystem,
} from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type TextStyle } from 'react-native';
import { Photo } from '@/features/photos/Photo';
import { PhotoViewer } from '@/features/photos/PhotoViewer';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { Text } from '@/ui';

interface StepListProps {
  steps: readonly Step[];
  lines: readonly IngredientLine[];
  title: string;
  system: UnitSystem;
  ovenMode: OvenMode;
  /** Language the steps are written in. */
  language: string;
  /** Scaled amount of an ingredient, empty when it has none. */
  amountFor: (line: IngredientLine) => string;
  /** Cook mode shows every amount in the text, not only on tap. */
  showAmounts?: boolean;
  /** Times in the text start a timer. */
  onTimer?: (timer: StepTimer) => void;
  /** Size of the text, larger in cook mode. */
  variant?: 'body' | 'large';
}

export function StepList({ steps, title, ...props }: StepListProps) {
  const { colors } = useTheme();
  return (
    <View>
      {steps.map((step, index) => (
        <View
          key={step.id}
          style={[styles.step, index > 0 && { borderTopWidth: 1, borderTopColor: colors.line }]}
        >
          <Text variant="heading" role="none" color="inkMuted" style={styles.number}>
            {index + 1}
          </Text>
          <View style={styles.content}>
            <StepText step={step} {...props} />
            {step.mediaIds.length > 0 ? <StepPhotos ids={step.mediaIds} title={title} /> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** The instruction with times, temperatures and ingredients standing out. */
export function StepText({
  step,
  lines,
  system,
  ovenMode,
  language,
  amountFor,
  showAmounts = false,
  onTimer,
  variant = 'body',
}: { step: Step } & Omit<StepListProps, 'steps' | 'title'>) {
  const { colors } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const [term, setTerm] = useState<CookingTerm | null>(null);
  // Nested texts bring their own size, so every part gets the size of the step.
  const size = variant === 'large' ? styles.large : undefined;
  const text = (
    <Text style={size}>
      {splitStep(step, lines).map((part, index) => {
        if (part.kind === 'text') {
          return splitTerms(part.text, language).map((piece, at) =>
            piece.term ? (
              <Text
                key={`${index}/${at}`}
                role="button"
                aria-expanded={term?.name === piece.term.name}
                onPress={() => setTerm(term?.name === piece.term!.name ? null : piece.term)}
                style={[styles.term, size, { textDecorationColor: colors.accent }]}
              >
                {piece.text}
              </Text>
            ) : (
              piece.text
            ),
          );
        }
        if (part.kind === 'timer') {
          const { timer } = part;
          return (
            <Text
              key={index}
              variant="bodyBold"
              role={onTimer ? 'button' : undefined}
              onPress={onTimer ? () => onTimer(timer) : undefined}
              style={[size, onTimer && styles.timer]}
            >
              {part.text}
            </Text>
          );
        }
        if (part.kind === 'temperature') {
          return <Degrees key={index} {...part} system={system} ovenMode={ovenMode} size={size} />;
        }
        const line = lines.find(({ id }) => id === part.lineId);
        const amount = line ? amountFor(line) : '';
        if (!amount) return part.text;
        if (showAmounts) {
          return (
            <Text key={index} style={size}>
              {part.text}
              <Text variant="bodyBold" style={size}>
                {` (${amount})`}
              </Text>
            </Text>
          );
        }
        return (
          <Text
            key={index}
            onPress={() => setOpen(open === part.lineId ? null : part.lineId)}
            style={[styles.ingredient, size, { textDecorationColor: colors.lineStrong }]}
          >
            {part.text}
            {open === part.lineId ? (
              <Text variant="bodyBold" style={size}>{` ${amount}`}</Text>
            ) : null}
          </Text>
        );
      })}
    </Text>
  );
  return (
    <View style={styles.explained}>
      {text}
      {term ? (
        <View role="status" style={[styles.explanation, { backgroundColor: colors.chip }]}>
          <Text variant="bodyBold">{term.name}</Text>
          <Text>{term.text}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Degrees({
  text,
  temperature,
  system,
  ovenMode,
  size,
}: {
  text: string;
  temperature: Temperature;
  system: UnitSystem;
  ovenMode: OvenMode;
  size?: TextStyle;
}) {
  const { t } = useTranslation();
  const [showOriginal, setShowOriginal] = useState(false);
  const shown = showTemperature(temperature, system, ovenMode);
  if (!shown.original) {
    return (
      <Text variant="bodyBold" style={size}>
        {text}
      </Text>
    );
  }
  const mode = shown.ovenMode ? ` ${t(`oven.${shown.ovenMode}`)}` : '';
  return (
    <Text
      variant="bodyBold"
      onPress={() => setShowOriginal(!showOriginal)}
      style={[styles.converted, size]}
    >
      {`${shown.value} °${shown.unit}${mode}`}
      {showOriginal ? (
        <Text color="inkMuted">{` (${t('recipe.writtenAs', { value: text })})`}</Text>
      ) : null}
    </Text>
  );
}

function StepPhotos({ ids, title }: { ids: readonly string[]; title: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<number | null>(null);
  return (
    <View style={styles.photos}>
      {ids.map((id, index) => (
        <Pressable
          key={id}
          role="button"
          aria-label={t('recipe.photo', { number: index + 1, count: ids.length })}
          onPress={() => setOpen(index)}
        >
          <Photo mediaId={id} size="320" title={title} style={styles.photo} />
        </Pressable>
      ))}
      <PhotoViewer
        photos={ids.map((mediaId) => ({ mediaId, caption: null }))}
        title={title}
        start={open}
        onClose={() => setOpen(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  large: { fontSize: 24, lineHeight: 34 },
  timer: { textDecorationLine: 'underline' },
  step: { flexDirection: 'row', gap: space.md, paddingVertical: 14 },
  number: { minWidth: 26, lineHeight: 24 },
  content: { flex: 1, gap: space.md },
  explained: { gap: space.md },
  explanation: { gap: space.xs, padding: space.md, borderRadius: radius.control },
  term: { textDecorationLine: 'underline', textDecorationStyle: 'dotted' },
  ingredient: { textDecorationLine: 'underline', textDecorationStyle: 'dotted' },
  converted: { textDecorationLine: 'underline', textDecorationStyle: 'dotted' },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  photo: { width: 104, height: 78, borderRadius: radius.control },
});
