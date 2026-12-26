import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Button, Icon, Text } from '@/ui';
import { aiErrorKey } from './error-codes';
import type { AiProgress } from './use-ai-task';

/** Most answers are there within ten seconds. */
const SLOW_MS = 15_000;

interface AiButtonProps {
  task: Pick<AiProgress, 'isBusy' | 'error'>;
  label: string;
  /** What is being done, shown while it runs. */
  busyLabel: string;
  disabled?: boolean;
  onPress: () => void;
}

/** Starts a task, says what it is doing meanwhile and offers another try when it failed. */
export function AiButton({ task, label, busyLabel, disabled, onPress }: AiButtonProps) {
  const { t } = useTranslation();
  const canRetry = task.error !== null && !task.isBusy;
  return (
    <Button
      busy={task.isBusy}
      disabled={disabled}
      label={task.isBusy ? busyLabel : canRetry ? t('common.retry') : label}
      aria-label={canRetry ? `${label}: ${t('common.retry')}` : undefined}
      onPress={onPress}
    />
  );
}

interface AiStatusProps {
  task: Omit<AiProgress, 'isDone'>;
  /** What came out, when the page does not show it anyway. */
  done?: string | null;
}

/** The line about a task: how long it takes, what came out, or why it did not work. */
export function AiStatus({ task, done }: AiStatusProps) {
  const { t } = useTranslation();
  const isSlow = useIsSlow(task.isBusy);
  if (task.isBusy) {
    return (
      <View style={styles.row}>
        <Text variant="small" color="inkMuted" role="status" style={styles.text}>
          {t(task.isOffline ? 'ai.waitsForServer' : isSlow ? 'ai.slow' : 'ai.soon')}
        </Text>
        {isSlow || task.isOffline ? (
          <Button kind="quiet" label={t('common.cancel')} onPress={task.stop} />
        ) : null}
      </View>
    );
  }
  if (task.error) {
    return (
      <View style={styles.row}>
        <Icon name="warning" size={16} color="accent" />
        <Text variant="small" color="accent" role="alert" style={styles.text}>
          {t(aiErrorKey(task.error))}
        </Text>
      </View>
    );
  }
  if (!done) return null;
  return (
    <View style={styles.row}>
      <Icon name="check" size={16} color="positive" />
      <Text variant="small" color="positive" role="status" style={styles.text}>
        {done}
      </Text>
    </View>
  );
}

/** Whether something runs for longer than most tasks do. */
export function useIsSlow(isBusy: boolean): boolean {
  const [isSlow, setSlow] = useState(false);
  useEffect(() => {
    if (!isBusy) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [isBusy]);
  return isBusy && isSlow;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: space.sm },
  text: { flexShrink: 1 },
});
