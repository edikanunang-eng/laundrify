import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  ActivityIndicator,
  ScrollView, 
  Alert 
} from 'react-native';
import { supabase } from '../supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function ServicesScreen({ route, navigation, isDarkMode }) {
  const { laundryId } = route.params || {};

  const [laundry, setLaundry] = useState(null);
  const [serviceCategories, setServiceCategories] = useState({}); 
  const [expandedCategories, setExpandedCategories] = useState({}); 
  const [quantities, setQuantities] = useState({}); 
  const [total, setTotal] = useState(0);
  const [currency, setCurrency] = useState('₦');
  const [loading, setLoading] = useState(true);

  const theme = {
    background: isDarkMode ? '#121212' : '#ffffff',
    text: isDarkMode ? '#ffffff' : '#000000',
    subText: isDarkMode ? '#aaaaaa' : '#666666',
    card: isDarkMode ? '#1e1e1e' : '#f9f9f9',
    border: isDarkMode ? '#333' : '#eeeeee',
    accent: '#007AFF', 
  };

  useEffect(() => {
    if (!laundryId) {
      Alert.alert('Error', 'Laundry ID is missing');
      navigation.goBack();
      return;
    }
    fetchLaundryAndServices();
  }, [laundryId]);

  const fetchLaundryAndServices = async () => {
    setLoading(true);
    try {
      const { data: laundryData, error } = await supabase
        .from('laundries')
        .select('*')
        .eq('id', laundryId)
        .single();

      if (error) throw error;
      if (!laundryData) throw new Error('Laundry not found');

      setLaundry(laundryData);
      setServiceCategories(laundryData.services || {});
      setCurrency(laundryData.currency_code || '₦');

      const initialQuantities = {};
      const initialExpanded = {};
      Object.keys(laundryData.services || {}).forEach(category => {
        initialExpanded[category] = false;
        laundryData.services[category].forEach((_, index) => {
          const key = `${category}-${index}`;
          initialQuantities[key] = 0;
        });
      });
      setQuantities(initialQuantities);
      setExpandedCategories(initialExpanded);

    } catch (error) {
      console.error('Error fetching services:', error);
      Alert.alert('Error', 'Could not load services for this laundry');
      setServiceCategories({});
    } finally {
      setLoading(false);
    }
  };

  const toggleCategory = (category) => {
    setExpandedCategories(prev => ({
      ...prev,
      [category]: !prev[category]
    }));
  };

  const updateQuantity = (category, index, change) => {
    const key = `${category}-${index}`;
    setQuantities(prev => {
      const newQty = Math.max(0, (prev[key] || 0) + change);
      return { ...prev, [key]: newQty };
    });
  };

  useEffect(() => {
    let sum = 0;
    Object.keys(serviceCategories).forEach(category => {
      serviceCategories[category].forEach((service, index) => {
        const key = `${category}-${index}`;
        const qty = quantities[key] || 0;
        sum += qty * (service.price || 0);
      });
    });
    setTotal(sum);
  }, [quantities, serviceCategories]);

  // FIXED: Now merges with existing cart items instead of overwriting
  const addToCart = async () => {
    const selectedItems = [];
    Object.keys(serviceCategories).forEach(category => {
      serviceCategories[category].forEach((service, index) => {
        const key = `${category}-${index}`;
        const qty = quantities[key] || 0;
        if (qty > 0) {
          selectedItems.push({
            category,
            ...service,
            quantity: qty,
            subtotal: qty * service.price
          });
        }
      });
    });

    if (selectedItems.length === 0) {
      Alert.alert('Empty Cart', 'Please select at least one service');
      return;
    }

    try {
      const currentCart = await AsyncStorage.getItem('cart');
      let cart = currentCart ? JSON.parse(currentCart) : [];

      const existingIndex = cart.findIndex(group => group.laundry_id === laundry.id);

      if (existingIndex !== -1) {
        // --- MERGING LOGIC ---
        let mergedItems = [...cart[existingIndex].items];

        selectedItems.forEach(newItem => {
          const itemIndex = mergedItems.findIndex(
            i => i.name === newItem.name && i.category === newItem.category
          );
          
          if (itemIndex !== -1) {
            // Update existing item quantity
            mergedItems[itemIndex].quantity += newItem.quantity;
            mergedItems[itemIndex].subtotal = mergedItems[itemIndex].quantity * mergedItems[itemIndex].price;
          } else {
            // Add as new item to existing laundry group
            mergedItems.push(newItem);
          }
        });

        cart[existingIndex].items = mergedItems;
        cart[existingIndex].total = mergedItems.reduce((s, i) => s + i.subtotal, 0);
        cart[existingIndex].added_at = new Date().toISOString();
      } else {
        // New laundry group
        cart.push({
          laundry_id: laundry.id,
          laundry_name: laundry.name,
          currency_code: currency,
          items: selectedItems,
          total: total,
          added_at: new Date().toISOString()
        });
      }

      await AsyncStorage.setItem('cart', JSON.stringify(cart));

      Alert.alert(
        'Success', 
        `Cart updated for ${laundry.name}.`
      );
      navigation.navigate('Cart');
    } catch (e) {
      Alert.alert('Error', 'Could not update cart');
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  if (Object.keys(serviceCategories).length === 0) {
    return (
      <View style={styles.center}>
        <Text style={{ color: theme.subText, fontSize: 16 }}>
          No services available yet.
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={[styles.laundryName, { color: theme.text }]}>
          {laundry?.name || 'Services'}
        </Text>

        {Object.entries(serviceCategories).map(([category, items]) => {
          const isExpanded = expandedCategories[category] || false;

          return (
            <View key={category} style={styles.categorySection}>
              <TouchableOpacity 
                style={[styles.categoryHeader, { backgroundColor: theme.card, borderColor: theme.border }]}
                onPress={() => toggleCategory(category)}
              >
                <Text style={[styles.categoryTitle, { color: theme.accent }]}>
                  {category}
                </Text>
                <Text style={styles.expandIcon}>
                  {isExpanded ? '▲' : '▼'}
                </Text>
              </TouchableOpacity>

              {isExpanded && (
                <View style={styles.categoryContent}>
                  {items.map((service, index) => {
                    const key = `${category}-${index}`;
                    const qty = quantities[key] || 0;
                    const subtotal = qty * (service.price || 0);

                    return (
                      <View 
                        key={index} 
                        style={[styles.serviceItem, { borderColor: theme.border }]}
                      >
                        <View style={styles.serviceMain}>
                          <Text style={[styles.serviceName, { color: theme.text }]}>
                            {service.name}
                          </Text>
                          <Text style={[styles.price, { color: theme.accent }]}>
                            {currency}{service.price.toLocaleString()}
                          </Text>
                        </View>

                        <View style={styles.quantityControls}>
                          <TouchableOpacity 
                            style={styles.qtyBtn} 
                            onPress={() => updateQuantity(category, index, -1)}
                          >
                            <Text style={styles.qtySymbol}>-</Text>
                          </TouchableOpacity>

                          <Text style={[styles.qtyDisplay, { color: theme.text }]}>
                            {qty}
                          </Text>

                          <TouchableOpacity 
                            style={styles.qtyBtn} 
                            onPress={() => updateQuantity(category, index, 1)}
                          >
                            <Text style={styles.qtySymbol}>+</Text>
                          </TouchableOpacity>
                        </View>

                        {qty > 0 && (
                          <Text style={[styles.subtotalInline, { color: theme.subText }]}>
                            Subtotal: {currency}{subtotal.toLocaleString()}
                          </Text>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          );
        })}

        <View style={[styles.totalSection, { backgroundColor: theme.card }]}>
          <Text style={[styles.totalLabel, { color: theme.text }]}>Total Amount</Text>
          <Text style={[styles.totalValue, { color: theme.accent }]}>
            {currency}{total.toLocaleString()}
          </Text>
        </View>

        <TouchableOpacity 
          style={[
            styles.addToCartButton, 
            { backgroundColor: total > 0 ? theme.accent : '#ccc' }
          ]}
          onPress={addToCart}
          disabled={total === 0}
        >
          <Text style={styles.addToCartText}>
            Add to Cart {total > 0 ? `(${total.toLocaleString()} ${currency})` : ''}

          </Text>
        </TouchableOpacity>

        <View style={{ height: 80 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 140 },
  laundryName: { 
    fontSize: 24, 
    fontWeight: 'bold', 
    marginBottom: 20, 
    textAlign: 'center' 
  },
  categorySection: { marginBottom: 12 },
  categoryHeader: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  categoryTitle: { fontSize: 17, fontWeight: 'bold' },
  expandIcon: { fontSize: 16, fontWeight: 'bold' },
  categoryContent: { paddingTop: 4 },
  serviceItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    flexWrap: 'wrap',
  },
  serviceMain: {
    flex: 1,
    paddingRight: 12,
  },
  serviceName: { 
    fontSize: 15, 
    fontWeight: '600',
    flexShrink: 1,
  },
  price: { 
    fontSize: 15, 
    fontWeight: 'bold', 
    marginTop: 2 
  },
  quantityControls: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 120,
  },
  qtyBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#ddd',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f8f8f8',
  },
  qtySymbol: { fontSize: 18, fontWeight: 'bold' },
  qtyDisplay: { fontSize: 16, fontWeight: '600', marginHorizontal: 8 },
  subtotalInline: { 
    fontSize: 13, 
    marginTop: 4,
    width: '100%',
    textAlign: 'right',
  },
  totalSection: {
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 12,
    marginVertical: 20,
    alignItems: 'center',
    borderWidth: 1,
  },
  totalLabel: { fontSize: 15, fontWeight: '600', marginBottom: 6 },
  totalValue: { fontSize: 24, fontWeight: 'bold' },
  addToCartButton: {
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 30,
  },
  addToCartText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: 'bold',
  },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});