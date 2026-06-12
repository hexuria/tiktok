import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { apiGet } from "@/api";
import { useAuth } from "@/store";
import { startBackgroundArrivalWatcher } from "@/native/backgroundLocation";
import type { WorkSite, AttendanceEvent } from "@/types";
import type { RootStackParamList } from "@/navigation";

type Nav = NativeStackNavigationProp<RootStackParamList, "Home">;

export function HomeScreen() {
  const navigation = useNavigation<Nav>();
  const user = useAuth((s) => s.user);
  const logout = useAuth((s) => s.logout);

  const [sites, setSites] = useState<WorkSite[]>([]);
  const [recent, setRecent] = useState<AttendanceEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [arrivals, setArrivals] = useState<
    { site_id: string; at: string }[]
  >([]);

  useEffect(() => {
    let watcher: { stop: () => void } | null = null;
    let cancelled = false;
    (async () => {
      const loaded = await load();
      if (cancelled) return;
      const loadedSites = loaded?.sites ?? [];
      if (loadedSites.length > 0) {
        watcher = await startBackgroundArrivalWatcher(
          loadedSites,
          (site, _pos) => {
            setArrivals((prev) => [
              { site_id: site.id, at: new Date().toISOString() },
              ...prev,
            ]);
            Alert.alert(
              "Arrived at " + site.name,
              "Tap to clock in now.",
              [
                { text: "Later", style: "cancel" },
                {
                  text: "Clock in",
                  onPress: () =>
                    navigation.navigate("ClockIn", { siteId: site.id }),
                },
              ]
            );
          }
        );
      }
    })();
    return () => {
      cancelled = true;
      if (watcher) watcher.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function load(): Promise<{ sites: WorkSite[] } | undefined> {
    setLoading(true);
    try {
      const orgs = await apiGet<{ items: { id: string }[] }>("/me/organizations");
      const orgId = orgs.items[0]?.id;
      if (!orgId) {
        setSites([]);
        setRecent([]);
        return undefined;
      }
      const [sitesResp, eventsResp] = await Promise.all([
        apiGet<{ items: WorkSite[] }>(`/organizations/${orgId}/work-sites`),
        apiGet<{ items: AttendanceEvent[] }>(
          `/attendance/events?organization_id=${orgId}&limit=20`
        ),
      ]);
      setSites(sitesResp.items);
      setRecent(eventsResp.items);
      return { sites: sitesResp.items };
    } catch (err) {
      Alert.alert(
        "Failed to load",
        err instanceof Error ? err.message : "Unknown error"
      );
      return undefined;
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View>
          <Text style={styles.hello}>Hi, {user?.full_name ?? "there"}</Text>
          <Text style={styles.muted}>Pick a site to clock in</Text>
        </View>
        <TouchableOpacity
          onPress={() => {
            logout();
          }}
        >
          <Text style={styles.link}>Log out</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => navigation.navigate("History")}>
          <Text style={styles.link}>View full history</Text>
        </TouchableOpacity>
      </View>

      {arrivals.length > 0 && (
        <View style={styles.arrivalBanner}>
          <Text style={styles.bannerTitle}>
            {arrivals.length} arrival{arrivals.length > 1 ? "s" : ""} today
          </Text>
          <Text style={styles.muted}>
            {arrivals[0].at
              ? new Date(arrivals[0].at).toLocaleString()
              : "recently"}
          </Text>
        </View>
      )}

      <FlatList
        data={sites}
        keyExtractor={(s) => s.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={load} tintColor="#fff" />
        }
        ListHeaderComponent={
          recent.length > 0 ? (
            <View>
              <Text style={styles.section}>Recent activity</Text>
              {recent.slice(0, 5).map((e) => (
                <View key={e.id} style={styles.row}>
                  <Text style={styles.eventType}>
                    {e.event_type.replace("_", " ")}
                  </Text>
                  <Text style={styles.muted}>
                    {new Date(e.captured_at).toLocaleString()} - risk{" "}
                    {e.overall_risk_score}
                  </Text>
                </View>
              ))}
              <Text style={styles.section}>Work sites</Text>
            </View>
          ) : (
            <Text style={styles.section}>Work sites</Text>
          )
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color="#fff" style={{ marginTop: 32 }} />
          ) : (
            <Text style={styles.muted}>
              No work sites configured for your org yet.
            </Text>
          )
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.site}
            onPress={() => navigation.navigate("ClockIn", { siteId: item.id })}
            accessibilityRole="button"
          >
            <Text style={styles.siteName}>{item.name}</Text>
            <Text style={styles.muted}>
              {item.center_lat.toFixed(4)}, {item.center_lng.toFixed(4)} -
              r={item.radius_m}m
            </Text>
            {item.address ? (
              <Text style={styles.muted}>{item.address}</Text>
            ) : null}
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0b0b10" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
    borderBottomColor: "#23232d",
    borderBottomWidth: 1,
  },
  hello: { color: "#e7e7ee", fontSize: 18, fontWeight: "600" },
  muted: { color: "#9a9aae", fontSize: 13 },
  link: { color: "#6c8cff", fontSize: 14 },
  navBar: { paddingHorizontal: 16, paddingBottom: 8 },
  arrivalBanner: {
    backgroundColor: "#1f2937",
    padding: 12,
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 8,
    borderColor: "#6c8cff",
    borderWidth: 1,
  },
  bannerTitle: { color: "#6c8cff", fontWeight: "600", fontSize: 13 },
  list: { padding: 16 },
  section: {
    color: "#9a9aae",
    fontSize: 12,
    textTransform: "uppercase",
    marginTop: 8,
    marginBottom: 8,
  },
  row: {
    backgroundColor: "#14141b",
    padding: 12,
    borderRadius: 8,
    marginBottom: 6,
    borderColor: "#23232d",
    borderWidth: 1,
  },
  eventType: { color: "#e7e7ee", fontWeight: "600", textTransform: "capitalize" },
  site: {
    backgroundColor: "#14141b",
    padding: 14,
    borderRadius: 10,
    marginBottom: 8,
    borderColor: "#23232d",
    borderWidth: 1,
  },
  siteName: { color: "#e7e7ee", fontSize: 16, fontWeight: "600" },
});
