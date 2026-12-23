import { StyleSheet, View } from 'react-native';
import { Path, Svg } from 'react-native-svg';
import { encode } from 'uqr';
import { radius } from '@/theme/tokens';

/** Black on white in both themes, not every camera reads it the other way round. */
export function QrCode({
  text,
  label,
  size = 200,
}: {
  text: string;
  label: string;
  size?: number;
}) {
  const { data, size: cells } = encode(text, { border: 3 });
  const path = data
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : '')))
    .join('');
  return (
    <View role="img" aria-label={label} style={[styles.code, { width: size, height: size }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${cells} ${cells}`}>
        <Path d={path} fill="#000000" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  code: { backgroundColor: '#FFFFFF', borderRadius: radius.control, overflow: 'hidden' },
});
