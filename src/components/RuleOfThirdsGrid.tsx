import { StyleSheet, View } from 'react-native';

import { colors } from '@/constants/colors';

export interface RuleOfThirdsGridProps {
  visible?: boolean;
}

/**
 * Rule-of-thirds overlay rendered with pure Views so it stays lightweight and
 * never intercepts touch events intended for tap-to-focus.
 */
export function RuleOfThirdsGrid({ visible = true }: RuleOfThirdsGridProps) {
  if (!visible) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[styles.verticalLine, styles.firstThirdX]} />
      <View style={[styles.verticalLine, styles.secondThirdX]} />
      <View style={[styles.horizontalLine, styles.firstThirdY]} />
      <View style={[styles.horizontalLine, styles.secondThirdY]} />
    </View>
  );
}

const styles = StyleSheet.create({
  verticalLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: colors.gridLine,
  },
  horizontalLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.gridLine,
  },
  firstThirdX: {
    left: '33.333%',
  },
  secondThirdX: {
    left: '66.666%',
  },
  firstThirdY: {
    top: '33.333%',
  },
  secondThirdY: {
    top: '66.666%',
  },
});
