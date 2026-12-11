import { citizenHeadingFont, citizenBodyFont } from "../theme";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { citizenApi, type CitizenGrievance } from "../api/client";
import { useCitizenAuth } from "../context/CitizenAuthContext";
import { TRANSLATIONS, type AppLanguage } from "../i18n/translations";
import { TicketDetailScreen } from "./TicketDetailScreen";

interface MyTicketsScreenProps {
  language: AppLanguage;
  initialSelectedTicket?: CitizenGrievance | null;
  onClearInitialSelected?: () => void;
  renderTtsButton?: (text: string, lang: AppLanguage) => React.ReactNode;
}

export function MyTicketsScreen({
  language,
  initialSelectedTicket,
  onClearInitialSelected,
  renderTtsButton,
}: MyTicketsScreenProps) {
  const wide = useWindowDimensions().width >= 900;
  const { baseUrl, token } = useCitizenAuth();
  const t = TRANSLATIONS[language];

  const [tickets, setTickets] = useState<CitizenGrievance[]>([]);
  const [selected, setSelected] = useState<CitizenGrievance | null>(
    initialSelectedTicket ?? null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const items = await citizenApi.getMyGrievances(baseUrl, token);
      setTickets(items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load tickets");
    } finally {
      setLoading(false);
    }
  }, [baseUrl, token]);

  useEffect(() => {
    void loadTickets();
    const timer = setInterval(() => {
      void loadTickets();
    }, 15000);
    return () => clearInterval(timer);
  }, [loadTickets]);

  useEffect(() => {
    if (initialSelectedTicket) {
      setSelected(initialSelectedTicket);
    }
  }, [initialSelectedTicket]);

  const handleUpdated = (updated: CitizenGrievance) => {
    setSelected(updated);
    setTickets((prev) =>
      prev.map((item) =>
        item.grievance_id === updated.grievance_id ? updated : item
      )
    );
  };

  if (selected) {
    return (
      <TicketDetailScreen
        ticket={selected}
        language={language}
        onBack={() => {
          setSelected(null);
          onClearInitialSelected?.();
        }}
        onTicketUpdated={handleUpdated}
        renderTtsButton={renderTtsButton}
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={() => void loadTickets()} />
      }
    >
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>{t.myTicketsTitle}</Text>
        <TouchableOpacity onPress={() => void loadTickets()} style={styles.refreshBtn}>
          <Text style={styles.refreshText}>Refresh</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, styles.kpiFiled]}>
          <Text style={[styles.kpiLabel, styles.kpiFiledText]}>Filed</Text>
          <Text style={[styles.kpiValue, styles.kpiFiledText]}>{tickets.length}</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>In Action</Text>
          <Text style={[styles.kpiValue, { color: "#2563eb" }]}>
            {tickets.filter((x) => x.status !== "Resolved" && x.status !== "Auto-Resolved").length}
          </Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Resolved</Text>
          <Text style={[styles.kpiValue, { color: "#047857" }]}>
            {tickets.filter((x) => x.status === "Resolved" || x.status === "Auto-Resolved").length}
          </Text>
        </View>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading && tickets.length === 0 ? (
        <ActivityIndicator size="small" color="#2563eb" style={{ marginTop: 20 }} />
      ) : null}

      {!loading && tickets.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            No grievances filed yet under this session.
          </Text>
        </View>
      ) : null}

      {wide && tickets.length > 0 ? (
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.tableHeading, styles.ticketColumn]}>Complaint</Text>
            <Text style={[styles.tableHeading, styles.categoryColumn]}>Category</Text>
            <Text style={[styles.tableHeading, styles.locationColumn]}>Area</Text>
            <Text style={[styles.tableHeading, styles.statusColumn]}>Status</Text>
            <Text style={[styles.tableHeading, styles.actionColumn]}>Action</Text>
          </View>
          {tickets.map((item, index) => (
            <View key={item.grievance_id} style={[styles.tableRow, index % 2 === 1 && styles.tableRowMuted]}>
              <View style={styles.ticketColumn}>
                <Text style={styles.idText}>{item.grievance_id}</Text>
                <Text style={styles.summaryText}>{item.ai_summary}</Text>
                {item.anonymized_alias ? <Text style={styles.metaText}>{item.anonymized_alias}</Text> : null}
              </View>
              <View style={styles.categoryColumn}><Text style={styles.categoryChip}>{item.category_id}</Text></View>
              <Text style={[styles.tableBody, styles.locationColumn]}>{item.broad_location_taluka}</Text>
              <View style={styles.statusColumn}><Text style={styles.statusChip}>{item.status}</Text></View>
              <View style={styles.actionColumn}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`View ticket ${item.grievance_id}`}
                  style={styles.viewTicket}
                  onPress={() => setSelected(item)}
                >
                  <Text style={styles.viewTicketText}>View ticket</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      ) : !wide && tickets.map((item) => (
        <TouchableOpacity
          key={item.grievance_id}
          onPress={() => setSelected(item)}
          style={styles.card}
        >
          <View style={styles.cardTop}>
            <Text style={styles.idText}>
              {item.grievance_id}
              {item.anonymized_alias ? ` (${item.anonymized_alias})` : ""}
            </Text>
            <Text style={styles.statusChip}>{item.status}</Text>
          </View>
          <Text style={styles.summaryText} numberOfLines={2}>
            {item.ai_summary}
          </Text>
          <Text style={styles.metaText}>
            {item.category_id} · {item.broad_location_taluka} · {item.priority} · SLA:{" "}
            {item.sla_alert_status}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 8, paddingBottom: 32 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  title: { fontFamily: citizenHeadingFont, fontSize: 26, fontWeight: "800", color: "#0a0a0a", flexShrink: 1 },
  refreshBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#a7f3d0",
    backgroundColor: "#ecfdf5",
  },
  refreshText: { fontFamily: citizenBodyFont, fontSize: 14, fontWeight: "800", color: "#065f46" },
  kpiRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  kpiCard: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 10,
    alignItems: "center",
  },
  kpiFiled: { backgroundColor: "#065f46", borderColor: "#065f46" },
  kpiFiledText: { color: "#fff" },
  kpiLabel: { fontFamily: citizenBodyFont, fontSize: 14, fontWeight: "800", color: "#27364b", textAlign: "center" },
  kpiValue: { fontFamily: citizenHeadingFont, fontSize: 28, fontWeight: "800", color: "#0f172a", marginTop: 2 },
  error: { color: "#be123c", fontSize: 12, marginBottom: 10 },
  emptyCard: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#dbeafe",
    padding: 18,
  },
  emptyText: { fontSize: 13, color: "#475569" },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 14,
    marginBottom: 10,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 6,
  },
  idText: { fontFamily: citizenHeadingFont, fontSize: 18, fontWeight: "800", color: "#0a0a0a" },
  statusChip: {
    alignSelf: "flex-start",
    fontFamily: citizenBodyFont,
    fontSize: 14,
    fontWeight: "800",
    color: "#1e40af",
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "#bfdbfe",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
  },
  summaryText: { fontFamily: citizenBodyFont, fontSize: 16, color: "#172033", marginTop: 3, lineHeight: 23 },
  metaText: { fontFamily: citizenBodyFont, fontSize: 14, color: "#475569", fontWeight: "600", marginTop: 4 },
  table: { borderWidth: 1, borderColor: "#dbe4ef", borderRadius: 16, overflow: "hidden", backgroundColor: "#fff" },
  tableHeader: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, backgroundColor: "#edf3f8" },
  tableRow: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderTopWidth: 1, borderColor: "#e2e8f0" },
  tableRowMuted: { backgroundColor: "#f8fafc" },
  tableHeading: { fontFamily: citizenBodyFont, fontSize: 14, fontWeight: "800", color: "#0a0a0a", textTransform: "uppercase" },
  tableBody: { fontFamily: citizenBodyFont, fontSize: 16, fontWeight: "700", color: "#0a0a0a" },
  ticketColumn: { flex: 4, minWidth: 0 },
  categoryColumn: { flex: 1.2, minWidth: 70 },
  locationColumn: { flex: 1.3, minWidth: 83 },
  statusColumn: { flex: 1.7, minWidth: 105 },
  actionColumn: { flex: 1.6, minWidth: 120 },
  categoryChip: { alignSelf: "flex-start", borderRadius: 14, backgroundColor: "#eff6ff", color: "#1d4ed8", paddingHorizontal: 9, paddingVertical: 4, fontFamily: citizenBodyFont, fontWeight: "800", fontSize: 14 },
  viewTicket: { alignSelf: "flex-start", borderRadius: 20, backgroundColor: "#065f46", paddingHorizontal: 12, paddingVertical: 8 },
  viewTicketText: { fontFamily: citizenBodyFont, fontWeight: "800", fontSize: 14, color: "#fff" },
});
