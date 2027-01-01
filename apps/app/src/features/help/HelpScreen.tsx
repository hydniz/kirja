import { router, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useServerOffer } from '@/features/ai/features';
import { ConnectPhone } from '@/features/server/ConnectPhone';
import { useUser } from '@/features/session/AppProvider';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { useTips } from '@/features/tour/seen';
import { tipsOf, type TourPage } from '@/features/tour/tours';
import { isWeb } from '@/lib/platform';
import { useSimpleView, useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Button, Icon, ListRow, Section, Switch, Text, useWideLayout, type IconName } from '@/ui';

const CREATOR = { name: 'hydniz', url: 'https://github.com/hydniz' };
const CODE_URL = 'https://github.com/hydniz/kirja';

/** Pages with a tour that is worth a second look. A recipe has to be chosen first. */
const pages = [
  { page: 'library', icon: 'recipes', label: 'nav.recipes', path: '/' },
  { page: 'recipe', icon: 'document', label: 'help.recipe', path: null },
  { page: 'cook', icon: 'clock', label: 'help.cook', path: null },
  { page: 'plan', icon: 'plan', label: 'nav.plan', path: '/plan' },
  { page: 'shopping', icon: 'shopping', label: 'nav.shopping', path: '/shopping' },
  { page: 'pantry', icon: 'pantry', label: 'nav.pantry', path: '/pantry' },
  { page: 'household', icon: 'home', label: 'household.title', path: '/settings/household' },
  { page: 'settings', icon: 'person', label: 'settings.title', path: '/settings' },
  { page: 'server', icon: 'server', label: 'serverAdmin.title', path: '/settings/server' },
] as const satisfies readonly {
  page: TourPage;
  icon: IconName;
  label: string;
  path: Href | null;
}[];

const shortcuts = [
  { keys: 'N', label: 'recipes.new' },
  { keys: '/', label: 'recipes.search' },
  { keys: 'T', label: 'timers.new' },
] as const;

/** Answers to common questions, and the tours to see again. */
export function HelpScreen() {
  const { t } = useTranslation();
  const { seen, isOff, setOff, showAgain } = useTips();
  const { isAdmin } = useUser();
  const features = useServerOffer();
  const wide = useWideLayout();
  const isSimple = useSimpleView();
  const isUnread = (page: TourPage) =>
    seen !== undefined && !isOff && tipsOf(page).every(({ key }) => !seen.has(key));
  const shownPages = pages.filter(({ page }) => page !== 'server' || isAdmin);
  return (
    <SettingsPage title={t('help.title')}>
      <Section title={t('help.questions')}>
        <View>
          <Question title={t('help.settings')}>
            <Text>{t('help.settingsAnswer')}</Text>
          </Question>
          <Question title={t('help.phone')}>
            <Text>{t('help.phoneAnswer')}</Text>
            <ConnectPhone publicUrl="" />
          </Question>
          <Question title={t('help.together')}>
            <Text>{t('help.togetherAnswer')}</Text>
            <View style={styles.row}>
              <Button
                label={t('household.title')}
                onPress={() => router.push('/settings/household')}
              />
            </View>
          </Question>
          <Question title={t('help.easier')}>
            <Text>{t('help.easierAnswer')}</Text>
            <View style={styles.links}>
              <Button
                label={t('household.title')}
                onPress={() => router.push('/settings/household')}
              />
              <Button
                label={t('settings.display')}
                onPress={() => router.push('/settings/display')}
              />
            </View>
          </Question>
          <Question title={t('help.offline')}>
            <Text>{t('help.offlineAnswer')}</Text>
          </Question>
          <Question title={t('help.takeAlong')}>
            <Text>{t('help.takeAlongAnswer')}</Text>
            <View style={styles.row}>
              <Button label={t('data.title')} onPress={() => router.push('/settings/data')} />
            </View>
          </Question>
          <Question title={t('help.deleted')}>
            <Text>{t('help.deletedAnswer')}</Text>
          </Question>
          <Question title={t('help.warning')}>
            <Text>{t('help.warningAnswer')}</Text>
          </Question>
          <Question title={t(features?.ai ? 'help.ai' : 'help.noAi')}>
            <Text>{t(features?.ai ? 'help.aiAnswer' : 'help.noAiAnswer')}</Text>
          </Question>
          {features?.apiKeys ? (
            <Question title={t('help.programs')}>
              <Text>{t('help.programsAnswer')}</Text>
              <View style={styles.row}>
                <Button
                  label={t('apiKeys.title')}
                  onPress={() => router.push('/settings/api-keys')}
                />
              </View>
            </Question>
          ) : null}
          {isAdmin ? (
            <Question title={t('help.server')}>
              <Text>{t('help.serverAnswer')}</Text>
              <View style={styles.row}>
                <Button
                  label={t('serverAdmin.title')}
                  onPress={() => router.push('/settings/server')}
                />
              </View>
            </Question>
          ) : null}
        </View>
      </Section>

      {/* The simple view has no tours, they explain what it leaves out. */}
      {isSimple ? null : (
        <Section title={t('help.tours')} help={t('help.toursHelp')}>
          <Switch label={t('help.showTours')} value={!isOff} onChange={(on) => setOff(!on)} />
          <View>
            {shownPages.map(({ page, icon, label, path }) => (
              <ListRow
                key={page}
                icon={icon}
                label={t(label)}
                value={isUnread(page) ? t('help.nextTime') : t('help.again')}
                onPress={() => {
                  showAgain(page);
                  if (path) router.navigate(path);
                }}
              />
            ))}
          </View>
          <View style={styles.row}>
            <Button label={t('help.allAgain')} onPress={() => showAgain()} />
          </View>
        </Section>
      )}

      {isWeb && wide ? (
        <Section title={t('help.keys')}>
          <View>
            {shortcuts.map(({ keys, label }) => (
              <ListRow key={keys} label={t(label)} value={keys} />
            ))}
            <ListRow label={t('help.keySteps')} value={t('help.arrowKeys')} />
          </View>
        </Section>
      ) : null}

      <Section title={t('help.about')}>
        <Text>{t('help.createdBy', { name: CREATOR.name })}</Text>
        <View style={styles.links}>
          <Button
            label={t('help.creator', { name: CREATOR.name })}
            onPress={() => void Linking.openURL(CREATOR.url)}
          />
          <Button label={t('help.code')} onPress={() => void Linking.openURL(CODE_URL)} />
        </View>
      </Section>
    </SettingsPage>
  );
}

function Question({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  const [isOpen, setOpen] = useState(false);
  return (
    <View style={[styles.question, { borderBottomColor: colors.rowLine }]}>
      <Pressable
        role="button"
        aria-expanded={isOpen}
        onPress={() => setOpen(!isOpen)}
        style={styles.toggle}
      >
        <Text variant={isOpen ? 'bodyBold' : 'body'} style={styles.grow}>
          {title}
        </Text>
        <Icon name={isOpen ? 'chevronDown' : 'forward'} size={18} color="inkMuted" />
      </Pressable>
      {isOpen ? <View style={styles.answer}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  grow: { flex: 1 },
  question: { borderBottomWidth: 1 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56 },
  answer: { gap: space.md, paddingBottom: space.lg },
});
