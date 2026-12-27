import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/theme';
import { radius } from '@/theme/tokens';
import { Icon } from './Icon';

/** Only the box. The row around it is what can be tapped and what is read out. */
export function CheckBox({ isChecked }: { isChecked: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.box,
        { borderColor: isChecked ? colors.ink : colors.lineStrong },
        isChecked && { backgroundColor: colors.ink },
      ]}
    >
      {isChecked ? <Icon name="check" size={16} color="bg" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderRadius: radius.control,
  },
});
