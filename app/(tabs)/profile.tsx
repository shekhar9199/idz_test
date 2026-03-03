import React, { useState, useEffect, useCallback } from "react";
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Alert,
  Platform,
  Linking,
  ActivityIndicator,
  Modal,
  RefreshControl,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useAuth } from "@/lib/auth-context";
import { useTheme } from "@/lib/useTheme";
import { Settings, Users } from "@/lib/firestore";
import type { UserProfile } from "@/lib/firestore";

export default function ProfileScreen() {
  const { colors, isDark, themeMode, setThemeMode } = useTheme();
  const insets = useSafeAreaInsets();
  const { user, logout, isAuthenticated, isLoading } = useAuth();
  const topPadding = Platform.OS === "web" ? 67 : insets.top;

  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [walletBalance, setWalletBalance] = useState(0);
  const [walletLoading, setWalletLoading] = useState(true);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadProfileData = useCallback(async () => {
    if (!user) return;
    try {
      const [wp, prof] = await Promise.all([
        Settings.getWhatsAppNumber().catch(() => ""),
        Users.getById(user.id).catch(() => null),
      ]);
      setWhatsappNumber(wp);
      setProfile(prof);
      setWalletBalance(prof?.walletBalance || 0);
    } catch {} finally {
      setWalletLoading(false);
    }
  }, [user]);

  useEffect(() => { loadProfileData(); }, [loadProfileData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    setWalletLoading(true);
    await loadProfileData();
    setRefreshing(false);
  }, [loadProfileData]);

  function handleWhatsApp() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!whatsappNumber) {
      Alert.alert("Not Available", "WhatsApp contact is not set up yet.");
      return;
    }
    Linking.openURL(`https://wa.me/${whatsappNumber.replace(/[^0-9]/g, "")}`).catch(() => {
      Alert.alert("Error", "Could not open WhatsApp.");
    });
  }

  if (isLoading || !isAuthenticated) return null;

  function handleLogout() {
    setSettingsVisible(false);
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          await logout();
          router.replace("/auth");
        },
      },
    ]);
  }

  const initials = (user?.name || "U").charAt(0).toUpperCase();
  const rupeeBalance = walletBalance.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const menuItems = [
    { icon: "bag-handle-outline" as const, label: "My Orders", color: "#3B82F6", onPress: () => router.push("/(tabs)/orders") },
    { icon: "diamond-outline" as const, label: "Subscriptions", color: "#8B5CF6", onPress: () => router.push("/subscriptions") },
    { icon: "logo-whatsapp" as const, label: "WhatsApp Support", color: "#25D366", onPress: handleWhatsApp },
    { icon: "document-text-outline" as const, label: "Legal & Policies", color: "#6366F1", onPress: () => router.push("/legal" as any) },
    {
      icon: "information-circle-outline" as const,
      label: "About App",
      color: "#64748B",
      value: "v1.0.0",
      onPress: () => {},
      isAbout: true,
    },
  ];

  return (
    <View style={[s.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[s.scroll, { paddingTop: topPadding + 12 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.tint} colors={[colors.tint]} />
        }
      >
        <View style={s.topBar}>
          <View style={s.topBarLeft}>
            <View style={[s.avatar, { backgroundColor: colors.tint }]}>
              <Text style={s.avatarText}>{initials}</Text>
            </View>
            <View style={s.profileInfo}>
              <Text style={[s.profileName, { color: colors.text }]} numberOfLines={1}>{user?.name}</Text>
              <Text style={[s.profileEmail, { color: colors.textSecondary }]} numberOfLines={1}>{user?.email}</Text>
            </View>
          </View>
          <Pressable
            style={[s.settingsBtn, { backgroundColor: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.04)" }]}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setSettingsVisible(true); }}
            hitSlop={8}
          >
            <Ionicons name="settings-outline" size={20} color={colors.textSecondary} />
          </Pressable>
        </View>

        <Pressable
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); router.push("/wallet"); }}
          style={({ pressed }) => [{ opacity: pressed ? 0.92 : 1 }]}
        >
          <LinearGradient
            colors={isDark ? ["#0F2940", "#1A3A5C", "#0D2137"] : ["#1E40AF", "#3B82F6", "#2563EB"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={s.walletCard}
          >
            <View style={s.walletCardInner}>
              <View style={s.walletCardTop}>
                <View>
                  <Text style={s.walletCardLabel}>Wallet Balance</Text>
                  {walletLoading ? (
                    <ActivityIndicator size="small" color="rgba(255,255,255,0.8)" style={{ marginTop: 8 }} />
                  ) : (
                    <Text style={s.walletCardAmount}>{"\u20B9"}{rupeeBalance}</Text>
                  )}
                </View>
                <View style={s.walletIconBg}>
                  <Ionicons name="wallet" size={24} color="rgba(255,255,255,0.3)" />
                </View>
              </View>
              <View style={s.walletCardHint}>
                <Text style={s.walletCardHintText}>Tap to manage wallet</Text>
                <Ionicons name="chevron-forward" size={14} color="rgba(255,255,255,0.5)" />
              </View>
            </View>

            <View style={s.walletCardDeco1} />
            <View style={s.walletCardDeco2} />
          </LinearGradient>
        </Pressable>

        <Pressable
          style={({ pressed }) => [s.referCard, { opacity: pressed ? 0.92 : 1 }]}
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); router.push("/invite-earn"); }}
        >
          <LinearGradient
            colors={["#7C3AED", "#9333EA", "#6D28D9"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={s.referGradient}
          >
            <View style={s.referContent}>
              <View style={s.referLeft}>
                <Text style={s.referTitle}>My Network</Text>
                <Text style={s.referSub}>Build your team & earn rewards</Text>
                <View style={s.referBtn}>
                  <Text style={s.referBtnText}>View Network</Text>
                  <Ionicons name="arrow-forward" size={14} color="#7C3AED" />
                </View>
              </View>
              <View style={s.referIconWrap}>
                <Ionicons name="people" size={36} color="rgba(255,255,255,0.25)" />
              </View>
            </View>
            <View style={s.referDeco} />
          </LinearGradient>
        </Pressable>

        <View style={[s.menuCard, { backgroundColor: isDark ? "rgba(255,255,255,0.03)" : "#FFF", borderColor: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)" }]}>
          {menuItems.map((item, i) => (
            <React.Fragment key={item.label}>
              {i > 0 && <View style={[s.menuSep, { backgroundColor: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.04)" }]} />}
              <Pressable
                style={({ pressed }) => [s.menuRow, { opacity: pressed ? 0.6 : 1 }]}
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); item.onPress(); }}
                onLongPress={item.isAbout ? () => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                  router.push("/admin-login");
                } : undefined}
                delayLongPress={800}
              >
                <View style={[s.menuIconWrap, { backgroundColor: item.color + "12" }]}>
                  <Ionicons name={item.icon} size={18} color={item.color} />
                </View>
                <Text style={[s.menuLabel, { color: colors.text }]}>{item.label}</Text>
                {item.value && <Text style={[s.menuValue, { color: colors.textSecondary }]}>{item.value}</Text>}
                <Ionicons name="chevron-forward" size={16} color={isDark ? "rgba(255,255,255,0.2)" : "rgba(0,0,0,0.2)"} />
              </Pressable>
            </React.Fragment>
          ))}
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      <Modal visible={settingsVisible} transparent animationType="slide" onRequestClose={() => setSettingsVisible(false)}>
        <Pressable style={s.modalOverlay} onPress={() => setSettingsVisible(false)}>
          <Pressable style={[s.modalBox, { backgroundColor: isDark ? "#111827" : "#FFF" }]} onPress={(e) => e.stopPropagation()}>
            <View style={[s.modalHandle, { backgroundColor: isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.1)" }]} />
            <Text style={[s.modalTitle, { color: colors.text }]}>Settings</Text>

            <Pressable
              style={({ pressed }) => [s.modalRow, { backgroundColor: pressed ? (isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)") : "transparent" }]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setSettingsVisible(false);
                router.push("/edit-profile");
              }}
            >
              <View style={[s.modalIconWrap, { backgroundColor: "#3B82F612" }]}>
                <Ionicons name="person-outline" size={18} color="#3B82F6" />
              </View>
              <Text style={[s.modalRowLabel, { color: colors.text }]}>Edit Profile</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
            </Pressable>

            <View style={[s.menuSep, { backgroundColor: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.04)", marginHorizontal: 0 }]} />

            <View style={s.modalThemeSection}>
              <Text style={[s.modalThemeLabel, { color: colors.textSecondary }]}>Appearance</Text>
              <View style={s.themeRow}>
                {([
                  { key: "light" as const, label: "Light", icon: "sunny" as const },
                  { key: "dark" as const, label: "Dark", icon: "moon" as const },
                  { key: "system" as const, label: "System", icon: "phone-portrait" as const },
                ]).map((opt) => (
                  <Pressable
                    key={opt.key}
                    style={[
                      s.themeOption,
                      {
                        backgroundColor: themeMode === opt.key
                          ? colors.tint + "15"
                          : isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)",
                        borderColor: themeMode === opt.key ? colors.tint + "40" : "transparent",
                      },
                    ]}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setThemeMode(opt.key);
                    }}
                  >
                    <Ionicons name={opt.icon} size={16} color={themeMode === opt.key ? colors.tint : colors.textSecondary} />
                    <Text style={[s.themeOptionText, { color: themeMode === opt.key ? colors.tint : colors.textSecondary }]}>{opt.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={[s.menuSep, { backgroundColor: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.04)", marginHorizontal: 0 }]} />

            <Pressable
              style={({ pressed }) => [s.modalRow, { backgroundColor: pressed ? "rgba(239,68,68,0.06)" : "transparent" }]}
              onPress={handleLogout}
            >
              <View style={[s.modalIconWrap, { backgroundColor: "#EF444412" }]}>
                <Ionicons name="log-out-outline" size={18} color="#EF4444" />
              </View>
              <Text style={[s.modalRowLabel, { color: "#EF4444" }]}>Sign Out</Text>
              <Ionicons name="chevron-forward" size={16} color="#EF444480" />
            </Pressable>

            <View style={{ height: insets.bottom + 8 }} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 20 },

  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  topBarLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  avatar: {
    width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center",
  },
  avatarText: { color: "#FFF", fontSize: 20, fontFamily: "Inter_700Bold" },
  profileInfo: { flex: 1 },
  profileName: { fontSize: 17, fontFamily: "Inter_700Bold" },
  profileEmail: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  settingsBtn: {
    width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center",
  },

  walletCard: {
    borderRadius: 20,
    marginBottom: 16,
    overflow: "hidden",
  },
  walletCardInner: { padding: 22, zIndex: 1 },
  walletCardTop: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start",
    marginBottom: 12,
  },
  walletCardLabel: {
    fontSize: 13, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.65)",
    marginBottom: 6,
  },
  walletCardAmount: { fontSize: 32, fontFamily: "Inter_700Bold", color: "#FFF" },
  walletIconBg: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center", justifyContent: "center",
  },
  walletCardHint: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: "rgba(255,255,255,0.1)",
    alignSelf: "flex-start",
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
  },
  walletCardHintText: { fontSize: 12, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.7)" },
  walletCardDeco1: {
    position: "absolute", top: -30, right: -30,
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  walletCardDeco2: {
    position: "absolute", bottom: -20, left: -20,
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: "rgba(255,255,255,0.03)",
  },

  referCard: { marginBottom: 16, borderRadius: 20, overflow: "hidden" },
  referGradient: { padding: 20, overflow: "hidden" },
  referContent: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", zIndex: 1 },
  referLeft: { flex: 1, gap: 4 },
  referTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: "#FFF" },
  referSub: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.75)", marginBottom: 8 },
  referBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: "#FFF", alignSelf: "flex-start",
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
  },
  referBtnText: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#7C3AED" },
  referIconWrap: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center", justifyContent: "center",
  },
  referDeco: {
    position: "absolute", top: -20, right: -20,
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: "rgba(255,255,255,0.06)",
  },

  menuCard: {
    borderRadius: 20, borderWidth: 1, overflow: "hidden",
  },
  menuRow: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 18, paddingVertical: 14, gap: 12,
  },
  menuIconWrap: {
    width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center",
  },
  menuLabel: { flex: 1, fontSize: 15, fontFamily: "Inter_500Medium" },
  menuValue: { fontSize: 12, fontFamily: "Inter_400Regular", marginRight: 4 },
  menuSep: { height: StyleSheet.hairlineWidth, marginHorizontal: 18 },

  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalBox: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10 },
  modalHandle: { width: 36, height: 4, borderRadius: 2, alignSelf: "center", marginBottom: 16 },
  modalTitle: { fontSize: 20, fontFamily: "Inter_700Bold", marginBottom: 16 },
  modalRow: {
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingVertical: 14, paddingHorizontal: 4, borderRadius: 12,
  },
  modalIconWrap: {
    width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center",
  },
  modalRowLabel: { flex: 1, fontSize: 15, fontFamily: "Inter_500Medium" },
  modalThemeSection: { paddingVertical: 12 },
  modalThemeLabel: { fontSize: 12, fontFamily: "Inter_600SemiBold", letterSpacing: 0.5, marginBottom: 10, marginLeft: 4 },
  themeRow: { flexDirection: "row", gap: 8 },
  themeOption: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 6, paddingVertical: 10, borderRadius: 12, borderWidth: 1.5,
  },
  themeOptionText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
});
