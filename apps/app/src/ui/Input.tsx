import { useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius, space, touch, type as typeScale } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Label, type Need } from './Label';
import { Text } from './Text';

export type InputHandle = ComponentRef<typeof TextInput>;

export interface InputProps extends Omit<TextInputProps, 'style'> {
  label: string;
  ref?: Ref<InputHandle>;
  /** Search fields show the label as placeholder and to screen readers only. */
  hideLabel?: boolean;
  icon?: IconName;
  error?: string;
  /** Room for longer texts. */
  minHeight?: number;
  need?: Need;
  /** Numbers in a column line up at their end. */
  alignEnd?: boolean;
  /** Filled in by a draft with little certainty. */
  check?: boolean;
}

export function Input({
  label,
  hideLabel,
  icon,
  error,
  multiline,
  minHeight,
  need,
  check,
  alignEnd,
  ...props
}: InputProps) {
  const { colors, scheme } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      {hideLabel ? null : <Label text={label} need={need} check={check} />}
      <View
        style={[
          styles.box,
          {
            backgroundColor: colors.surface,
            borderColor: error
              ? colors.accent
              : focused
                ? colors.ink
                : check
                  ? colors.warning
                  : colors.line,
          },
          multiline && styles.multiline,
          minHeight !== undefined && { minHeight },
        ]}
      >
        {icon ? <Icon name={icon} size={18} color="inkMuted" /> : null}
        <TextInput
          aria-label={label}
          aria-required={need === 'required' || undefined}
          placeholder={hideLabel ? label : undefined}
          placeholderTextColor={colors.inkMuted}
          keyboardAppearance={scheme}
          multiline={multiline}
          {...props}
          onFocus={(event) => {
            setFocused(true);
            props.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            props.onBlur?.(event);
          }}
          style={[
            typeScale.body,
            styles.input,
            multiline && styles.multilineInput,
            alignEnd && styles.alignEnd,
            { color: colors.ink },
          ]}
        />
      </View>
      {error ? (
        <Text variant="meta" color="accent" role="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: touch,
    paddingHorizontal: 14,
    borderRadius: radius.control,
    borderWidth: 1,
  },
  multiline: { alignItems: 'flex-start', paddingVertical: 10 },
  multilineInput: { alignSelf: 'stretch', minHeight: 69 },
  alignEnd: { textAlign: 'right' },
  // The surrounding box shows the focus, the browser outline would double it.
  input: { flex: 1, minWidth: 0, paddingVertical: 0, outlineStyle: 'none' as 'solid' },
});
