// Accept-invite screen.
//
// Opened when the employee taps an invite link. The backend exposes
// /api/v1/invites/{token} (public) and /api/v1/invites/{token}/accept;
// this screen calls both, then signs the user in and routes to Home.

import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useRoute, RouteProp } from "@react-navigation/native";

import { API_BASE, apiPost } from "@/api";
import { useAuth } from "@/store";
import type { RootStackParamList } from "@/navigation";

type R = RouteProp<RootStackParamList, "AcceptInvite">;

type InviteDetails = {
  organization_id: string;
  organization_name: string;
  employee_id: string;
  employee_name: string;
  email: string | null;
  phone: string | null;
  expires_at: string;
  accepted: boolean;
  revoked: boolean;
};

type AcceptResponse = {
  user_id: string;
  employee_id: string;
  organization_id: string;
};

// The accept endpoint returns the user_id, employee_id, and org_id. We
// then need to log the new user in to get a JWT. Since we don't have
// the password on the server side, the simplest pattern is: the screen
// asks the user to enter their password twice (once for accept, once
// for login). To keep it simple, we just log them in with the same
// password.
export function AcceptInviteScreen() {
  const route = useRoute<R>();
  const token = route.params.token;
  const login = useAuth((s) => s.login);

  const [details, setDetails] = useState<InviteDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resp = await fetch(`${API_BASE}/invites/${token}`);
        if (!resp.ok) {
          const body = (await resp.json().catch(() => null)) as {
            error?: { message: string };
          } | null;
          throw new Error(
            body?.error?.message ?? `Failed to load invite (${resp.status})`
          );
        }
        const data = (await resp.json()) as InviteDetails;
        if (!cancelled) {
          setDetails(data);
          if (data.email) setEmail(data.email);
          if (data.phone) setPhone(data.phone);
          if (data.employee_name) setFullName(data.employee_name);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load invite"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function onSubmit() {
    if (!details) return;
    setSubmitting(true);
    setError(null);
    try {
      // 1. accept the invite (creates the user + links the employee)
      const accept = await apiPost<AcceptResponse>(
        `/invites/${token}/accept`,
        {
          email: email || undefined,
          phone: phone || undefined,
          password,
          full_name: fullName,
        }
      );

      // 2. sign in as the new user
      await login(email || phone || "", password);

      Alert.alert(
        "Welcome",
        `Your account is linked to ${accept.employee_id.slice(0, 8)} at ${details.organization_name}.`,
        [{ text: "OK" }]
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to accept invite"
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#fff" />
        <Text style={styles.muted}>Loading invite...</Text>
      </View>
    );
  }

  if (error && !details) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Invite error</Text>
        <Text style={styles.error}>{error}</Text>
      </View>
    );
  }

  if (!details) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>No invite details.</Text>
      </View>
    );
  }

  if (details.accepted) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Already accepted</Text>
        <Text style={styles.muted}>
          This invite has already been used. Please sign in.
        </Text>
      </View>
    );
  }

  if (details.revoked) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Revoked</Text>
        <Text style={styles.muted}>
          This invite has been revoked by your administrator.
        </Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Join {details.organization_name}</Text>
        <Text style={styles.muted}>
          You're being invited to clock in as{" "}
          <Text style={styles.bold}>{details.employee_name}</Text>.
        </Text>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.field}>
          <Text style={styles.label}>Full name</Text>
          <TextInput
            value={fullName}
            onChangeText={setFullName}
            style={styles.input}
            autoComplete="name"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            style={styles.input}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            placeholder="you@example.com"
            placeholderTextColor="#777"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Phone</Text>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            style={styles.input}
            autoComplete="tel"
            keyboardType="phone-pad"
            placeholder="+1 555 123 4567"
            placeholderTextColor="#777"
          />
        </View>

        <Text style={styles.mutedSmall}>
          Provide at least one of email or phone.
        </Text>

        <View style={styles.field}>
          <Text style={styles.label}>Password</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            style={styles.input}
            secureTextEntry
            autoComplete="password-new"
            placeholder="At least 8 characters"
            placeholderTextColor="#777"
          />
        </View>

        <TouchableOpacity
          style={[styles.button, submitting && styles.buttonDisabled]}
          onPress={onSubmit}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Create account</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0b0b10" },
  scroll: { padding: 20 },
  center: {
    flex: 1,
    backgroundColor: "#0b0b10",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  title: { color: "#e7e7ee", fontSize: 22, fontWeight: "600" },
  bold: { fontWeight: "600", color: "#e7e7ee" },
  muted: { color: "#9a9aae", fontSize: 14, marginTop: 4 },
  mutedSmall: { color: "#9a9aae", fontSize: 12, marginTop: 4 },
  error: {
    color: "#f87171",
    fontSize: 13,
    marginTop: 12,
    padding: 8,
    backgroundColor: "#3f1212",
    borderRadius: 8,
  },
  field: { marginTop: 14 },
  label: { color: "#9a9aae", fontSize: 12, marginBottom: 4 },
  input: {
    borderColor: "#23232d",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#e7e7ee",
    fontSize: 16,
  },
  button: {
    marginTop: 24,
    backgroundColor: "#6c8cff",
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center",
  },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: "#fff", fontWeight: "600", fontSize: 15 },
});
