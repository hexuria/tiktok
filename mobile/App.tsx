import React, { useEffect } from "react";

import { LoginScreen } from "@/screens/LoginScreen";
import { HomeScreen } from "@/screens/HomeScreen";
import { ClockInScreen } from "@/screens/ClockInScreen";
import { AttendanceHistoryScreen } from "@/screens/AttendanceHistoryScreen";
import { AcceptInviteScreen } from "@/screens/AcceptInviteScreen";
import { useAuth } from "@/store";
import { loadToken } from "@/auth";
import { startQueueFlusher } from "@/queueFlusher";

import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import type { LinkingOptions } from "@react-navigation/native";
import type { RootStackParamList } from "@/navigation";

const Stack = createNativeStackNavigator<RootStackParamList>();

const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ["tiktokattendance://"],
  config: {
    screens: {
      AcceptInvite: "invite/:token",
    },
  },
};

const darkTheme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    ...DefaultTheme.colors,
    primary: "#6c8cff",
    background: "#0b0b10",
    card: "#14141b",
    text: "#e7e7ee",
    border: "#23232d",
  },
};

export default function App() {
  const token = useAuth((s) => s.token);
  const hydrate = useAuth((s) => s.hydrate);

  useEffect(() => {
    loadToken().then(hydrate);
    startQueueFlusher();
  }, [hydrate]);

  return (
    <NavigationContainer theme={darkTheme} linking={linking}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: "#14141b" },
          headerTitleStyle: { color: "#e7e7ee" },
          headerTintColor: "#e7e7ee",
        }}
      >
        {token == null ? (
          <Stack.Screen
            name="Login"
            component={LoginScreen}
            options={{ headerShown: false }}
          />
        ) : (
          <>
            <Stack.Screen
              name="Home"
              component={HomeScreen}
              options={{ title: "TikTok Attendance" }}
            />
            <Stack.Screen
              name="ClockIn"
              component={ClockInScreen}
              options={{ title: "Clock In" }}
            />
            <Stack.Screen
              name="History"
              component={AttendanceHistoryScreen}
              options={{ title: "History" }}
            />
          </>
        )}
        <Stack.Screen
          name="AcceptInvite"
          component={AcceptInviteScreen}
          options={{ title: "Join organization", presentation: "modal" }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
