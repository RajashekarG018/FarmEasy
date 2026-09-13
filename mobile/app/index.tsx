import { Redirect } from 'expo-router';
import { useAuth } from '@/contexts/auth-context';
import { View, ActivityIndicator } from 'react-native';

export default function Index() {
  const { session, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#2E7D32" />
      </View>
    );
  }

  return <Redirect href={(session ? '/(tabs)' : '/(auth)/login') as any} />;
}
