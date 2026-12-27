import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSimpleView, useTheme } from '@/theme/theme';
import { radius, space } from '@/theme/tokens';
import { TimerDock } from '@/features/timers/TimerDock';
import { Icon, Text, useSpot, useWideLayout, type IconName } from '@/ui';

interface Item {
  name: string;
  icon: IconName;
  label: string;
}
const items = [
  { name: '(recipes)', icon: 'recipes', label: 'nav.recipes' },
  { name: 'plan', icon: 'plan', label: 'nav.plan' },
  { name: 'shopping', icon: 'shopping', label: 'nav.shopping' },
  { name: 'pantry', icon: 'pantry', label: 'nav.pantry' },
] as const satisfies readonly Item[];
const simpleItems = [
  { name: 'today', icon: 'home', label: 'nav.today' },
  { name: '(recipes)', icon: 'recipes', label: 'nav.recipes' },
  { name: 'shopping', icon: 'shopping', label: 'nav.shopping' },
] as const satisfies readonly Item[];
const useItems = () => (useSimpleView() ? simpleItems : items);

interface NavBarProps {
  active: string;
  onSelect: (name: string) => void;
}

export function NavBar(props: NavBarProps) {
  return useWideLayout() ? <Sidebar {...props} /> : <BottomBar {...props} />;
}

function BottomBar({ active, onSelect }: NavBarProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      ref={useSpot('nav')}
      collapsable={false}
      role="navigation"
      aria-label={t('nav.label')}
      style={[
        styles.bottom,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
          paddingBottom: Math.max(insets.bottom, space.sm),
        },
      ]}
    >
      {useItems().map((item) => {
        const selected = item.name === active;
        return (
          <Pressable
            key={item.name}
            role="link"
            aria-current={selected ? 'page' : undefined}
            onPress={() => onSelect(item.name)}
            style={styles.bottomItem}
          >
            <Icon name={item.icon} size={24} color={selected ? 'accent' : 'inkMuted'} />
            <Text
              variant="meta"
              // Four words side by side, larger ones would run into each other.
              maxFontSizeMultiplier={1.4}
              color={selected ? 'accent' : 'inkMuted'}
              style={selected && styles.selected}
            >
              {t(item.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Sidebar({ active, onSelect }: NavBarProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      role="navigation"
      aria-label={t('nav.label')}
      style={[styles.sidebar, { borderRightColor: colors.line, paddingTop: insets.top + space.xl }]}
    >
      <Text variant="title" role="none" style={styles.wordmark}>
        Kirja
      </Text>
      <View ref={useSpot('nav')} collapsable={false} style={styles.sidebarItems}>
        {useItems().map((item) => (
          <SidebarItem
            key={item.name}
            icon={item.icon}
            label={t(item.label)}
            selected={item.name === active}
            onPress={() => onSelect(item.name)}
          />
        ))}
      </View>
      <View style={styles.spacer} />
      <TimerDock wide />
      <SidebarItem
        icon="person"
        label={t('nav.settings')}
        selected={active === 'settings'}
        onPress={() => onSelect('settings')}
      />
    </View>
  );
}

interface SidebarItemProps {
  icon: IconName;
  label: string;
  selected: boolean;
  onPress: () => void;
}

function SidebarItem({ icon, label, selected, onPress }: SidebarItemProps) {
  const { colors } = useTheme();
  return (
    <Pressable
      role="link"
      aria-current={selected ? 'page' : undefined}
      onPress={onPress}
      style={[styles.sidebarItem, selected && { backgroundColor: colors.chip }]}
    >
      <Icon name={icon} color={selected ? 'accent' : 'inkMuted'} />
      <Text variant={selected ? 'bodyBold' : 'body'}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bottom: { flexDirection: 'row', borderTopWidth: 1, paddingTop: space.sm },
  bottomItem: { flex: 1, alignItems: 'center', gap: space.xs, minHeight: 48 },
  selected: { fontFamily: 'AtkinsonHyperlegibleNext_700Bold' },
  sidebar: {
    width: 220,
    borderRightWidth: 1,
    paddingHorizontal: space.md,
    paddingBottom: space.xl,
    gap: space.xs,
  },
  wordmark: { paddingHorizontal: space.md, paddingBottom: space.lg },
  sidebarItems: { gap: space.xs },
  sidebarItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.control,
  },
  spacer: { flex: 1 },
});
