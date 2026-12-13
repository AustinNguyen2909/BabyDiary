import { Text, View } from "react-native";

import { theme } from "@/theme";

export default function Calendar() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.bg }}>
      <Text style={{ fontSize: 16, color: theme.text }}>Calendar coming soon</Text>
    </View>
  );
}
