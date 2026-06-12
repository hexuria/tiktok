import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { useAuth } from "@/store";

export function LoginScreen() {
  const login = useAuth((s) => s.login);
  const loading = useAuth((s) => s.loading);
  const error = useAuth((s) => s.error);

  const [email, setEmail] = useState("alice@example.com");
  const [password, setPassword] = useState("");

  async function onSubmit() {
    try {
      await login(email, password);
    } catch (err) {
      Alert.alert(
        "Login failed",
        err instanceof Error ? err.message : "Unknown error"
      );
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.card}>
        <Text style={styles.title}>TikTok Attendance</Text>
        <Text style={styles.subtitle}>Sign in to start your shift</Text>

        <Text style={styles.label}>Email</Text>
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          style={styles.input}
          placeholder="you@example.com"
          placeholderTextColor="#777"
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          style={styles.input}
          placeholder="••••••••"
          placeholderTextColor="#777"
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={onSubmit}
          disabled={loading}
          accessibilityRole="button"
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Sign in</Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#0b0b10",
    justifyContent: "center",
    padding: 16,
  },
  card: {
    backgroundColor: "#14141b",
    borderRadius: 16,
    padding: 24,
    borderColor: "#23232d",
    borderWidth: 1,
  },
  title: { color: "#e7e7ee", fontSize: 22, fontWeight: "600" },
  subtitle: { color: "#9a9aae", marginTop: 4, marginBottom: 16 },
  label: { color: "#9a9aae", fontSize: 12, marginTop: 12 },
  input: {
    marginTop: 4,
    borderColor: "#23232d",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#e7e7ee",
    fontSize: 16,
  },
  error: { color: "#f87171", marginTop: 12, fontSize: 13 },
  button: {
    marginTop: 20,
    backgroundColor: "#6c8cff",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: "#fff", fontWeight: "600" },
});
