import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@/theme/tokens';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { Text } from './Text';

export interface ConfirmProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** What will be gone. */
  text?: string;
  action: string;
  disabled?: boolean;
  onConfirm: () => Promise<void> | void;
  children?: ReactNode;
}

/** Asks before something that cannot be undone. */
export function Confirm({
  open,
  onClose,
  title,
  text,
  action,
  disabled,
  onConfirm,
  children,
}: ConfirmProps) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  return (
    <Sheet isQuestion open={open} onClose={onClose} title={title}>
      <View style={styles.content}>
        {text ? <Text color="inkMuted">{text}</Text> : null}
        {children}
        <View style={styles.buttons}>
          <Button size="large" grow label={t('common.cancel')} onPress={onClose} />
          <Button
            size="large"
            grow
            kind="primary"
            label={action}
            disabled={busy || disabled}
            onPress={() => {
              setBusy(true);
              void Promise.resolve(onConfirm()).finally(() => setBusy(false));
            }}
          />
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg, paddingTop: space.xs },
  buttons: { flexDirection: 'row', gap: space.md },
});
