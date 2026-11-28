import React from 'react';
import {ActivityIndicator, StyleProp, StyleSheet, Text, TouchableOpacity, ViewStyle} from 'react-native';
import {colors} from '../theme';

type Props = {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function ActionButton({title, onPress, secondary, disabled, busy, style}: Props) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      activeOpacity={0.86}
      disabled={disabled || busy}
      onPress={onPress}
      style={[
        styles.button,
        secondary ? styles.secondary : styles.primary,
        (disabled || busy) && styles.disabled,
        style,
      ]}>
      {busy ? (
        <ActivityIndicator color={secondary ? colors.primary : '#FFFFFF'} />
      ) : (
        <Text style={[styles.label, secondary && styles.secondaryLabel]}>{title}</Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18},
  primary: {backgroundColor: colors.primary},
  secondary: {backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: '#D9E5FF'},
  disabled: {opacity: 0.55},
  label: {fontSize: 15, color: '#FFFFFF', fontWeight: '700'},
  secondaryLabel: {color: colors.primary},
});
