import { StyleSheet, Text, View } from "react-native";
import { colors } from "@/theme";

// Placeholder home screen. Real screens come from the design phase.
export default function Home() {
  return (
    <View style={styles.screen}>
      <Text style={styles.greeting}>Саламатсызбы!</Text>
      <Text style={styles.latin}>Salamatsyzby!</Text>
      <Text style={styles.caption}>Doske is getting ready.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper, gap: 8 },
  greeting: { fontSize: 32, fontWeight: "700", color: colors.ink },
  latin: { fontSize: 18, color: colors.brown },
  caption: { marginTop: 16, fontSize: 14, color: colors.inkMuted },
});
