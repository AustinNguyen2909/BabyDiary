import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Platform, Pressable, StyleSheet, Text } from "react-native";

import { todayISO } from "@/lib/age";
import { theme } from "@/theme";

// Android's picker is an imperative dialog; iOS renders inline.
export function DateField({
  label, testID, value, onChange, maximumDate,
}: {
  label: string; testID: string; value: Date; onChange: (d: Date) => void; maximumDate?: Date;
}) {
  if (Platform.OS !== "android") {
    return (
      <DateTimePicker
        accessibilityLabel={label}
        value={value}
        mode="date"
        maximumDate={maximumDate}
        onValueChange={(_, d) => onChange(d)}
        style={styles.picker}
      />
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.dateButton}
      onPress={() =>
        DateTimePickerAndroid.open({
          value, mode: "date", maximumDate, onValueChange: (_, d) => onChange(d),
        })
      }
    >
      <Text style={styles.body}>{todayISO(value)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 16, color: theme.text },
  dateButton: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: theme.white,
    alignSelf: "flex-start",
  },
  picker: { alignSelf: "flex-start" },
});
