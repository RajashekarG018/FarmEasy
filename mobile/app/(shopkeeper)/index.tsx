import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { Colors } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';

export default function ShopkeeperHome() {
  const theme = Colors[useColorScheme() ?? 'light'];
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();

  return (
    <View style={[styles.container, { backgroundColor: theme.background, paddingTop: insets.top }]}>
      <Text style={[styles.title, { color: theme.text }]}>Shopkeeper Mode</Text>
      <Text style={[styles.message, { color: theme.subtext }]}>
        The Shopkeeper dashboard is currently under construction. Please check back later.
      </Text>
      <TouchableOpacity 
        style={[styles.button, { backgroundColor: theme.primary }]} 
        onPress={() => signOut()}
      >
        <Text style={styles.buttonText}>Sign Out & Go Back</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 24, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 24, fontWeight: '800', marginBottom: 12 },
  message: { fontSize: 16, textAlign: 'center', marginBottom: 32, lineHeight: 24 },
  button: { paddingVertical: 14, paddingHorizontal: 24, borderRadius: 12 },
  buttonText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
});
