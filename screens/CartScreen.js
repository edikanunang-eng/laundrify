import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  ScrollView, 
  Alert,
  ActivityIndicator 
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function CartScreen({ navigation, isDarkMode }) {
  const [cartGroups, setCartGroups] = useState([]); // array of laundry groups
  const [loading, setLoading] = useState(true);
  const [expandedLaundry, setExpandedLaundry] = useState(null);

  const theme = {
    background: isDarkMode ? '#121212' : '#ffffff',
    text: isDarkMode ? '#ffffff' : '#000000',
    subText: isDarkMode ? '#aaaaaa' : '#666666',
    card: isDarkMode ? '#1e1e1e' : '#f9f9f9',
    border: isDarkMode ? '#333' : '#eeeeee',
    accent: '#007AFF',
    danger: '#FF3B30',
  };

  // FIXED: Correct listener syntax to ensure it refreshes every time you enter the screen
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      loadCart();
    });
  
    return unsubscribe;
  }, [navigation]);

  const loadCart = async () => {
    setLoading(true);
    try {
      const cartData = await AsyncStorage.getItem('cart');
      const cart = cartData ? JSON.parse(cartData) : [];
      setCartGroups(cart);
    } catch (e) {
      console.error('Error loading cart:', e);
    } finally {
      setLoading(false);
    }
  };

  const removeLaundryGroup = async (laundryId) => {
    Alert.alert(
      "Remove Laundry",
      "Remove all items from this laundry?",
      [
        { text: "Cancel", style: "cancel" },
        { 
          text: "Remove", 
          style: "destructive", 
          onPress: async () => {
            const updatedCart = cartGroups.filter(group => group.laundry_id !== laundryId);
            await AsyncStorage.setItem('cart', JSON.stringify(updatedCart));
            setCartGroups(updatedCart);
          }
        }
      ]
    );
  };

  const removeSingleItem = async (laundryId, itemIndex) => {
    const groupIndex = cartGroups.findIndex(g => g.laundry_id === laundryId);
    if (groupIndex === -1) return;

    const updatedGroup = { ...cartGroups[groupIndex] };
    updatedGroup.items.splice(itemIndex, 1);
    updatedGroup.total = updatedGroup.items.reduce((sum, item) => sum + (item.subtotal || 0), 0);

    const newCart = [...cartGroups];
    if (updatedGroup.items.length === 0) {
      newCart.splice(groupIndex, 1);
    } else {
      newCart[groupIndex] = updatedGroup;
    }

    await AsyncStorage.setItem('cart', JSON.stringify(newCart));
    setCartGroups(newCart);
  };

  const editLaundry = (laundryId) => {
    navigation.navigate('Services', { laundryId }); 
  };

  const proceedToCheckout = () => {
    if (cartGroups.length === 0) {
      Alert.alert("Cart Empty", "Add some items first");
      return;
    }
    if (cartGroups.length > 1) {
      Alert.alert(
        "Multiple Laundries",
        "You can only checkout one laundry at a time.\n\nPlease remove extra laundries or checkout one by one."
      );
      return;
    }

    navigation.navigate('Payment', { cartGroup: cartGroups[0] });
  };

  const grandTotal = cartGroups.reduce((sum, group) => sum + group.total, 0);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  if (cartGroups.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Text style={[styles.emptyText, { color: theme.subText }]}>
          Your cart is empty
        </Text>
        <TouchableOpacity 
          style={styles.shopButton}
          onPress={() => navigation.navigate('Home')}
        >
          <Text style={styles.shopButtonText}>Browse Laundries</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={[styles.title, { color: theme.text }]}>Your Cart</Text>

        {cartGroups.map((group, groupIndex) => (
          <View key={group.laundry_id} style={[styles.laundryCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <TouchableOpacity 
              style={styles.laundryHeader}
              onPress={() => setExpandedLaundry(expandedLaundry === group.laundry_id ? null : group.laundry_id)}
            >
              <Text style={[styles.laundryName, { color: theme.text }]}>
                {group.laundry_name}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[styles.groupTotal, { color: theme.accent }]}>
                  {group.currency_code}{group.total.toLocaleString()}
                </Text>
                <Text style={[styles.expandIcon, { color: theme.subText }]}>
                  {expandedLaundry === group.laundry_id ? ' ▲' : ' ▼'}
                </Text>
              </View>
            </TouchableOpacity>

            {expandedLaundry === group.laundry_id && (
              <View style={styles.itemsList}>
                {group.items.map((item, itemIndex) => (
                  <View key={itemIndex} style={[styles.itemRow, { borderBottomColor: theme.border }]}>
                    <View style={styles.itemInfo}>
                      <Text style={[styles.itemName, { color: theme.text }]}>
                        {item.name} × {item.quantity}
                      </Text>
                      <Text style={[styles.itemSubtotal, { color: theme.subText }]}>
                        {group.currency_code}{(item.subtotal || 0).toLocaleString()}
                      </Text>
                    </View>
                    <TouchableOpacity 
                      onPress={() => removeSingleItem(group.laundry_id, itemIndex)}
                    >
                      <Text style={styles.removeText}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            <View style={[styles.laundryActions, { borderTopColor: theme.border }]}>
              <TouchableOpacity 
                style={[styles.editButton, { backgroundColor: isDarkMode ? '#333' : '#f0f0f0' }]}
                onPress={() => editLaundry(group.laundry_id)}
              >
                <Text style={styles.editText}>Edit</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={[styles.removeButton, { backgroundColor: isDarkMode ? '#421' : '#ffebee' }]}
                onPress={() => removeLaundryGroup(group.laundry_id)}
              >
                <Text style={styles.removeText}>Remove Laundry</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}

        <View style={[styles.grandTotalCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.grandTotalLabel, { color: theme.text }]}>Grand Total</Text>
          <Text style={[styles.grandTotalValue, { color: theme.accent }]}>
            ₦{grandTotal.toLocaleString()}
          </Text>
        </View>

        <TouchableOpacity 
          style={[styles.checkoutButton, { backgroundColor: cartGroups.length === 1 ? theme.accent : '#ccc' }]}
          onPress={proceedToCheckout}
          disabled={cartGroups.length !== 1}
        >
          <Text style={styles.checkoutText}>
            {cartGroups.length === 1 ? 'Proceed to Checkout' : 'Checkout one laundry at a time'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 100 },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 20, textAlign: 'center' },
  laundryCard: {
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
    overflow: 'hidden',
  },
  laundryHeader: {
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  laundryName: { fontSize: 17, fontWeight: '600', flex: 1 },
  groupTotal: { fontSize: 16, fontWeight: 'bold' },
  expandIcon: { fontSize: 14, fontWeight: 'bold' },
  itemsList: { paddingHorizontal: 16, paddingBottom: 12 },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  itemInfo: { flex: 1 },
  itemName: { fontSize: 15 },
  itemSubtotal: { fontSize: 13, marginTop: 2 },
  removeText: { color: '#FF3B30', fontSize: 14 },
  laundryActions: {
    flexDirection: 'row',
    padding: 12,
    borderTopWidth: 1,
  },
  editButton: {
    flex: 1,
    padding: 12,
    alignItems: 'center',
    borderRadius: 8,
    marginRight: 6,
  },
  editText: { color: '#007AFF', fontWeight: '600' },
  removeButton: {
    flex: 1,
    padding: 12,
    alignItems: 'center',
    borderRadius: 8,
  },
  grandTotalCard: {
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginVertical: 20,
    borderWidth: 1,
  },
  grandTotalLabel: { fontSize: 16, fontWeight: '600' },
  grandTotalValue: { fontSize: 26, fontWeight: 'bold' },
  checkoutButton: {
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 30,
  },
  checkoutText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: 18, marginBottom: 20 },
  shopButton: { backgroundColor: '#007AFF', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 8 },
  shopButtonText: { color: '#fff', fontWeight: 'bold' }
});