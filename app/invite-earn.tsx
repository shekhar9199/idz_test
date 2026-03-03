import React, { useState, useEffect, useCallback } from "react";
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  Platform,
  ActivityIndicator,
  Alert,
  Share,
  RefreshControl,
  TextInput,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
} from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import * as Clipboard from "expo-clipboard";
import { createUserWithEmailAndPassword, getAuth } from "firebase/auth";
import { initializeApp, getApps, deleteApp } from "firebase/app";
import { useAuth } from "@/lib/auth-context";
import { useTheme } from "@/lib/useTheme";
import { Users, Wallet, MyNetwork } from "@/lib/firestore";
import type { WalletTransaction, UserProfile, NetworkMember } from "@/lib/firestore";

const FIREBASE_CONFIG = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || "AIzaSyA3UAPUckG8490GTR8JOxsqvZwI8oS1L7Q",
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || "digiindia-7a462.firebaseapp.com",
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || "digiindia-7a462",
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || "digiindia-7a462.firebasestorage.app",
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "1075298164237",
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || "1:1075298164237:web:6a5ca0878dda7334523f44",
};

const REDEEM_PRESETS = [100, 200, 500, 1000];

export default function MyNetworkScreen() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { user, isAuthenticated, isLoading } = useAuth();
  const topPadding = Platform.OS === "web" ? 67 : insets.top;

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [walletCoins, setWalletCoins] = useState(0);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [downline, setDownline] = useState<UserProfile[]>([]);
  const [networkMembers, setNetworkMembers] = useState<NetworkMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [redeemVisible, setRedeemVisible] = useState(false);
  const [redeemAmount, setRedeemAmount] = useState("");
  const [selectedPreset, setSelectedPreset] = useState<number | null>(null);
  const [redeeming, setRedeeming] = useState(false);
  const [activeSection, setActiveSection] = useState<"network" | "earning">("network");

  const [regVisible, setRegVisible] = useState(false);
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regShowPassword, setRegShowPassword] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [regError, setRegError] = useState("");

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [prof, txns, members] = await Promise.all([
        Users.getById(user.id).catch(() => null),
        Wallet.getTransactions(user.id).catch(() => []),
        MyNetwork.getMembers(user.id).catch(() => []),
      ]);
      setProfile(prof);
      setWalletCoins(prof?.walletCoins || 0);
      setNetworkMembers(members);
      const coinTxns = txns.filter(
        (t) => t.type === "referral_reward" || t.type === "bonus" || t.type === "redemption"
      );
      setTransactions(coinTxns);

      if (prof?.uniqueId) {
        const dl = await Users.getBySponsorId(prof.uniqueId).catch(() => []);
        setDownline(dl);
      }
    } catch {} finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { loadData(); }, [loadData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  if (isLoading || !isAuthenticated) return null;

  const uniqueId = profile?.uniqueId || "";
  const rupeeEquivalent = (walletCoins / 100) * 10;

  async function handleCopyId() {
    if (!uniqueId) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await Clipboard.setStringAsync(uniqueId);
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 2000);
  }

  async function handleShare() {
    if (!uniqueId) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await Share.share({
        message: `Hey! Join iDigitalZone using my Sponsor ID: ${uniqueId} and start your digital journey!\n\nhttps://idigitalzone.app`,
      });
    } catch {}
  }

  function openRegisterModal() {
    setRegName("");
    setRegEmail("");
    setRegPhone("");
    setRegPassword("");
    setRegShowPassword(false);
    setRegError("");
    setRegVisible(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }

  async function handleRegisterMember() {
    setRegError("");
    if (!regName.trim()) { setRegError("Please enter full name"); return; }
    if (!regEmail.trim() || !/\S+@\S+\.\S+/.test(regEmail.trim())) { setRegError("Please enter a valid email"); return; }
    if (!regPhone.trim() || !/^\d{10,}$/.test(regPhone.trim().replace(/[^0-9]/g, ""))) { setRegError("Please enter a valid phone number (min 10 digits)"); return; }
    if (!regPassword.trim() || regPassword.length < 6) { setRegError("Password must be at least 6 characters"); return; }
    if (!user || !uniqueId) return;

    setRegistering(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const emailLower = regEmail.toLowerCase().trim();
    const phoneCleaned = regPhone.trim().replace(/[^0-9]/g, "");

    let secondaryApp;
    try {
      const existingApps = getApps();
      const existing = existingApps.find((a) => a.name === "registerMember");
      if (existing) await deleteApp(existing);

      secondaryApp = initializeApp(FIREBASE_CONFIG, "registerMember");
      const secondaryAuth = getAuth(secondaryApp);

      const cred = await createUserWithEmailAndPassword(secondaryAuth, emailLower, regPassword);
      const newUid = cred.user.uid;

      let newUniqueId = "";
      try {
        newUniqueId = await Users.generateUniqueId();
      } catch (e) {
        console.warn("Failed to generate uniqueId:", e);
      }

      if (!newUniqueId) {
        setRegError("Failed to generate member ID. Please try again.");
        await secondaryAuth.signOut();
        return;
      }

      await Users.save(newUid, {
        name: regName.trim(),
        email: emailLower,
        phone: phoneCleaned,
        createdAt: new Date().toISOString(),
        referredBy: "",
        uniqueId: newUniqueId,
        sponsorId: uniqueId,
        walletCoins: 0,
      });

      await MyNetwork.addMember(user.id, uniqueId, newUniqueId);

      await secondaryAuth.signOut();
      await deleteApp(secondaryApp);
      secondaryApp = null;

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert("Registered!", `${regName.trim()} has been registered and added to your network with ID: ${newUniqueId}`);
      setRegVisible(false);
      await loadData();
    } catch (err: any) {
      if (err.code === "auth/email-already-in-use") {
        setRegError("This email is already registered");
      } else if (err.code === "auth/weak-password") {
        setRegError("Password should be at least 6 characters");
      } else {
        setRegError(err.message || "Registration failed. Please try again.");
      }
    } finally {
      if (secondaryApp) {
        try { await deleteApp(secondaryApp); } catch {}
      }
      setRegistering(false);
    }
  }

  async function handleRemoveMember(member: NetworkMember) {
    Alert.alert(
      "Remove Member",
      `Remove ${member.memberName} from your network?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            try {
              await MyNetwork.removeMember(member.id);
              await loadData();
            } catch {
              Alert.alert("Error", "Failed to remove member");
            }
          },
        },
      ]
    );
  }

  function handlePresetTap(amount: number) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedPreset(amount);
    setRedeemAmount(String(amount));
  }

  function handleRedeemAmountChange(text: string) {
    const cleaned = text.replace(/[^0-9]/g, "");
    setRedeemAmount(cleaned);
    const num = parseInt(cleaned, 10);
    setSelectedPreset(REDEEM_PRESETS.includes(num) ? num : null);
  }

  async function handleRedeem() {
    const coins = parseInt(redeemAmount, 10);
    if (isNaN(coins) || coins <= 0 || !user) return;
    setRedeeming(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const result = await Wallet.redeemCoins(user.id, coins);
      if (result.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert("Redeemed!", result.message);
        setRedeemVisible(false);
        setRedeemAmount("");
        setSelectedPreset(null);
        await loadData();
      } else {
        Alert.alert("Cannot Redeem", result.message);
      }
    } catch {
      Alert.alert("Error", "Something went wrong. Please try again.");
    } finally {
      setRedeeming(false);
    }
  }

  function formatDate(iso: string) {
    const d = new Date(iso);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    if (diff < 60000) return "Just now";
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined });
  }

  const redeemCoinsNum = parseInt(redeemAmount, 10) || 0;
  const redeemValid = redeemCoinsNum >= 100 && redeemCoinsNum % 100 === 0 && redeemCoinsNum <= walletCoins;
  const allNetworkCount = downline.length + networkMembers.length;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPadding + 8, backgroundColor: colors.background, borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.text }]}>My Network</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.tint} colors={[colors.tint]} progressBackgroundColor={colors.card} />
        }
      >
        <LinearGradient
          colors={isDark ? ["#0F766E", "#134E4A"] : ["#14B8A6", "#0D9488"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroBanner}
        >
          <View style={styles.heroDecor}>
            <View style={[styles.heroCircle, styles.heroCircle1]} />
            <View style={[styles.heroCircle, styles.heroCircle2]} />
          </View>
          <View style={styles.heroContent}>
            <View style={styles.heroIdRow}>
              <Text style={styles.heroIdLabel}>Your ID</Text>
              <View style={styles.heroIdBadge}>
                <Text style={styles.heroIdText}>{uniqueId || "\u2014"}</Text>
              </View>
            </View>
            <Text style={styles.heroName}>{profile?.name || user?.name || ""}</Text>
            {profile?.sponsorId ? (
              <Text style={styles.heroSponsor}>Sponsor: {profile.sponsorId}</Text>
            ) : null}
            <View style={styles.heroStatsRow}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatValue}>{allNetworkCount}</Text>
                <Text style={styles.heroStatLabel}>Network Members</Text>
              </View>
              <View style={styles.heroStatDivider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatValue}>{walletCoins}</Text>
                <Text style={styles.heroStatLabel}>Coins Earned</Text>
              </View>
            </View>
          </View>
        </LinearGradient>

        {loading ? (
          <ActivityIndicator size="large" color={colors.tint} style={{ marginVertical: 40 }} />
        ) : (
          <>
            <View style={[styles.idCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.idCardTop}>
                <View>
                  <Text style={[styles.idCardLabel, { color: colors.textSecondary }]}>Your Sponsor ID</Text>
                  <Text style={[styles.idCardValue, { color: colors.text }]}>{uniqueId || "\u2014"}</Text>
                </View>
                <View style={styles.idCardActions}>
                  <Pressable
                    style={[styles.idCardBtn, { backgroundColor: codeCopied ? "#22C55E" : colors.tint }]}
                    onPress={handleCopyId}
                    disabled={!uniqueId}
                  >
                    <Ionicons name={codeCopied ? "checkmark" : "copy-outline"} size={16} color="#FFF" />
                    <Text style={styles.idCardBtnText}>{codeCopied ? "Copied" : "Copy"}</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.idCardBtn, { backgroundColor: isDark ? "#0F766E" : "#14B8A6" }]}
                    onPress={handleShare}
                    disabled={!uniqueId}
                  >
                    <Ionicons name="share-social-outline" size={16} color="#FFF" />
                    <Text style={styles.idCardBtnText}>Share</Text>
                  </Pressable>
                </View>
              </View>
            </View>

            <View style={[styles.tabsRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Pressable
                style={[styles.tabBtn, activeSection === "network" && { backgroundColor: colors.tint }]}
                onPress={() => setActiveSection("network")}
              >
                <Ionicons name="people" size={16} color={activeSection === "network" ? "#FFF" : colors.textSecondary} />
                <Text style={[styles.tabBtnText, { color: activeSection === "network" ? "#FFF" : colors.textSecondary }]}>
                  Network ({allNetworkCount})
                </Text>
              </Pressable>
              <Pressable
                style={[styles.tabBtn, activeSection === "earning" && { backgroundColor: colors.tint }]}
                onPress={() => setActiveSection("earning")}
              >
                <Ionicons name="wallet" size={16} color={activeSection === "earning" ? "#FFF" : colors.textSecondary} />
                <Text style={[styles.tabBtnText, { color: activeSection === "earning" ? "#FFF" : colors.textSecondary }]}>
                  My Earning
                </Text>
              </Pressable>
            </View>

            {activeSection === "network" ? (
              <View style={styles.sectionWrap}>
                <Pressable
                  style={({ pressed }) => [styles.addMemberBtn, { backgroundColor: colors.tint, opacity: pressed ? 0.85 : 1 }]}
                  onPress={openRegisterModal}
                >
                  <Ionicons name="person-add" size={18} color="#FFF" />
                  <Text style={styles.addMemberBtnText}>Register Member</Text>
                </Pressable>

                {downline.length > 0 && (
                  <View style={{ marginBottom: 16 }}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Direct Referrals ({downline.length})</Text>
                    {downline.map((member, i) => (
                      <View key={member.id}>
                        {i > 0 && <View style={styles.memberSep} />}
                        <View style={[styles.memberRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
                          <View style={[styles.memberAvatar, { backgroundColor: isDark ? "#1E293B" : "#E2E8F0" }]}>
                            <Text style={[styles.memberAvatarText, { color: colors.tint }]}>
                              {(member.name || "?").charAt(0).toUpperCase()}
                            </Text>
                          </View>
                          <View style={styles.memberInfo}>
                            <Text style={[styles.memberName, { color: colors.text }]} numberOfLines={1}>{member.name}</Text>
                            <Text style={[styles.memberMeta, { color: colors.textSecondary }]}>
                              {member.uniqueId || "\u2014"} {member.createdAt ? `\u2022 Joined ${formatDate(member.createdAt)}` : ""}
                            </Text>
                          </View>
                          <View style={[styles.memberBadge, { backgroundColor: "#8B5CF615" }]}>
                            <Text style={[styles.memberBadgeText, { color: "#8B5CF6" }]}>Referral</Text>
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                )}

                {networkMembers.length > 0 && (
                  <View style={{ marginBottom: 16 }}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Registered Members ({networkMembers.length})</Text>
                    {networkMembers.map((member, i) => (
                      <View key={member.id}>
                        {i > 0 && <View style={styles.memberSep} />}
                        <Pressable
                          style={[styles.memberRow, { backgroundColor: colors.card, borderColor: colors.border }]}
                          onLongPress={() => handleRemoveMember(member)}
                        >
                          <View style={[styles.memberAvatar, { backgroundColor: isDark ? "#1E293B" : "#E2E8F0" }]}>
                            <Text style={[styles.memberAvatarText, { color: "#14B8A6" }]}>
                              {(member.memberName || "?").charAt(0).toUpperCase()}
                            </Text>
                          </View>
                          <View style={styles.memberInfo}>
                            <Text style={[styles.memberName, { color: colors.text }]} numberOfLines={1}>{member.memberName}</Text>
                            <Text style={[styles.memberMeta, { color: colors.textSecondary }]}>
                              {member.memberUniqueId} {member.addedAt ? `\u2022 ${formatDate(member.addedAt)}` : ""}
                            </Text>
                          </View>
                          <View style={[styles.memberBadge, { backgroundColor: "#14B8A615" }]}>
                            <Text style={[styles.memberBadgeText, { color: "#14B8A6" }]}>Registered</Text>
                          </View>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                )}

                {downline.length === 0 && networkMembers.length === 0 && (
                  <View style={styles.emptyState}>
                    <View style={[styles.emptyIcon, { backgroundColor: isDark ? "#1E293B" : "#F1F5F9" }]}>
                      <Ionicons name="people-outline" size={32} color={colors.textSecondary} />
                    </View>
                    <Text style={[styles.emptyTitle, { color: colors.textSecondary }]}>No members yet</Text>
                    <Text style={[styles.emptyDesc, { color: colors.textSecondary }]}>Register members to build your network!</Text>
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.sectionWrap}>
                <View style={[styles.coinCard, { backgroundColor: isDark ? "#1E293B" : "#FFFBEB", borderColor: isDark ? "#F59E0B30" : "#F59E0B40" }]}>
                  <View style={styles.coinCardTop}>
                    <View style={styles.coinCardLeft}>
                      <View style={[styles.coinIconWrap, { backgroundColor: "#F59E0B20" }]}>
                        <Ionicons name="wallet" size={24} color="#F59E0B" />
                      </View>
                      <View>
                        <Text style={[styles.coinCardLabel, { color: colors.textSecondary }]}>Your Coins</Text>
                        <Text style={[styles.coinCardValue, { color: colors.text }]}>{walletCoins.toLocaleString()}</Text>
                        <Text style={[styles.coinCardSub, { color: colors.textSecondary }]}>
                          Worth {"\u20B9"}{rupeeEquivalent.toFixed(0)}
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      style={({ pressed }) => [
                        styles.redeemBtn,
                        {
                          backgroundColor: walletCoins >= 100 ? "#F59E0B" : isDark ? "#374151" : "#E5E7EB",
                          opacity: pressed && walletCoins >= 100 ? 0.85 : 1,
                        },
                      ]}
                      onPress={() => {
                        if (walletCoins >= 100) {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                          setRedeemVisible(true);
                        } else {
                          Alert.alert("Not Enough Coins", "You need at least 100 coins to redeem.");
                        }
                      }}
                    >
                      <Ionicons name="swap-horizontal" size={16} color={walletCoins >= 100 ? "#FFF" : colors.textSecondary} />
                      <Text style={[styles.redeemBtnText, { color: walletCoins >= 100 ? "#FFF" : colors.textSecondary }]}>Redeem</Text>
                    </Pressable>
                  </View>
                  <View style={[styles.coinInfoRow, { borderTopColor: isDark ? "#F59E0B20" : "#F59E0B30" }]}>
                    <Ionicons name="information-circle-outline" size={14} color={colors.textSecondary} />
                    <Text style={[styles.coinInfoText, { color: colors.textSecondary }]}>100 coins = {"\u20B9"}10 (added to your wallet balance)</Text>
                  </View>
                </View>

                <Text style={[styles.sectionTitle, { color: colors.text }]}>Earning Activity</Text>
                {transactions.length === 0 ? (
                  <View style={styles.emptyState}>
                    <View style={[styles.emptyIcon, { backgroundColor: isDark ? "#1E293B" : "#F1F5F9" }]}>
                      <Ionicons name="wallet-outline" size={32} color={colors.textSecondary} />
                    </View>
                    <Text style={[styles.emptyTitle, { color: colors.textSecondary }]}>No earning activity yet</Text>
                    <Text style={[styles.emptyDesc, { color: colors.textSecondary }]}>Build your network to start earning!</Text>
                  </View>
                ) : (
                  transactions.map((txn, i) => (
                    <View key={txn.id}>
                      {i > 0 && <View style={[styles.txnSep, { backgroundColor: colors.border }]} />}
                      <View style={styles.txnRow}>
                        <View style={[styles.txnIcon, { backgroundColor: txn.type === "redemption" ? "#3B82F610" : "#F59E0B10" }]}>
                          <Ionicons
                            name={txn.type === "redemption" ? "swap-horizontal" : "gift"}
                            size={16}
                            color={txn.type === "redemption" ? "#3B82F6" : "#F59E0B"}
                          />
                        </View>
                        <View style={styles.txnInfo}>
                          <Text style={[styles.txnDesc, { color: colors.text }]} numberOfLines={1}>{txn.description}</Text>
                          <Text style={[styles.txnDate, { color: colors.textSecondary }]}>{formatDate(txn.createdAt)}</Text>
                        </View>
                        <View style={styles.txnRight}>
                          <Text style={[styles.txnAmount, { color: txn.coins > 0 ? "#10B981" : "#EF4444" }]}>
                            {txn.coins > 0 ? "+" : ""}{txn.coins}
                          </Text>
                          <Text style={[styles.txnCoinLabel, { color: colors.textSecondary }]}>coins</Text>
                        </View>
                      </View>
                    </View>
                  ))
                )}
              </View>
            )}

            <View style={{ height: 40 }} />
          </>
        )}
      </ScrollView>

      <Modal visible={regVisible} transparent animationType="slide" onRequestClose={() => setRegVisible(false)}>
        <View style={styles.regOverlay}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, justifyContent: "flex-end" }}>
            <View style={[styles.regBox, { backgroundColor: colors.card }]}>
              <View style={styles.regHeader}>
                <Text style={[styles.regTitle, { color: colors.text }]}>Register Member</Text>
                <Pressable onPress={() => setRegVisible(false)} hitSlop={12}>
                  <Ionicons name="close" size={24} color={colors.textSecondary} />
                </Pressable>
              </View>
              <Text style={[styles.regSubtitle, { color: colors.textSecondary }]}>
                Create an account for a new member. They will be added to your network with you as their sponsor.
              </Text>

              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
                <View>
                  <Text style={[styles.regLabel, { color: colors.textSecondary }]}>Full Name *</Text>
                  <View style={[styles.regInputWrap, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                    <Ionicons name="person-outline" size={18} color={colors.placeholder} />
                    <TextInput
                      style={[styles.regInput, { color: colors.text }]}
                      placeholder="Enter full name"
                      placeholderTextColor={colors.placeholder}
                      value={regName}
                      onChangeText={setRegName}
                      autoCapitalize="words"
                    />
                  </View>
                </View>

                <View>
                  <Text style={[styles.regLabel, { color: colors.textSecondary }]}>Email *</Text>
                  <View style={[styles.regInputWrap, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                    <Ionicons name="mail-outline" size={18} color={colors.placeholder} />
                    <TextInput
                      style={[styles.regInput, { color: colors.text }]}
                      placeholder="email@example.com"
                      placeholderTextColor={colors.placeholder}
                      value={regEmail}
                      onChangeText={setRegEmail}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>
                </View>

                <View>
                  <Text style={[styles.regLabel, { color: colors.textSecondary }]}>Phone Number *</Text>
                  <View style={[styles.regInputWrap, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                    <Ionicons name="call-outline" size={18} color={colors.placeholder} />
                    <TextInput
                      style={[styles.regInput, { color: colors.text }]}
                      placeholder="9876543210"
                      placeholderTextColor={colors.placeholder}
                      value={regPhone}
                      onChangeText={setRegPhone}
                      keyboardType="phone-pad"
                    />
                  </View>
                </View>

                <View>
                  <Text style={[styles.regLabel, { color: colors.textSecondary }]}>Password *</Text>
                  <View style={[styles.regInputWrap, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                    <Ionicons name="lock-closed-outline" size={18} color={colors.placeholder} />
                    <TextInput
                      style={[styles.regInput, { color: colors.text }]}
                      placeholder="Min. 6 characters"
                      placeholderTextColor={colors.placeholder}
                      value={regPassword}
                      onChangeText={setRegPassword}
                      secureTextEntry={!regShowPassword}
                      autoCapitalize="none"
                    />
                    <Pressable onPress={() => setRegShowPassword(!regShowPassword)} hitSlop={12}>
                      <Ionicons name={regShowPassword ? "eye-off-outline" : "eye-outline"} size={18} color={colors.placeholder} />
                    </Pressable>
                  </View>
                </View>

                <View style={[styles.regSponsorInfo, { backgroundColor: isDark ? "#0F766E20" : "#14B8A610", borderColor: isDark ? "#14B8A630" : "#14B8A640" }]}>
                  <Ionicons name="link" size={16} color="#14B8A6" />
                  <Text style={[styles.regSponsorText, { color: colors.text }]}>Sponsor ID: <Text style={{ fontFamily: "Inter_700Bold", color: "#14B8A6" }}>{uniqueId}</Text></Text>
                </View>

                {!!regError && (
                  <View style={[styles.regErrorBox, { backgroundColor: "#EF444415" }]}>
                    <Ionicons name="alert-circle" size={16} color="#EF4444" />
                    <Text style={styles.regErrorText}>{regError}</Text>
                  </View>
                )}

                <Pressable
                  style={({ pressed }) => [styles.regSubmitBtn, { backgroundColor: colors.tint, opacity: pressed ? 0.9 : 1 }]}
                  onPress={handleRegisterMember}
                  disabled={registering}
                >
                  {registering ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Text style={styles.regSubmitText}>Register & Add to Network</Text>
                  )}
                </Pressable>

                <View style={{ height: 20 }} />
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      <Modal visible={redeemVisible} transparent animationType="fade" onRequestClose={() => setRedeemVisible(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => { Keyboard.dismiss(); setRedeemVisible(false); }}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.modalKAV}>
            <Pressable style={[styles.modalBox, { backgroundColor: colors.card }]} onPress={(e) => e.stopPropagation()}>
              <View style={[styles.modalHandle, { backgroundColor: colors.border }]} />
              <Text style={[styles.modalTitle, { color: colors.text }]}>Redeem Coins</Text>
              <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>
                Available: {walletCoins.toLocaleString()} coins
              </Text>

              <View style={styles.presetGrid}>
                {REDEEM_PRESETS.filter((p) => p <= walletCoins).map((amt) => (
                  <Pressable
                    key={amt}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: selectedPreset === amt ? "#F59E0B15" : isDark ? "#1E293B" : "#F1F5F9",
                        borderColor: selectedPreset === amt ? "#F59E0B" : colors.border,
                      },
                    ]}
                    onPress={() => handlePresetTap(amt)}
                  >
                    <Text style={[styles.presetText, { color: selectedPreset === amt ? "#F59E0B" : colors.text }]}>{amt}</Text>
                    <Text style={[styles.presetSub, { color: colors.textSecondary }]}>= {"\u20B9"}{(amt / 100) * 10}</Text>
                  </Pressable>
                ))}
              </View>

              <View style={[styles.customInputWrap, { backgroundColor: isDark ? "#1E293B" : "#F1F5F9", borderColor: colors.border }]}>
                <Ionicons name="logo-bitcoin" size={18} color={colors.textSecondary} />
                <TextInput
                  style={[styles.customInput, { color: colors.text }]}
                  placeholder="Enter coins (multiples of 100)"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="number-pad"
                  value={redeemAmount}
                  onChangeText={handleRedeemAmountChange}
                  returnKeyType="done"
                  onSubmitEditing={() => Keyboard.dismiss()}
                />
              </View>

              {redeemCoinsNum > 0 && (
                <View style={[styles.redeemPreview, { backgroundColor: isDark ? "#06492430" : "#ECFDF5", borderColor: isDark ? "#10B98130" : "#10B98140" }]}>
                  <Text style={[styles.redeemPreviewText, { color: "#10B981" }]}>
                    You'll receive {"\u20B9"}{((redeemCoinsNum / 100) * 10).toFixed(0)} in your wallet
                  </Text>
                </View>
              )}
              {redeemCoinsNum > 0 && redeemCoinsNum % 100 !== 0 && (
                <Text style={[styles.errorHint, { color: "#EF4444" }]}>Must be in multiples of 100</Text>
              )}
              {redeemCoinsNum > walletCoins && (
                <Text style={[styles.errorHint, { color: "#EF4444" }]}>Not enough coins</Text>
              )}

              <Pressable
                style={({ pressed }) => [
                  styles.redeemConfirmBtn,
                  {
                    backgroundColor: redeemValid ? "#F59E0B" : isDark ? "#374151" : "#D1D5DB",
                    opacity: pressed && redeemValid ? 0.85 : 1,
                  },
                ]}
                onPress={handleRedeem}
                disabled={!redeemValid || redeeming}
              >
                {redeeming ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={[styles.redeemConfirmText, { color: redeemValid ? "#FFF" : colors.textSecondary }]}>
                    {redeemValid ? `Redeem ${redeemCoinsNum} Coins` : "Select coins to redeem"}
                  </Text>
                )}
              </Pressable>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold" },
  scroll: { paddingHorizontal: 16, paddingTop: 20 },

  heroBanner: {
    borderRadius: 20, padding: 24, marginBottom: 16, overflow: "hidden", position: "relative" as const,
  },
  heroDecor: { position: "absolute" as const, top: 0, right: 0, bottom: 0, left: 0 },
  heroCircle: { position: "absolute" as const, borderRadius: 100, backgroundColor: "rgba(255,255,255,0.08)" },
  heroCircle1: { width: 140, height: 140, top: -40, right: -30 },
  heroCircle2: { width: 100, height: 100, bottom: -30, left: -20 },
  heroContent: { zIndex: 1 },
  heroIdRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  heroIdLabel: { fontSize: 12, fontFamily: "Inter_500Medium", color: "rgba(255,255,255,0.7)" },
  heroIdBadge: {
    backgroundColor: "rgba(255,255,255,0.2)", paddingHorizontal: 12, paddingVertical: 4, borderRadius: 8,
  },
  heroIdText: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#FFF", letterSpacing: 1.5 },
  heroName: { fontSize: 22, fontFamily: "Inter_700Bold", color: "#FFF", marginBottom: 4 },
  heroSponsor: { fontSize: 13, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.7)", marginBottom: 16 },
  heroStatsRow: { flexDirection: "row", alignItems: "center", marginTop: 8 },
  heroStat: { flex: 1, alignItems: "center" },
  heroStatValue: { fontSize: 24, fontFamily: "Inter_700Bold", color: "#FFF" },
  heroStatLabel: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.7)", marginTop: 2 },
  heroStatDivider: { width: 1, height: 36, backgroundColor: "rgba(255,255,255,0.2)" },

  idCard: { padding: 16, borderRadius: 16, borderWidth: 1, marginBottom: 16 },
  idCardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  idCardLabel: { fontSize: 12, fontFamily: "Inter_400Regular", marginBottom: 4 },
  idCardValue: { fontSize: 22, fontFamily: "Inter_700Bold", letterSpacing: 2 },
  idCardActions: { flexDirection: "row", gap: 8 },
  idCardBtn: {
    flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10,
  },
  idCardBtnText: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#FFF" },

  tabsRow: {
    flexDirection: "row", borderRadius: 12, borderWidth: 1, padding: 4, marginBottom: 16, gap: 4,
  },
  tabBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    paddingVertical: 10, borderRadius: 10,
  },
  tabBtnText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },

  sectionWrap: { marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold", marginBottom: 14 },

  addMemberBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    paddingVertical: 14, borderRadius: 14, marginBottom: 20,
  },
  addMemberBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: "#FFF" },

  emptyState: { alignItems: "center", paddingVertical: 36 },
  emptyIcon: {
    width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", marginBottom: 12,
  },
  emptyTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold", marginBottom: 4 },
  emptyDesc: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center" },

  memberRow: {
    flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, borderWidth: 1,
  },
  memberSep: { height: 8 },
  memberAvatar: {
    width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center",
  },
  memberAvatarText: { fontSize: 18, fontFamily: "Inter_700Bold" },
  memberInfo: { flex: 1 },
  memberName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  memberMeta: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  memberBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  memberBadgeText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },

  coinCard: { padding: 18, borderRadius: 16, borderWidth: 1, marginBottom: 20 },
  coinCardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  coinCardLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  coinIconWrap: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  coinCardLabel: { fontSize: 12, fontFamily: "Inter_400Regular" },
  coinCardValue: { fontSize: 26, fontFamily: "Inter_700Bold" },
  coinCardSub: { fontSize: 12, fontFamily: "Inter_400Regular" },
  redeemBtn: {
    flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10,
  },
  redeemBtnText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  coinInfoRow: {
    flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 12, marginTop: 14, borderTopWidth: StyleSheet.hairlineWidth,
  },
  coinInfoText: { fontSize: 12, fontFamily: "Inter_400Regular" },

  txnRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  txnIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  txnInfo: { flex: 1 },
  txnDesc: { fontSize: 14, fontFamily: "Inter_500Medium" },
  txnDate: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  txnRight: { alignItems: "flex-end" as const },
  txnAmount: { fontSize: 15, fontFamily: "Inter_700Bold" },
  txnCoinLabel: { fontSize: 10, fontFamily: "Inter_400Regular", marginTop: 1 },
  txnSep: { height: StyleSheet.hairlineWidth, marginLeft: 48 },

  regOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)" },
  regBox: {
    borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingBottom: 20,
    maxHeight: "90%",
  },
  regHeader: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingTop: 16, marginBottom: 6,
  },
  regTitle: { fontSize: 20, fontFamily: "Inter_700Bold" },
  regSubtitle: { fontSize: 13, fontFamily: "Inter_400Regular", marginBottom: 18, lineHeight: 18 },
  regLabel: { fontSize: 13, fontFamily: "Inter_500Medium", marginBottom: 6, marginLeft: 4 },
  regInputWrap: {
    flexDirection: "row", alignItems: "center", borderRadius: 14, paddingHorizontal: 14,
    height: 50, gap: 10, borderWidth: 1,
  },
  regInput: { flex: 1, fontSize: 15, fontFamily: "Inter_400Regular" },
  regSponsorInfo: {
    flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 12, paddingHorizontal: 14,
    borderRadius: 12, borderWidth: 1,
  },
  regSponsorText: { fontSize: 14, fontFamily: "Inter_500Medium" },
  regErrorBox: {
    flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 12,
  },
  regErrorText: { fontSize: 13, fontFamily: "Inter_500Medium", color: "#EF4444", flex: 1 },
  regSubmitBtn: {
    height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center", marginTop: 4,
  },
  regSubmitText: { color: "#FFF", fontSize: 16, fontFamily: "Inter_600SemiBold" },

  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalKAV: { flex: 1, justifyContent: "flex-end" },
  modalBox: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingBottom: 36 },
  modalHandle: { width: 36, height: 4, borderRadius: 2, alignSelf: "center", marginTop: 10, marginBottom: 14 },
  modalTitle: { fontSize: 20, fontFamily: "Inter_700Bold", marginBottom: 4 },
  modalSubtitle: { fontSize: 13, fontFamily: "Inter_400Regular", marginBottom: 18 },

  presetGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 14 },
  presetChip: {
    flex: 1, minWidth: "45%", alignItems: "center", paddingVertical: 12, borderRadius: 12, borderWidth: 1.5,
  },
  presetText: { fontSize: 18, fontFamily: "Inter_700Bold" },
  presetSub: { fontSize: 11, fontFamily: "Inter_400Regular", marginTop: 2 },

  customInputWrap: {
    flexDirection: "row", alignItems: "center", borderRadius: 12, borderWidth: 1,
    paddingHorizontal: 14, height: 50, marginBottom: 12, gap: 8,
  },
  customInput: { flex: 1, fontSize: 16, fontFamily: "Inter_400Regular" },

  redeemPreview: {
    paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, marginBottom: 12, alignItems: "center",
  },
  redeemPreviewText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  errorHint: { fontSize: 12, fontFamily: "Inter_400Regular", marginBottom: 8 },
  redeemConfirmBtn: { alignItems: "center", paddingVertical: 16, borderRadius: 14 },
  redeemConfirmText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
