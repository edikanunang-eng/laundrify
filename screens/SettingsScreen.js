import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  Alert, 
  ActivityIndicator,
  ScrollView,
  Switch,
  Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import * as FileSystem from 'expo-file-system';
import * as Device from 'expo-device';
import * as MailComposer from 'expo-mail-composer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../supabase';

export default function SettingsScreen({ isDarkMode, setIsDarkMode, navigation }) {
  const [loading, setLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);

  const theme = {
    background: isDarkMode ? '#121212' : '#ffffff',
    text: isDarkMode ? '#ffffff' : '#000000',
    subText: isDarkMode ? '#aaaaaa' : '#8e8e93',
    card: isDarkMode ? '#1e1e1e' : '#f9f9f9',
    border: isDarkMode ? '#333333' : '#eeeeee',
    danger: '#FF3B30',
  };

  useEffect(() => {
    const checkNotificationStatus = async () => {
      const { status } = await Notifications.getPermissionsAsync();
      setNotificationsEnabled(status === 'granted');
    };
    checkNotificationStatus();
  }, []);

  const handleThemeToggle = async (value) => {
    setIsDarkMode(value);
    try {
      await AsyncStorage.setItem('isDarkMode', JSON.stringify(value));
    } catch (e) {
      console.error("Error saving theme", e);
    }
  };

  const toggleNotifications = async (value) => {
    setNotificationsEnabled(value);
    
    if (value) {
      if (!Device.isDevice) {
        Alert.alert("Simulator", "Push notifications require a physical device.");
        setNotificationsEnabled(false);
        return;
      }

      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== 'granted') {
        Alert.alert("Permission Denied", "Please enable notifications in system settings.");
        setNotificationsEnabled(false);
        return;
      }
    }
    // Optional: You can save preference to AsyncStorage or profiles if needed
  };

  const handleClearCache = async () => {
    try {
      setLoading(true);
      const cacheDir = FileSystem.cacheDirectory;
      if (cacheDir) {
        const files = await FileSystem.readDirectoryAsync(cacheDir);
        for (const file of files) {
          try {
            await FileSystem.deleteAsync(cacheDir + file, { idempotent: true });
          } catch (fileErr) {
            console.log(`Could not delete ${file}`);
          }
        }
      }
      Alert.alert("Success", "App cache cleared!");
    } catch (e) {
      Alert.alert("Error", "Could not access cache directory.");
    } finally {
      setLoading(false);
    }
  };

  const handleReportBug = async () => {
    const isAvailable = await MailComposer.isAvailableAsync();
    if (isAvailable) {
      await MailComposer.composeAsync({
        recipients: ['help@laundrify.com.ng'], 
        subject: `issue Report - Laundrify Customer App - ${Platform.OS}`,
        body: `\n\n--- Device Info ---\nOS: ${Platform.OS} ${Platform.Version}\nModel: ${Device.modelName}\n\nDescribe your issue here:`,
      });
    } else {
      Alert.alert("Support", "Please email: help@laundrify.com.ng");
    }
  };

  const handleLogout = async () => {
    Alert.alert("Logout", "Are you sure?", [
      { text: "Cancel", style: "cancel" },
      { text: "Logout", style: "destructive", onPress: async () => {
          setLoading(true);
          await supabase.auth.signOut();
          setLoading(false);
          navigation.replace('Auth');
        }}
    ]);
  };

  const handleDeleteAccount = async () => {
    Alert.alert(
      "Delete Account",
      "This will permanently delete your account, profile and all related data.\n\nThis action cannot be undone.\n\nAre you sure?",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Delete Permanently", 
          style: "destructive", 
          onPress: async () => {
            setDeleteLoading(true);
            try {
              const { data: { user } } = await supabase.auth.getUser();
              if (!user) throw new Error("No user found");

              // Delete related data first
              await supabase.from('profiles').delete().eq('id', user.id);
              await supabase.from('reviews').delete().eq('customer_id', user.id);
              await supabase.from('orders').delete().eq('customer_id', user.id);
              // Add more tables here if you have them (e.g., cart, orders, etc.)

              // Delete the auth user
              const { error } = await supabase.auth.admin.deleteUser(user.id);
              if (error) throw error;

              Alert.alert("Account Deleted", "Your account has been permanently removed.");
              navigation.reset({ index: 0, routes: [{ name: 'Auth' }] });
            } catch (error) {
              Alert.alert("Delete Failed", error.message || "Could not delete account. Contact support.");
            } finally {
              setDeleteLoading(false);
            }
          }
        }
      ]
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>PREFERENCES</Text>
          
          <View style={[styles.settingItem, { borderBottomColor: theme.border }]}>
            <Text style={[styles.settingText, { color: theme.text }]}>Dark Mode</Text>
            <Switch 
              value={isDarkMode} 
              onValueChange={handleThemeToggle}
              trackColor={{ false: "#767577", true: "#bbd2f0" }}
              thumbColor={isDarkMode ? "#ffffff" : "#f4f3f4"}
            />
          </View>

          <View style={[styles.settingItem, { borderBottomColor: theme.border }]}>
            <Text style={[styles.settingText, { color: theme.text }]}>Enable Notifications</Text>
            <Switch 
              value={notificationsEnabled} 
              onValueChange={toggleNotifications}
              trackColor={{ false: "#767577", true: "#bbd2f0" }}
              thumbColor={notificationsEnabled ? "#ffffff" : "#f4f3f4"}
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>SYSTEM</Text>
          
          <TouchableOpacity 
            style={[styles.actionItem, { borderBottomColor: theme.border }]} 
            onPress={handleClearCache}
            disabled={loading}
          >
            <Text style={[styles.settingText, { color: theme.text }]}>Clear App Cache</Text>
            <Text style={[styles.subText, { color: theme.subText }]}>Free up space </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionItem} onPress={handleReportBug}>
            <Text style={[styles.settingText, { color: theme.text }]}>Report a issue</Text>
            <Text style={[styles.subText, { color: theme.subText }]}>Check your spam folder if you don't see our reply in your inbox.</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          {/* Logout */}
          <TouchableOpacity 
            style={styles.logoutButton} 
            onPress={handleLogout}
            disabled={loading}
          >
            {loading ? <ActivityIndicator color="#FF3B30" /> : <Text style={styles.logoutText}>➜] Logout</Text>}
          </TouchableOpacity>

          {/* Delete Account – right below Logout, bold red block */}
          <TouchableOpacity 
            style={styles.deleteButton} 
            onPress={handleDeleteAccount}
            disabled={deleteLoading}
          >
            {deleteLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.deleteText}>Delete Account</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { flexGrow: 1, padding: 20 },
  section: { marginBottom: 32 },
  sectionTitle: { 
    fontSize: 13, 
    fontWeight: '700', 
    color: '#8e8e93', 
    textTransform: 'uppercase', 
    marginBottom: 12, 
    letterSpacing: 1 
  },
  settingItem: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    paddingVertical: 14,
    borderBottomWidth: 0.5,
  },
  actionItem: {
    paddingVertical: 14,
    borderBottomWidth: 0.5,
  },
  settingText: { fontSize: 16, fontWeight: '500' },
  subText: { fontSize: 12, marginTop: 4 },
  footer: { 
    marginTop: 'auto', 
    paddingBottom: 40,
    paddingHorizontal: 10 
  },
  logoutButton: {
    borderWidth: 1,
    borderColor: '#FF3B30',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: 'rgba(255, 59, 48, 0.05)',
    marginBottom: 12,  // Space between logout and delete
  },
  logoutText: { 
    color: '#FF3B30', 
    fontSize: 16, 
    fontWeight: 'bold' 
  },
  deleteButton: {
    backgroundColor: '#FF3B30',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
  },
  deleteText: { 
    color: '#fff', 
    fontSize: 16, 
    fontWeight: 'bold' 
  },
});