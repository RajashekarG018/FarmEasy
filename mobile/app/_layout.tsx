import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import 'react-native-reanimated';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { AuthProvider, useAuth } from '@/contexts/auth-context';
import { Colors } from '@/constants/theme';
import { UserRole } from '@/types/user-role';

export const unstable_settings = {
  anchor: '(tabs)',
};

function RootNavigation() {
  const { session, role, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const colorScheme = useColorScheme() ?? 'light';
  const theme = Colors[colorScheme];

  useEffect(() => {
    if (loading) return;

    const activeGroup = segments[0];
    const homeRouteByRole: Record<UserRole, string> = {
      farmer: '/(tabs)',
      shopkeeper: '/(shopkeeper)',
      admin: '/(admin)',
    };
    const allowedRoutesByRole: Record<UserRole, string[]> = {
      // Crop checking is a farmer flow outside the tab navigator.
      farmer: ['(tabs)', 'crop-check', 'modal'],
      shopkeeper: ['(shopkeeper)'],
      admin: ['(admin)'],
    };

    if (!session && activeGroup !== '(auth)') {
      // Redirect to login if user is not authenticated
      router.replace('/(auth)/login' as any);
    } else if (session && !allowedRoutesByRole[role].includes(activeGroup ?? '')) {
      router.replace(homeRouteByRole[role] as any);
    }
  }, [session, role, loading, segments, router]);

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="(shopkeeper)" options={{ headerShown: false }} />
        <Stack.Screen name="(admin)" options={{ headerShown: false }} />
      <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Details', headerShown: true }} />
    </Stack>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <AuthProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <RootNavigation />
        <StatusBar style="auto" />
      </ThemeProvider>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
