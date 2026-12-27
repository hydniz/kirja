import { accents, displaySchema, type Display } from '@kirja/contracts';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { paletteOf, space, touch } from '@/theme/tokens';
import { Field, Icon, Switch, Tabs, Text } from '@/ui';

const sizes = displaySchema.shape.textSize.unwrap().unwrap().options;
const switches = ['simple', 'calm', 'contrast'] as const;

interface DisplayOptionsProps {
  value: Display;
  onChange: (values: Partial<Display>) => void;
  /** Only the most important ones, for the first setup. */
  short?: boolean;
}

/** Everything that makes Kirja easier to read and use. */
export function DisplayOptions({ value, onChange, short }: DisplayOptionsProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.form}>
      <Field label={t('display.textSize')} help={t('display.textSizeHelp')}>
        <Tabs
          label={t('display.textSize')}
          value={value.textSize}
          options={sizes.map((size) => ({ value: size, label: t(`display.${size}`) }))}
          onChange={(textSize) => onChange({ textSize })}
        />
      </Field>
      {short ? null : <AccentField value={value} onChange={onChange} />}
      {(short ? switches.slice(0, 1) : switches).map((key) => (
        <Switch
          key={key}
          label={t(`display.${key}`)}
          help={t(`display.${key}Help`)}
          value={value[key]}
          onChange={(on) => onChange({ [key]: on })}
        />
      ))}
    </View>
  );
}

/** The color of the most important buttons and of what is chosen. */
function AccentField({ value, onChange }: Pick<DisplayOptionsProps, 'value' | 'onChange'>) {
  const { t } = useTranslation();
  const { scheme } = useTheme();
  return (
    <Field label={t('display.accent')} help={t('display.accentHelp')}>
      <View role="radiogroup" aria-label={t('display.accent')} style={styles.accents}>
        {accents.map((accent) => {
          const isChosen = accent === value.accent;
          const palette = paletteOf(scheme, { contrast: value.contrast, accent });
          return (
            <Pressable
              key={accent}
              role="radio"
              aria-checked={isChosen}
              onPress={() => onChange({ accent })}
              style={styles.accent}
            >
              <View
                style={[styles.ring, { borderColor: isChosen ? palette.accent : 'transparent' }]}
              >
                <View style={[styles.dot, { backgroundColor: palette.accent }]}>
                  {isChosen ? <Icon name="check" size={18} color="accentInk" /> : null}
                </View>
              </View>
              <Text variant="meta" color={isChosen ? 'ink' : 'inkMuted'}>
                {t(`display.${accent}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Field>
  );
}

/** The options of this device, applied at once. */
export function DisplayOfDevice({ short }: { short?: boolean }) {
  const { display, changeDisplay } = useTheme();
  return <DisplayOptions value={display} onChange={changeDisplay} short={short} />;
}

const styles = StyleSheet.create({
  form: { gap: space.lg, maxWidth: 480 },
  accents: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  accent: { minWidth: 54, alignItems: 'center', gap: space.xs },
  ring: { padding: 2, borderWidth: 2, borderRadius: touch },
  dot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
