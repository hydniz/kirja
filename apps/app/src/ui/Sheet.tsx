import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from 'react-native-reanimated';
import { useOpenDialog } from '@/lib/open-dialogs';
import { isWeb } from '@/lib/platform';
import { useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { useWideLayout } from './useWideLayout';
import { Text } from './Text';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Next to the title. */
  action?: ReactNode;
  children: ReactNode;
}

/** Slides up from the bottom on phones and sits centered on wide screens. */
export function Sheet({ open, onClose, title, action, children }: SheetProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const wide = useWideLayout();
  useOpenDialog(open);
  const reducedMotion = useReducedMotion();
  return (
    <Modal
      visible={open}
      transparent
      animationType={reducedMotion ? 'none' : wide ? 'fade' : 'slide'}
      onRequestClose={onClose}
      aria-label={title}
    >
      <View style={[styles.root, wide && styles.rootWide]}>
        <Pressable
          aria-label={t('common.close')}
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]}
        />
        <View
          // In the browser the modal around it is the dialog.
          role={isWeb ? undefined : 'dialog'}
          aria-label={isWeb ? undefined : title}
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, paddingBottom: insets.bottom + space.xl },
            wide && styles.sheetWide,
          ]}
        >
          {wide ? null : <View style={[styles.grip, { backgroundColor: colors.lineStrong }]} />}
          <View style={styles.header}>
            <Text variant="heading" style={styles.title}>
              {title}
            </Text>
            {action}
          </View>
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  rootWide: { justifyContent: 'center', alignItems: 'center' },
  sheet: {
    maxHeight: '88%',
    gap: space.sm,
    paddingTop: 10,
    paddingHorizontal: space.xl,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  sheetWide: { width: 480, paddingTop: space.xl, borderRadius: radius.sheet },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 36 },
  title: { flex: 1 },
  grip: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginBottom: space.xs },
});
