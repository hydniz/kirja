import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type TextStyle,
} from 'react-native';
import type { Ref } from 'react';
import { isWeb } from '@/lib/platform';
import { useTheme, useType } from '@/theme/theme';
import type { Palette } from '@/theme/tokens';
import type { InputHandle } from '@/ui';
import type { Span } from './highlight';

interface RichInputProps extends Omit<TextInputProps, 'style' | 'value'> {
  label: string;
  value: string;
  spans: readonly Span[];
  bold?: boolean;
  ref?: Ref<InputHandle>;
}

/** Only colors and lines: bold letters are wider and would move the text under the cursor. */
function styleOf(kind: Span['kind'], colors: Palette): TextStyle | undefined {
  switch (kind) {
    case 'amount':
      return { backgroundColor: colors.chip };
    case 'token':
      return { backgroundColor: colors.accentSoft, color: colors.accent };
    case 'detail':
      return { color: colors.inkMuted };
    case 'ingredient':
      return {
        textDecorationLine: 'underline',
        textDecorationStyle: 'dotted',
        textDecorationColor: colors.lineStrong,
      };
    case 'unsure':
      return {
        textDecorationLine: 'underline',
        textDecorationStyle: 'dashed',
        textDecorationColor: colors.warning,
      };
    default:
      return undefined;
  }
}

/** A text field that grows with its text and marks parts of it while someone types. */
export function RichInput({ label, value, spans, bold, ref, ...props }: RichInputProps) {
  const { colors, scheme } = useTheme();
  const type = useType(bold ? 'bodyBold' : 'body');
  const font = [type, { color: colors.ink }, styles.text];
  const marked = spans.map((span, index) => (
    <Text key={index} style={styleOf(span.kind, colors)}>
      {span.text}
    </Text>
  ));
  const input = {
    ...props,
    ref,
    'aria-label': label,
    multiline: true,
    scrollEnabled: false,
    keyboardAppearance: scheme,
    placeholderTextColor: colors.inkMuted,
  };
  // Native text fields can show styled text themselves.
  if (!isWeb) {
    return (
      <TextInput {...input} style={[font, styles.native]}>
        {marked}
      </TextInput>
    );
  }
  // In browsers the styled text lies under a field with invisible letters and sets its height.
  return (
    <View style={styles.frame}>
      <Text aria-hidden style={font}>
        {marked}
        {value === '' || value.endsWith('\n') ? ' ' : null}
      </Text>
      <TextInput
        {...input}
        value={value}
        style={[
          font,
          StyleSheet.absoluteFill,
          styles.invisible,
          { caretColor: colors.ink } as TextStyle,
          value === '' ? null : { color: 'transparent' },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1 },
  text: { paddingVertical: 10, paddingHorizontal: 0 },
  native: { flex: 1 },
  invisible: { outlineStyle: 'none' as 'solid', overflow: 'hidden' },
});
