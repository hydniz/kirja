import {
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
  type ComponentRef,
  type Ref,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type BlurEvent,
  type TextInputProps,
} from 'react-native';
import { useTheme, useType } from '@/theme/theme';
import { radius, space, touch } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { Label, type Need } from './Label';
import { Text } from './Text';

export type InputHandle = ComponentRef<typeof TextInput>;

export interface InputProps extends Omit<TextInputProps, 'style' | 'onBlur'> {
  /** Without an event when the field disappears while someone types in it. */
  onBlur?: (event?: BlurEvent) => void;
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
  help?: string;
}

export function Input({
  ref,
  label,
  hideLabel,
  icon,
  error,
  multiline,
  minHeight,
  need,
  check,
  alignEnd,
  help,
  ...props
}: InputProps) {
  const { t } = useTranslation();
  const { colors, scheme } = useTheme();
  const font = useType('body');
  const input = useRef<InputHandle>(null);
  useImperativeHandle(ref, () => input.current!);
  const [focused, setFocused] = useState(false);
  // A dialog that closes takes the field away without a blur, what was typed counts all the same.
  const leave = useEffectEvent(() => {
    if (focused) props.onBlur?.();
  });
  useEffect(() => () => leave(), []);
  return (
    <View style={styles.field}>
      {hideLabel ? null : <Label text={label} need={need} check={check} help={help} />}
      <View
        style={[
          styles.box,
          {
            backgroundColor: colors.surface,
            borderColor: error
              ? colors.danger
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
          ref={input}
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
            font,
            styles.input,
            multiline && styles.multilineInput,
            alignEnd && styles.alignEnd,
            { color: colors.ink },
          ]}
        />
        {icon === 'search' && props.value ? (
          <Pressable
            role="button"
            aria-label={t('common.clearSearch')}
            onPress={() => {
              props.onChangeText?.('');
              input.current?.focus();
            }}
            style={styles.clear}
          >
            <Icon name="close" size={16} color="inkMuted" />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text variant="meta" color="danger" role="alert">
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
  // As wide as a finger needs, up to the edge of the field.
  clear: {
    width: touch,
    height: touch - 2,
    marginRight: -14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The surrounding box shows the focus, the browser outline would double it.
  input: { flex: 1, minWidth: 0, paddingVertical: 0, outlineStyle: 'none' as 'solid' },
});
