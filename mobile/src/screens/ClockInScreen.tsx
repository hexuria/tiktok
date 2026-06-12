import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";

import { apiGet, apiPost, uploadToUrl } from "@/api";
import { useAuth } from "@/store";
import {
  ensureLocationPermission,
  requestCurrentPosition,
  type GpsPosition,
} from "@/native/geolocation";
import {
  captureSelfie,
  ensureCameraPermission,
  type CapturedSelfie,
} from "@/native/camera";
import { detectMockLocation, getDeviceInfo } from "@/native/device";
import type { ClockEventResult, WorkSite } from "@/types";
import type { RootStackParamList } from "@/navigation";

type R = RouteProp<RootStackParamList, "ClockIn">;

export function ClockInScreen() {
  const navigation = useNavigation();
  const route = useRoute<R>();
  const { siteId } = route.params;
  const userId = useAuth((s) => s.user?.id) ?? "";

  const [site, setSite] = useState<WorkSite | null>(null);
  const [position, setPosition] = useState<GpsPosition | null>(null);
  const [selfie, setSelfie] = useState<CapturedSelfie | null>(null);
  const [phase, setPhase] = useState<"idle" | "submitting" | "done">("idle");
  const [result, setResult] = useState<ClockEventResult | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const orgs = await apiGet<{ items: { id: string }[] }>("/me/organizations");
        const orgId = orgs.items[0]?.id;
        if (!orgId) return;
        const sites = await apiGet<{ items: WorkSite[] }>(
          `/organizations/${orgId}/work-sites`
        );
        setSite(sites.items.find((s) => s.id === siteId) ?? null);
      } catch (err) {
        Alert.alert(
          "Failed to load site",
          err instanceof Error ? err.message : "Unknown error"
        );
      }
    })();
  }, [siteId]);

  async function onStart() {
    setPhase("submitting");
    try {
      const locGranted = await ensureLocationPermission();
      if (!locGranted) {
        Alert.alert("Location required", "Please grant location permission.");
        setPhase("idle");
        return;
      }
      const camGranted = await ensureCameraPermission();
      if (!camGranted) {
        Alert.alert("Camera required", "Please grant camera permission.");
        setPhase("idle");
        return;
      }

      const [gps, shot] = await Promise.all([
        requestCurrentPosition(),
        captureSelfie(),
      ]);
      setPosition(gps);
      setSelfie(shot);

      // 1. presign the selfie upload
      const presign = await apiPost<{
        upload_url: string;
        object_key: string;
        bucket: string;
      }>("/photos/presign-upload", {
        organization_id: site?.organization_id ?? "",
        employee_id: userId,
        content_type: shot.contentType,
      });

      // 2. upload the selfie
      await uploadToUrl(presign.upload_url, shot.bytes, shot.contentType);

      // 3. submit the clock event
      const mock = await detectMockLocation();
      const device = getDeviceInfo();
      const event = await apiPost<ClockEventResult>("/attendance/events", {
        organization_id: site?.organization_id ?? "",
        employee_id: userId,
        event_type: "clock_in",
        captured_at: new Date().toISOString(),
        location: {
          lat: gps.lat,
          lng: gps.lng,
          accuracy_m: gps.accuracy_m,
        },
        selected_work_site_id: site?.id,
        selfie: {
          bucket: presign.bucket,
          object_key: presign.object_key,
          content_type: shot.contentType,
        },
        device,
        anti_cheat: {
          vpn: { risk_score: 0, result: "pass" },
          mock_location: {
            is_mock_location: mock.is_mock_location,
            developer_options_enabled: mock.developer_options_enabled,
            provider_name: mock.provider_name,
            risk_score: mock.risk_score,
            result: "pass",
          },
          device_integrity: { risk_score: 0, result: "pass" },
        },
      });
      setResult(event);
      setPhase("done");
    } catch (err) {
      Alert.alert(
        "Clock in failed",
        err instanceof Error ? err.message : "Unknown error"
      );
      setPhase("idle");
    }
  }

  if (phase === "done" && result) {
    const color =
      result.verdict === "accepted"
        ? "#22c55e"
        : result.verdict === "accepted_with_review"
        ? "#f59e0b"
        : "#ef4444";
    return (
      <View style={styles.root}>
        <Text style={[styles.title, { color }]}>{verdictLabel(result.verdict)}</Text>
        <Text style={styles.muted}>{site?.name}</Text>

        <View style={styles.row}>
          <Text style={styles.rowLabel}>Geofence</Text>
          <Text style={styles.rowValue}>{result.geofence.result}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Distance</Text>
          <Text style={styles.rowValue}>
            {result.geofence.distance_m?.toFixed(1) ?? "?"} m
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Overall risk</Text>
          <Text style={styles.rowValue}>{result.risk.overall}</Text>
        </View>
        {result.risk.flags.length > 0 ? (
          <Text style={styles.flags}>{result.risk.flags.join(" - ")}</Text>
        ) : null}

        <TouchableOpacity
          style={styles.button}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.buttonText}>Done</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Text style={styles.title}>Clock in</Text>
      <Text style={styles.muted}>{site?.name ?? "Loading..."}</Text>
      {position ? (
        <Text style={styles.muted}>
          GPS {position.lat.toFixed(4)}, {position.lng.toFixed(4)} (±
          {position.accuracy_m.toFixed(0)} m)
        </Text>
      ) : (
        <Text style={styles.muted}>GPS not yet captured</Text>
      )}

      <View style={{ flex: 1 }} />

      <TouchableOpacity
        style={[styles.button, phase === "submitting" && styles.buttonDisabled]}
        onPress={onStart}
        disabled={phase === "submitting"}
      >
        {phase === "submitting" ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Capture selfie + clock in</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

function verdictLabel(v: ClockEventResult["verdict"]): string {
  if (v === "accepted") return "Clocked in";
  if (v === "accepted_with_review") return "Clocked in (needs review)";
  return "Rejected";
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0b0b10", padding: 20 },
  title: { color: "#e7e7ee", fontSize: 22, fontWeight: "600", marginBottom: 4 },
  muted: { color: "#9a9aae", fontSize: 13, marginTop: 4 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 10,
    borderBottomColor: "#23232d",
    borderBottomWidth: 1,
    marginTop: 12,
  },
  rowLabel: { color: "#9a9aae" },
  rowValue: { color: "#e7e7ee", fontWeight: "600" },
  flags: { color: "#fbbf24", marginTop: 12, fontSize: 12 },
  button: {
    backgroundColor: "#6c8cff",
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: "center",
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: "#fff", fontWeight: "600", fontSize: 15 },
});
