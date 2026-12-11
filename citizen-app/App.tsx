import { StatusBar } from "expo-status-bar";
import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { citizenApi, type CitizenGrievance } from "./src/api/client";
import { CitizenAuthProvider, useCitizenAuth } from "./src/context/CitizenAuthContext";
import { TRANSLATIONS, type AppLanguage } from "./src/i18n/translations";
import { ChatIntakeScreen } from "./src/screens/ChatIntakeScreen";
import { MyTicketsScreen } from "./src/screens/MyTicketsScreen";
import { COMMAND_THEME, citizenHeadingFont as headingFont, citizenBodyFont as bodyFont } from "./src/theme";

type Tab = "submit" | "tickets";

function CitizenShell() {
  const {
    baseUrl,
    setBaseUrl,
    token,
    citizenName,
    citizenPhone,
    loading,
    error,
    signInDemo,
    signOut,
  } = useCitizenAuth();

  const wide = useWindowDimensions().width >= 900;
  const [entered, setEntered] = useState(false);
  const [tab, setTab] = useState<Tab>("submit");
  const [language, setLanguage] = useState<AppLanguage>("en");
  const [recentTicket, setRecentTicket] = useState<CitizenGrievance | null>(null);
  const [nameInput, setNameInput] = useState(citizenName);
  const [phoneInput, setPhoneInput] = useState(citizenPhone);
  const [showServerUrl, setShowServerUrl] = useState(false);
  const [serverLive, setServerLive] = useState<"checking" | "online" | "offline">("checking");
  const t = TRANSLATIONS[language];

  useEffect(() => {
    let active = true;
    setServerLive("checking");
    citizenApi
      .checkHealth(baseUrl)
      .then((res) => {
        if (active) setServerLive(res.status === "ok" ? "online" : "offline");
      })
      .catch(() => {
        if (active) setServerLive("offline");
      });
    return () => {
      active = false;
    };
  }, [baseUrl]);

  if (!token) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="dark" />
        <ScrollView contentContainerStyle={[styles.loginWrap, wide && styles.loginWrapWide]} keyboardShouldPersistTaps="handled">
          {wide && (
            <View style={styles.introPanel}>
              <Text style={styles.eyebrow}>NANDED DISTRICT</Text>
              <Text accessibilityRole="header" style={styles.introTitle}>Nivaran Citizen Portal</Text>
              <Text style={styles.introCopy}>Report a local issue and follow its progress with your district team.</Text>
              <View style={styles.introIllustration}>
                <View style={styles.introOrbit}>
                  <Image source={require("./assets/icon.png")} style={styles.introLogo} />
                </View>
                <View style={styles.introTags}>
                  <Text style={styles.introTag}>File a complaint</Text>
                  <Text style={[styles.introTag, styles.introTagGreen]}>Track your tickets</Text>
                </View>
              </View>
            </View>
          )}
          <View style={[styles.loginPanel, wide && styles.loginPanelWide]}>
            <View style={styles.loginCard}>
              <View style={styles.brandRow}>
                <Image
                  source={require("./assets/icon.png")}
                  style={styles.crestImage}
                />
                <View style={styles.loginHeading}>
                  <Text accessibilityRole="header" style={styles.title}>Sign in to Nivaran</Text>
                  <Text style={styles.subtitle}>
                    Nanded District Citizen Portal
                  </Text>
                </View>
              </View>

              <View
                style={[
                  styles.livePill,
                  serverLive === "offline" && styles.livePillOffline,
                ]}
              >
                <View
                  style={[
                    styles.liveDot,
                    serverLive === "online"
                      ? styles.dotOnline
                      : serverLive === "offline"
                      ? styles.dotOffline
                      : styles.dotChecking,
                  ]}
                />
                <Text style={styles.liveText}>
                  {serverLive === "online"
                    ? "Connected to Nivaran Command Centre · Live"
                    : serverLive === "checking"
                    ? "Connecting to Nivaran Command Centre..."
                    : "Command Centre unreachable — check server URL"}
                </Text>
              </View>

              <Text style={styles.label}>Your name</Text>
              <TextInput
                accessibilityLabel="Your name"
                value={nameInput}
                onChangeText={setNameInput}
                style={styles.input}
                placeholder="Asha Patil"
                placeholderTextColor={COMMAND_THEME.inkSubtle}
              />

              <Text style={styles.label}>Mobile number</Text>
              <TextInput
                accessibilityLabel="Mobile number"
                value={phoneInput}
                onChangeText={setPhoneInput}
                keyboardType="phone-pad"
                style={styles.input}
                placeholder="+919876543210"
                placeholderTextColor={COMMAND_THEME.inkSubtle}
              />

              <TouchableOpacity
                onPress={() => setShowServerUrl((v) => !v)}
                style={styles.serverToggleBtn}
              >
                <Text style={styles.serverToggleText}>
                  {showServerUrl ? "Hide Server Settings ▴" : "Server Settings ▾"}
                </Text>
              </TouchableOpacity>

              {showServerUrl ? (
                <View style={styles.serverBox}>
                  <Text style={styles.label}>Command Centre API URL</Text>
                  <TextInput
                    accessibilityLabel="Command Centre API URL"
                    value={baseUrl}
                    onChangeText={setBaseUrl}
                    autoCapitalize="none"
                    style={styles.input}
                    placeholder="https://nivaran.3.27.224.177.sslip.io"
                    placeholderTextColor={COMMAND_THEME.inkSubtle}
                  />
                </View>
              ) : null}

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <TouchableOpacity
                style={styles.primaryBtn}
                accessibilityRole="button"
                disabled={loading}
                onPress={() => void signInDemo(nameInput, phoneInput)}
              >
                <Text style={styles.primaryBtnText}>
                  {loading ? "Signing in…" : "Sign in to portal →"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (!entered) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="dark" />
        <ScrollView contentContainerStyle={styles.welcomeWrap}>
          <Entrance pop style={styles.welcomeFrame}>
            <View style={[styles.welcomeCard, wide && styles.welcomeCardWide]}>
              <View style={styles.welcomeMark}>
                <Image source={require("./assets/icon.png")} style={[styles.welcomeLogo, wide && styles.welcomeLogoWide]} />
              </View>
              <Text style={styles.welcomeStatus}>SIGNED IN</Text>
              <Text accessibilityRole="header" style={[styles.welcomeTitle, wide && styles.welcomeHeadingWide]}>Welcome,</Text>
              <Text style={[styles.welcomeName, wide && styles.welcomeHeadingWide]}>{citizenName}</Text>
              <Text style={[styles.subtitle, styles.centered, wide && styles.welcomeSubtitleWide]}>Nanded District Grievance Portal</Text>
              <TouchableOpacity accessibilityRole="button" style={styles.welcomeButton} onPress={() => setEntered(true)}>
                <Text style={[styles.primaryBtnText, styles.welcomeButtonText]}>Enter Portal →</Text>
              </TouchableOpacity>
            </View>
          </Entrance>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={styles.headerBrand}>
          <Image
            source={require("./assets/icon.png")}
            style={styles.headerLogo}
          />
          <View>
            <Text accessibilityRole="header" style={styles.headerTitle}>Citizen Dashboard</Text>
            <Text style={styles.headerMeta}>Nanded District</Text>
          </View>
        </View>
        <TouchableOpacity accessibilityRole="button" onPress={() => {
          setEntered(false);
          setTab("submit");
          setRecentTicket(null);
          signOut();
        }} style={styles.logoutBtn}>
          <Text style={styles.logoutText}>Log out</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.body, wide && styles.bodyWide]}>
        <View style={styles.dashboardStrip}>
          <Entrance style={styles.bannerEntrance}>
            <View style={styles.citizenBanner}>
              <View style={styles.citizenAvatar}><Text style={styles.citizenAvatarText}>{Array.from(citizenName)[0]?.toUpperCase()}</Text></View>
              <View style={styles.citizenBannerIdentity}>
                <Text style={styles.bannerCaption}>CITIZEN PORTAL</Text>
                <Text style={styles.bannerName}>{citizenName}</Text>
              </View>
              {wide && <View style={styles.bannerActions}>
                <TouchableOpacity accessibilityRole="button" style={styles.bannerTickets} accessibilityState={{ selected: tab === "tickets" }} onPress={() => setTab("tickets")}>
                  <Text style={styles.bannerTicketsText}>{t.ticketsTab}</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" style={styles.bannerPrimary} onPress={() => setTab("submit")}>
                  <Text style={styles.bannerPrimaryText}>{t.fileTab}</Text>
                </TouchableOpacity>
              </View>}
            </View>
          </Entrance>
        </View>
        {tab === "submit" ? (
          <ChatIntakeScreen
            language={language}
            onChangeLanguage={setLanguage}
            onSubmitted={(ticket) => {
              setRecentTicket(ticket);
              setTab("tickets");
            }}
          />
        ) : (
          <MyTicketsScreen
            language={language}
            initialSelectedTicket={recentTicket}
            onClearInitialSelected={() => setRecentTicket(null)}
          />
        )}
      </View>

      {!wide && <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabBtn, tab === "submit" && styles.tabBtnActive]}
          accessibilityRole="button"
          accessibilityState={{ selected: tab === "submit" }}
          onPress={() => setTab("submit")}
        >
          <Text style={[styles.tabText, tab === "submit" && styles.tabTextActive]}>
            {t.fileTab}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === "tickets" && styles.tabTicketsActive]}
          accessibilityRole="button"
          accessibilityState={{ selected: tab === "tickets" }}
          onPress={() => setTab("tickets")}
        >
          <Text style={[styles.tabText, tab === "tickets" && styles.tabTicketsText]}>
            {t.ticketsTab}
          </Text>
        </TouchableOpacity>
      </View>}
    </SafeAreaView>
  );
}

function Entrance({ children, delay = 0, pop = false, style }: {
  children: React.ReactNode;
  delay?: number;
  pop?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const progress = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let mounted = true;
    let animation: Animated.CompositeAnimation | undefined;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduceMotion) => {
      if (!mounted || reduceMotion) return;
      progress.setValue(0);
      animation = Animated.timing(progress, {
        toValue: 1,
        duration: pop ? 340 : 280,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== "web",
      });
      animation.start();
    }).catch(() => {});
    return () => {
      mounted = false;
      animation?.stop();
    };
  }, [delay, pop, progress]);
  return (
    <Animated.View style={[style, {
      opacity: progress,
      transform: [
        { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) },
        { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [pop ? 0.97 : 1, 1] }) },
      ],
    }]}>
      {children}
    </Animated.View>
  );
}


export default function App() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof FontFace === "undefined") return;
    for (const [family, file] of [
      ["Outfit", "outfit-latin.woff2"],
      ["Plus Jakarta Sans", "plus-jakarta-sans-latin.woff2"],
    ]) {
      const face = new FontFace(family, `url(/fonts/${file})`, { weight: "400 800" });
      document.fonts.add(face);
      void face.load().catch(() => {});
    }
  }, []);

  return (
    <CitizenAuthProvider>
      <CitizenShell />
    </CitizenAuthProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COMMAND_THEME.canvasBg },
  loginWrap: { flexGrow: 1, justifyContent: "center" },
  loginWrapWide: { flexDirection: "row" },
  loginPanel: { flex: 1, justifyContent: "center", padding: 20 },
  loginPanelWide: { padding: 36 },
  introPanel: { flex: 1, padding: 54, backgroundColor: "#eaf2ff", borderRightWidth: 1, borderColor: COMMAND_THEME.border, justifyContent: "center" },
  eyebrow: { fontFamily: bodyFont, fontSize: 13, letterSpacing: 1.4, color: COMMAND_THEME.primary, fontWeight: "800" },
  introTitle: { marginTop: 12, fontFamily: headingFont, fontSize: 46, lineHeight: 52, fontWeight: "800", color: COMMAND_THEME.ink },
  introCopy: { marginTop: 12, maxWidth: 460, fontFamily: bodyFont, fontSize: 17, lineHeight: 28, color: COMMAND_THEME.inkMuted },
  introIllustration: { alignItems: "center", alignSelf: "stretch", paddingVertical: 35, marginTop: 35, gap: 20 },
  introOrbit: { width: 164, height: 164, borderRadius: 82, alignItems: "center", justifyContent: "center", backgroundColor: "#dbeafe", borderColor: "#bfdbfe", borderWidth: 1 },
  introLogo: { width: 90, height: 90, borderRadius: 22 },
  introTags: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 10 },
  introTagGreen: { backgroundColor: "#ecfdf5", borderColor: "#a7f3d0", color: "#065f46" },
  welcomeStatus: { fontFamily: bodyFont, fontSize: 12, letterSpacing: 1, fontWeight: "800", color: "#065f46", backgroundColor: "#ecfdf5", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  introTag: { backgroundColor: "#fff", borderRadius: 24, borderWidth: 1, borderColor: COMMAND_THEME.skyBorder, paddingHorizontal: 14, paddingVertical: 9, color: COMMAND_THEME.primaryDeep, fontFamily: bodyFont, fontSize: 14, fontWeight: "700" },
  loginHeading: { alignItems: "center" },
  centered: { textAlign: "center" },
  welcomeWrap: { flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 20, backgroundColor: "#edf3ff" },
  welcomeFrame: { width: "100%", maxWidth: 550 },
  welcomeCardWide: { paddingHorizontal: 48, paddingVertical: 46, gap: 12 },
  welcomeLogoWide: { width: 76, height: 76 },
  welcomeHeadingWide: { fontSize: 44, lineHeight: 50 },
  welcomeSubtitleWide: { fontSize: 17, lineHeight: 25 },
  welcomeCard: { alignItems: "center", width: "100%", paddingHorizontal: 22, paddingVertical: 38, gap: 10, backgroundColor: "#fff", borderRadius: 26, borderWidth: 1, borderColor: COMMAND_THEME.skyBorder, shadowColor: "#1e3a8a", shadowOffset: { width: 0, height: 12 }, shadowRadius: 26, shadowOpacity: 0.13, elevation: 3 },
  welcomeMark: { padding: 12, borderRadius: 22, marginBottom: 5, backgroundColor: "#eff6ff" },
  welcomeLogo: { width: 62, height: 62, borderRadius: 15 },
  welcomeTitle: { fontFamily: headingFont, color: COMMAND_THEME.ink, fontWeight: "800", fontSize: 36, textAlign: "center" },
  welcomeName: { fontFamily: headingFont, color: COMMAND_THEME.primary, fontWeight: "800", fontSize: 36, textAlign: "center" },
  welcomeButtonText: { fontSize: 17 },
  welcomeButton: { marginTop: 14, paddingVertical: 15, paddingHorizontal: 28, backgroundColor: COMMAND_THEME.primary, borderRadius: 12 },
  dashboardStrip: { gap: 12, marginBottom: 14 },
  bannerEntrance: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  citizenBanner: {
    flex: 1, padding: 18, borderRadius: 18, backgroundColor: "#1d4ed8",
    flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12,
    shadowColor: "#1d4ed8", shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.18,
    shadowRadius: 14, elevation: 2,
  },
  citizenAvatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: "#ffffff30", borderColor: "#ffffff80", borderWidth: 1, alignItems: "center", justifyContent: "center" },
  citizenAvatarText: { fontFamily: headingFont, fontSize: 24, fontWeight: "800", color: "#fff" },
  citizenBannerIdentity: { flexGrow: 1, flexShrink: 1, minWidth: 125 },
  bannerCaption: { fontFamily: bodyFont, fontSize: 11, letterSpacing: 1, fontWeight: "800", color: "#dbeafe" },
  bannerName: { fontFamily: headingFont, fontSize: 32, fontWeight: "800", color: "#fff", marginTop: 3 },
  bannerActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  bannerTickets: { borderRadius: 12, borderWidth: 1, borderColor: "#6ee7b7", backgroundColor: "#065f46", paddingHorizontal: 18, paddingVertical: 13 },
  bannerPrimary: { borderRadius: 10, backgroundColor: "#fff", paddingHorizontal: 18, paddingVertical: 13 },
  bannerTicketsText: { fontFamily: bodyFont, color: "#fff", fontSize: 16, fontWeight: "800" },
  bannerPrimaryText: { fontFamily: bodyFont, color: COMMAND_THEME.primaryDark, fontSize: 16, fontWeight: "800" },
  loginCard: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 500,
    padding: 26,
    backgroundColor: COMMAND_THEME.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COMMAND_THEME.skyBorder,
    shadowColor: "#1e3a8a",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 2,
  },
  brandRow: { alignItems: "center", gap: 12, marginBottom: 19 },
  crestImage: {
    width: 46,
    height: 46,
    borderRadius: 12,
  },
  title: { fontFamily: headingFont, fontSize: 30, textAlign: "center", fontWeight: "800", color: COMMAND_THEME.ink },
  subtitle: { fontFamily: bodyFont, fontSize: 15, lineHeight: 22, textAlign: "center", color: COMMAND_THEME.inkMuted, marginTop: 2 },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COMMAND_THEME.skyTint,
    borderWidth: 1,
    borderColor: COMMAND_THEME.skyBorder,
    marginBottom: 10,
  },
  livePillOffline: {
    backgroundColor: COMMAND_THEME.warnBg,
    borderColor: COMMAND_THEME.warnBorder,
  },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  dotOnline: { backgroundColor: "#10b981" },
  dotOffline: { backgroundColor: "#f59e0b" },
  dotChecking: { backgroundColor: COMMAND_THEME.primary },
  liveText: { fontFamily: bodyFont, fontSize: 12, fontWeight: "700", color: COMMAND_THEME.primaryDeep, flex: 1 },
  label: {
    fontFamily: bodyFont,
    fontSize: 14,
    fontWeight: "700",
    color: COMMAND_THEME.ink,
    marginTop: 10,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: COMMAND_THEME.borderStrong,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontFamily: bodyFont,
    fontSize: 16,
    color: COMMAND_THEME.ink,
    backgroundColor: COMMAND_THEME.surfaceMuted,
  },
  serverToggleBtn: { alignSelf: "flex-start", marginTop: 10, paddingVertical: 4 },
  serverToggleText: { fontSize: 12, fontWeight: "600", color: COMMAND_THEME.primary },
  serverBox: {
    marginTop: 6,
    padding: 10,
    borderRadius: 10,
    backgroundColor: COMMAND_THEME.skyTint,
    borderWidth: 1,
    borderColor: COMMAND_THEME.skyBorder,
  },
  errorText: { color: COMMAND_THEME.dangerText, fontSize: 12, marginTop: 10 },
  primaryBtn: {
    marginTop: 18,
    backgroundColor: COMMAND_THEME.primary,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: "center",
  },
  primaryBtnText: { fontFamily: bodyFont, color: "#ffffff", fontWeight: "800", fontSize: 15 },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COMMAND_THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: COMMAND_THEME.border,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  headerBrand: { flexDirection: "row", alignItems: "center", gap: 10 },
  headerLogo: {
    width: 36,
    height: 36,
    borderRadius: 10,
  },
  headerTitle: { fontFamily: headingFont, fontSize: 26, fontWeight: "800", color: COMMAND_THEME.ink },
  headerMeta: { fontFamily: bodyFont, fontSize: 13, color: COMMAND_THEME.primary, fontWeight: "700" },
  logoutBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COMMAND_THEME.skyBorder,
    backgroundColor: COMMAND_THEME.skyTint,
  },
  logoutText: { fontFamily: bodyFont, fontSize: 15, color: COMMAND_THEME.primaryText, fontWeight: "800" },
  body: { flex: 1, padding: 12 },
  bodyWide: { alignSelf: "center", width: "100%", maxWidth: 1500, paddingHorizontal: 26, paddingTop: 24 },
  placeholder: { fontSize: 14, color: COMMAND_THEME.inkMuted },
  tabBar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: COMMAND_THEME.border,
    backgroundColor: COMMAND_THEME.surface,
  },
  tabBtn: { flex: 1, paddingVertical: 13, alignItems: "center" },
  tabBtnActive: {
    borderTopWidth: 3,
    borderTopColor: COMMAND_THEME.primary,
    backgroundColor: COMMAND_THEME.skyTint,
  },
  tabTicketsActive: { borderTopWidth: 3, borderTopColor: "#047857", backgroundColor: "#ecfdf5" },
  tabTicketsText: { color: "#065f46", fontWeight: "800" },
  tabText: { fontFamily: bodyFont, fontSize: 15, fontWeight: "700", color: COMMAND_THEME.inkSubtle },
  tabTextActive: { color: COMMAND_THEME.primary, fontWeight: "700" },
});
