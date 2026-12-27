import { displaySchema, type Display } from '@kirja/contracts';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { space } from '@/theme/tokens';
import { Field, Switch, Tabs } from '@/ui';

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

/** The options of this device, applied at once. */
export function DisplayOfDevice({ short }: { short?: boolean }) {
  const { display, changeDisplay } = useTheme();
  return <DisplayOptions value={display} onChange={changeDisplay} short={short} />;
}

const styles = StyleSheet.create({ form: { gap: space.lg, maxWidth: 480 } });
