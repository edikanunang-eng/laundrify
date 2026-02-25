import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  ActivityIndicator,
  Alert,
  ScrollView,
  TextInput,
  Modal,
  Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { supabase } from '../supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Paystack Public Key
const PAYSTACK_PUBLIC_KEY = 'pk_test_67fc651PbWWqgKDBDorh525uecKaGZD21FGSoCeR';

// Import PaystackPop only on web
let PaystackPop;
if (Platform.OS === 'web') {
  PaystackPop = require('@paystack/inline-js');
}

export default function PaymentScreen({ route, navigation, isDarkMode }) {
  const { cartGroup } = route.params || {};

  const [loading, setLoading] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [showWebView, setShowWebView] = useState(false);
  const [paystackUrl, setPaystackUrl] = useState('');
  const [paymentCompleted, setPaymentCompleted] = useState(false);
  const [orderId, setOrderId] = useState('');

  const theme = {
    background: isDarkMode ? '#121212' : '#ffffff',
    text: isDarkMode ? '#ffffff' : '#000000',
    subText: isDarkMode ? '#aaaaaa' : '#666666',
    card: isDarkMode ? '#1e1e1e' : '#f9f9f9',
    border: isDarkMode ? '#333' : '#eeeeee',
    accent: '#007AFF',
    success: '#4CAF50',
    danger: '#FF3B30',
    inputBg: isDarkMode ? '#2c2c2e' : '#fff',
  };

  useEffect(() => {
    if (!cartGroup) {
      Alert.alert('Error', 'No items in cart');
      navigation.goBack();
    }
  }, [cartGroup]);

  const validateForm = () => {
    if (!customerEmail.trim()) {
      Alert.alert('Required', 'Please enter your email');
      return false;
    }
    if (!customerName.trim()) {
      Alert.alert('Required', 'Please enter your name');
      return false;
    }
    if (!customerPhone.trim()) {
      Alert.alert('Required', 'Please enter your phone number');
      return false;
    }
    if (!customerAddress.trim()) {
      Alert.alert('Required', 'Please enter delivery address');
      return false;
    }
    
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(customerEmail)) {
      Alert.alert('Invalid Email', 'Please enter a valid email address');
      return false;
    }

    return true;
  };

  const handlePayment = async () => {
    if (!validateForm()) return;

    setLoading(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();

      // Format items_summary as text
      const itemsSummary = cartGroup.items
        .map(item => `${item.name} (${item.quantity}x)`)
        .join(', ');

      // Create order with status 'pending_payment'
      const { data: order, error: orderError } = await supabase
        .from('orders')
        .insert({
          laundry_id: cartGroup.laundry_id,
          customer_id: user?.id || null,
          customer_name: customerName,
          customer_phone: customerPhone,
          customer_address: customerAddress,
          customer_email: customerEmail,
          items_summary: itemsSummary,
          total_price: cartGroup.total,
          payment_method: 'online',
          status: 'pending_payment',
          payout_processed: false,
          created_at: new Date().toISOString()
        })
        .select()
        .single();

      if (orderError) throw orderError;

      console.log('Order created:', order.id);
      setOrderId(order.id);

      // Platform-specific payment handling
      if (Platform.OS === 'web') {
        // WEB: Use Paystack PaystackPop
        const paystack = new PaystackPop.default();
        paystack.newTransaction({
          key: PAYSTACK_PUBLIC_KEY,
          email: customerEmail,
          amount: cartGroup.total * 100, // Convert to kobo
          onSuccess: async (transaction) => {
            try {
              console.log('Payment successful:', transaction.reference);
              
              // Update order status to paid
              const { error: updateError } = await supabase
                .from('orders')
                .update({ status: 'paid' })
                .eq('id', order.id);

              if (updateError) throw updateError;

              setLoading(false);
              await clearCartForLaundry(cartGroup.laundry_id);

              Alert.alert(
                'Payment Successful! ✅',
                `Order ID: ${order.id}\n\nYour order has been confirmed.`,
                [
                  {
                    text: 'View Laundry',
                    onPress: () => navigation.navigate('Laundry')
                  }
                ]
              );
            } catch (err) {
              console.error('Error updating order:', err);
              Alert.alert('Error', 'Payment succeeded but could not update order. Please contact support.');
            }
          },
          onCancel: () => {
            console.log('Payment cancelled');
            setLoading(false);
            Alert.alert(
              'Payment Cancelled',
              `Order ${order.id} was not paid.\n\nYour cart is still saved.`,
              [
                {
                  text: 'Back to Cart',
                  onPress: () => navigation.goBack()
                }
              ]
            );
          },
        });
      } else {
        // MOBILE: Use WebView with edge function
        const { data: paymentData, error: paymentError } = await supabase.functions.invoke('initialize-payment', {
          body: {
            order_id: order.id,
            email: customerEmail,
            amount: cartGroup.total, 
            laundry_id: cartGroup.laundry_id
          }
        });

        console.log('Invoke full response:', {
          paymentData,
          paymentError,
          status: paymentError?.status,
          message: paymentError?.message,
          details: paymentError?.details
        });

        if (paymentError) {
          console.error('Edge Function error:', paymentError);
          throw paymentError;
        }

        if (!paymentData.success) {
          throw new Error(paymentData.error || 'Payment initialization failed');
        }

        console.log('Payment initialized:', paymentData.authorization_url);

        setPaystackUrl(paymentData.authorization_url);
        setShowWebView(true);
        setPaymentCompleted(false);
        setLoading(false);
      }

    } catch (error) {
      console.error('Payment error:', error);
      setLoading(false);
      Alert.alert('Payment Error', error.message || 'Could not initialize payment');
    }
  };

  const handleWebViewNavigation = (navState) => {
    const url = navState.url;
    const title = navState.title || '';
    console.log('WebView URL:', url);
    console.log('WebView Title:', title);

    if (title.includes('Payment Successful') || 
        title.toLowerCase().includes('success') ||
        url.includes('status=success') || 
        url.includes('trxref') || 
        url.includes('reference')) {
      console.log('Payment completed - showing Done button');
      setPaymentCompleted(true);
    }

    if (url.includes('checkout.paystack.com') && !title.includes('success')) {
      setPaymentCompleted(false);
    }
  };

  const handlePaymentSuccess = async () => {
    setLoading(true);
    
    // Give webhook time to process
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    // Check order status
    const { data: order } = await supabase
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .single();

    setLoading(false);

    if (order?.status === 'paid') {

      try {
        await supabase.functions.invoke('send-order-notif', {
          body: { 
            record: order, 
            type: 'new_order'
          }
        });
        console.log("Drycleaner notified of new paid order");
      } catch (pushErr) {
        console.error("Notification failed:", pushErr);
      }
      await clearCartForLaundry(cartGroup.laundry_id);

      Alert.alert(
        'Payment Successful! ✅',
        `Order ID: ${orderId}\n\nYour order has been confirmed.`,
        [
          {
            text: 'View Laundry',
            onPress: () => navigation.navigate('Laundry')
          }
        ]
      );
    } else {
      Alert.alert(
        'Payment Processing',
        `Order ID: ${orderId}\n\nYour payment is being verified. Check your orders in a few moments.`,
        [
          {
            text: 'OK',
            onPress: () => {
              clearCartForLaundry(cartGroup.laundry_id);
              navigation.navigate('Laundry');
            }
          }
        ]
      );
    }
  };

  const handlePaymentCancelled = () => {
    Alert.alert(
      'Payment Cancelled',
      `Order ${orderId} was not paid.\n\nYour cart is still saved.`,
      [
        {
          text: 'Back to Cart',
          onPress: () => navigation.goBack()
        },
        {
          text: 'Try Again',
          onPress: () => {}
        }
      ]
    );
  };

  const clearCartForLaundry = async (laundryId) => {
    try {
      const cartData = await AsyncStorage.getItem('cart');
      const cart = cartData ? JSON.parse(cartData) : [];
      const updatedCart = cart.filter(group => group.laundry_id !== laundryId);
      await AsyncStorage.setItem('cart', JSON.stringify(updatedCart));
    } catch (e) {
      console.error('Error clearing cart:', e);
    }
  };

  if (!cartGroup) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Text style={{ color: theme.text }}>Loading...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <Modal
        visible={showWebView}
        animationType="slide"
        onRequestClose={() => {
          if (!paymentCompleted) {
            Alert.alert(
              'Cancel Payment?',
              'Are you sure you want to cancel this payment?',
              [
                { text: 'No', style: 'cancel' },
                { 
                  text: 'Yes', 
                  onPress: () => {
                    setShowWebView(false);
                    handlePaymentCancelled();
                  }
                }
              ]
            );
          } else {
            setShowWebView(false);
            handlePaymentSuccess();
          }
        }}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
          <View style={[styles.webViewHeader, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.webViewTitle, { color: theme.text }]}>Complete Payment</Text>
            </View>
            
            {paymentCompleted ? (
              <TouchableOpacity 
                onPress={() => {
                  setShowWebView(false);
                  handlePaymentSuccess();
                }}
                style={[styles.doneButton, { backgroundColor: theme.success }]}
              >
                <Text style={styles.doneButtonText}>Done ✓</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity 
                onPress={() => {
                  Alert.alert(
                    'Cancel Payment?',
                    'Are you sure you want to cancel?',
                    [
                      { text: 'No', style: 'cancel' },
                      { 
                        text: 'Yes', 
                        onPress: () => {
                          setShowWebView(false);
                          handlePaymentCancelled();
                        }
                      }
                    ]
                  );
                }}
                style={styles.closeButton}
                hitSlop={{ top: 10, right: 10, bottom: 10, left: 10 }}
              >
                <Text style={styles.closeButtonText}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          <WebView
            source={{ uri: paystackUrl }}
            onNavigationStateChange={handleWebViewNavigation}
            startInLoadingState={true}
            renderLoading={() => (
              <View style={styles.webViewLoading}>
                <ActivityIndicator size="large" color={theme.accent} />
                <Text style={[styles.loadingText, { color: theme.text }]}>Loading Paystack...</Text>
              </View>
            )}
            onError={(syntheticEvent) => {
              const { nativeEvent } = syntheticEvent;
              console.error('WebView error:', nativeEvent);
              Alert.alert('Error', 'Could not load payment page');
            }}
            style={{ backgroundColor: theme.background }}
          />
        </SafeAreaView>
      </Modal>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={[styles.title, { color: theme.text }]}>Checkout</Text>

        <View style={[styles.summaryCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.accent }]}>Order Summary</Text>
          
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryLabel, { color: theme.subText }]}>Laundry:</Text>
            <Text style={[styles.summaryValue, { color: theme.text }]}>{cartGroup.laundry_name}</Text>
          </View>

          <View style={styles.summaryRow}>
            <Text style={[styles.summaryLabel, { color: theme.subText }]}>Items:</Text>
            <Text style={[styles.summaryValue, { color: theme.text }]}>{cartGroup.items.length}</Text>
          </View>

          <View style={[styles.divider, { backgroundColor: theme.border }]} />

          <View style={styles.summaryRow}>
            <Text style={[styles.totalLabel, { color: theme.text }]}>Total Amount:</Text>
            <Text style={[styles.totalValue, { color: theme.accent }]}>
              {cartGroup.currency_code}{cartGroup.total.toLocaleString()}
            </Text>
          </View>
        </View>

        <View style={[styles.formCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.accent }]}>Customer Details</Text>

          <Text style={[styles.inputLabel, { color: theme.subText }]}>
            Email <Text style={{ color: theme.danger }}>*</Text>
          </Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.inputBg, color: theme.text, borderColor: theme.border }]}
            placeholder="your@email.com"
            placeholderTextColor={theme.subText}
            value={customerEmail}
            onChangeText={setCustomerEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            editable={!loading}
          />

          <Text style={[styles.inputLabel, { color: theme.subText }]}>
            Full Name <Text style={{ color: theme.danger }}>*</Text>
          </Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.inputBg, color: theme.text, borderColor: theme.border }]}
            placeholder="John Doe"
            placeholderTextColor={theme.subText}
            value={customerName}
            onChangeText={setCustomerName}
            editable={!loading}
          />

          <Text style={[styles.inputLabel, { color: theme.subText }]}>
            Phone Number <Text style={{ color: theme.danger }}>*</Text>
          </Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.inputBg, color: theme.text, borderColor: theme.border }]}
            placeholder="08012345678"
            placeholderTextColor={theme.subText}
            value={customerPhone}
            onChangeText={setCustomerPhone}
            keyboardType="phone-pad"
            editable={!loading}
          />

          <Text style={[styles.inputLabel, { color: theme.subText }]}>
            Delivery Address <Text style={{ color: theme.danger }}>*</Text>
          </Text>
          <TextInput
            style={[styles.textArea, { backgroundColor: theme.inputBg, color: theme.text, borderColor: theme.border }]}
            placeholder="Enter your address"
            placeholderTextColor={theme.subText}
            value={customerAddress}
            onChangeText={setCustomerAddress}
            multiline
            numberOfLines={3}
            editable={!loading}
          />
        </View>

        <View style={[styles.infoCard, { backgroundColor: isDarkMode ? '#1a2b1a' : '#f0f9f0', borderColor: theme.success }]}>
          <Text style={[styles.infoTitle, { color: theme.success }]}>💳 Secure Payment</Text>
          <Text style={[styles.infoText, { color: theme.text }]}>
            You'll be redirected to Paystack to complete your payment securely. We accept cards, bank transfers, and USSD.
          </Text>
        </View>

        <TouchableOpacity
          style={[
            styles.payButton,
            { backgroundColor: loading ? '#ccc' : theme.accent }
          ]}
          onPress={handlePayment}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.payButtonText}>
              Pay {cartGroup.currency_code}{cartGroup.total.toLocaleString()}
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.cancelButton, { borderColor: theme.border }]}
          onPress={() => navigation.goBack()}
          disabled={loading}
        >
          <Text style={[styles.cancelButtonText, { color: theme.text }]}>Back to Cart</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 80 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  title: { 
    fontSize: 26, 
    fontWeight: 'bold', 
    marginBottom: 24,
    textAlign: 'center' 
  },
  summaryCard: {
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  summaryLabel: { fontSize: 15 },
  summaryValue: { fontSize: 15, fontWeight: '600' },
  divider: {
    height: 1,
    marginVertical: 12,
  },
  totalLabel: { fontSize: 17, fontWeight: 'bold' },
  totalValue: { fontSize: 20, fontWeight: 'bold' },
  formCard: {
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 16,
  },
  textArea: {
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 16,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  infoCard: {
    padding: 16,
    borderRadius: 12,
    borderLeftWidth: 4,
    marginBottom: 24,
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  infoText: {
    fontSize: 14,
    lineHeight: 20,
  },
  payButton: {
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  payButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  cancelButton: {
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
  },
  webViewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    minHeight: 56,
  },
  webViewTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  closeButton: {
    padding: 12,
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButtonText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FF3B30',
  },
  doneButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    minHeight: 44,
    minWidth: 80,
    justifyContent: 'center',
    alignItems: 'center',
  },
  doneButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  webViewLoading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
  },
});