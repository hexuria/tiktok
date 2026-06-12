import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { apiGet } from "@/api";
import type { AttendanceEvent } from "@/types";

const VERDICT_COLOR: Record<string, string> = {
  accepted: "#22c55e",
  accepted_with_review: "#f59e0b",
  rejected: "#ef4444",
};

export function AttendanceHistoryScreen() {
  const [items, setItems] = useState<AttendanceEvent[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const orgs = await apiGet<{ items: { id: string }[] }>("/me/organizations");
      const orgId = orgs.items[0]?.id;
      if (!orgId) {
        setItems([]);
        return;
      }
      const resp = await apiGet<{ items: AttendanceEvent[] }>(
        `/attendance/events?organization_id=${orgId}&limit=100`
      );
      setItems(resp.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <View style={styles.root}>
      <FlatList
        data={items ?? []}
        keyExtractor={(e) => e.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={load} tintColor="#fff" />
        }
        ListHeaderComponent={
          <Text style={styles.heading}>Attendance history</Text>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color="#fff" style={{ marginTop: 32 }} />
          ) : error ? (
            <Text style={styles.error}>{error}</Text>
          ) : (
            <Text style={styles.muted}>No events yet.</Text>
          )
        }
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={styles.rowHeader}>
              <Text style={styles.eventType}>
                {item.event_type.replace("_", " ")}
              </Text>
              <Text style={styles.muted}>
                {new Date(item.captured_at).toLocaleString()}
              </Text>
            </View>
            <View style={styles.rowStats}>
              <Text style={[styles.pill, { color: VERDICT_COLOR[item.review_status] ?? "#9a9aae" }]}>
                {item.review_status}
              </Text>
              <Text style={styles.muted}>risk {item.overall_risk_score}</Text>
              {item.location_lat != null ? (
                <Text style={styles.muted}>
                  @ {item.location_lat.toFixed(4)}, {item.location_lng?.toFixed(4)}
                </Text>
              ) : null}
            </View>
            {item.risk_flags.length > 0 ? (
              <Text style={styles.flags}>{item.risk_flags.join(" - ")}</Text>
            ) : null}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0b0b10" },
  list: { padding: 16 },
  heading: { color: "#e7e7ee", fontSize: 20, fontWeight: "600", marginBottom: 12 },
  muted: { color: "#9a9aae", fontSize: 12 },
  error: { color: "#f87171", marginTop: 16 },
  row: {
    backgroundColor: "#14141b",
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderColor: "#23232d",
    borderWidth: 1,
  },
  rowHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  eventType: { color: "#e7e7ee", fontWeight: "600", textTransform: "capitalize" },
  rowStats: { flexDirection: "row", gap: 8, alignItems: "center" },
  pill: { fontSize: 12, fontWeight: "600", textTransform: "uppercase" },
  flags: { color: "#fbbf24", fontSize: 11, marginTop: 6 },
});
