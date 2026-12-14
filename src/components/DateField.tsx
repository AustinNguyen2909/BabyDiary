import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Platform, Pressable, Text } from "react-native";

import { Icon } from "@/components/ui";
import { fmtDate, lang } from "@/i18n/device";
import { todayISO } from "@/lib/age";
import { makeStyles, radius, type, useTheme } from "@/theme";

// Android's picker is an imperative dialog; iOS renders inline.
export function DateField({
  label, testID, value, onChange, maximumDate,
}: {
  label: string; testID: string; value: Date; onChange: (d: Date) => void; maximumDate?: Date;
}) {
  const styles = useStyles();
  const { tokens: t, isDark } = useTheme();
  if (Platform.OS !== "android") {
    return (
      <DateTimePicker
        accessibilityLabel={label}
        value={value}
        mode="date"
        maximumDate={maximumDate}
        onValueChange={(_, d) => onChange(d)}
        themeVariant={isDark ? "dark" : "light"}
        locale={lang}
        accentColor={t.primary}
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
      <Icon name="calendar" size={18} color={t.primary} />
      <Text style={styles.body}>{fmtDate(todayISO(value), { year: "numeric", month: "long", day: "numeric" })}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  body: { ...type.body, ...type.num, color: t.text },
  dateButton: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: t.border,
    backgroundColor: t.surfaceAlt,
    alignSelf: "flex-start",
  },
  picker: { alignSelf: "flex-start" },
}));
