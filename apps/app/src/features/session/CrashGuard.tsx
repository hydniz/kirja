import { Component, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { isWeb } from '@/lib/platform';
import { space } from '@/theme/tokens';
import { Button, Text } from '@/ui';

/** Shows a page that explains itself when drawing a screen fails, in place of an empty one. */
export class CrashGuard extends Component<{ children: ReactNode }, { crashed: boolean }> {
  override state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  override render() {
    if (!this.state.crashed) return this.props.children;
    return <Crashed onRetry={() => this.setState({ crashed: false })} />;
  }
}

function Crashed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.page} role="alert">
      <Text variant="heading">{t('start.crashed')}</Text>
      <Text color="inkMuted">{t('start.crashedHint')}</Text>
      <View style={styles.buttons}>
        <Button kind="primary" label={t('common.retry')} onPress={onRetry} />
        {isWeb ? (
          <Button label={t('notFound.home')} onPress={() => window.location.assign('/')} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, justifyContent: 'center', gap: space.md, padding: space.xxl, maxWidth: 480 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
});
