import React, { useState, useEffect, useCallback } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  TouchableOpacity, 
  Modal, 
  ScrollView, 
  ActivityIndicator, 
  Alert,
  TextInput
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../supabase';

export default function LaundryScreen({ isDarkMode, navigation }) {
  const [activeTab, setActiveTab] = useState('Ongoing');
  const [orders, setOrders] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [hasNewUpdate, setHasNewUpdate] = useState(false);
  const [reviewModalVisible, setReviewModalVisible] = useState(false);
  const [existingReview, setExistingReview] = useState(null);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewingOrderId, setReviewingOrderId] = useState(null);
  const [reviewRating, setReviewRating] = useState(0);
  const [reviewingLaundryId, setReviewingLaundryId] = useState(null);
  const [reviewLoading, setReviewLoading] = useState(false);

  const theme = {
    background: isDarkMode ? '#121212' : '#FFFFFF',
    text: isDarkMode ? '#FFFFFF' : '#000000',
    subText: isDarkMode ? '#AAAAAA' : '#999999',
    border: isDarkMode ? '#333333' : '#F0F0F0',
    card: isDarkMode ? '#1E1E1E' : '#F9F9F9',
    modal: isDarkMode ? '#1E1E1E' : '#FFFFFF',
    tabInactive: isDarkMode ? '#555555' : '#999999',
    accent: '#007AFF',
  };

  // Format currency
  const formatCurrency = (amount) => {
    const value =Number(amount) || 0;
    return `₦${value.toLocaleString()}`;
  };

  // Get status color
  const getStatusColor = (status) => {
    switch (status) {
      case 'pending_payment': return '#FF9800';
      case 'paid': return '#4CAF50';
      case 'received': return '#2196F3';
      case 'processing': return '#9C27B0';
      case 'ready': return '#2196F3';
      default: return theme.subText;

    }

  };

  // Fetch customer's orders
  const fetchOrders = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      // Get current user safely
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) {
        console.warn('User not authenticated');
        setOrders([]);
        return;
      }

      const statusFilter = activeTab === 'Ongoing' 
        ? ['paid', 'received', 'processing'] 
        : ['ready', 'picked_up', 'completed'];

      const { data, error } = await supabase
        .from('orders')
        .select(`
          *,
          laundries (
            name
          )
        `)
        .eq('customer_id', user.id)
        .in('status', statusFilter)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setOrders(data || []);
    } catch (err) {
      console.error('Error fetching customer orders:', err);
      Alert.alert('Error', 'Could not load your laundry orders');
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Realtime subscription for customer's orders
  useEffect(() => {
    let subscription;

    const setupRealtime = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      subscription = supabase
        .channel('customer-orders')
        .on(
          'postgres_changes',
          { 
            event: 'UPDATE', 
            schema: 'public', 
            table: 'orders', 
            filter: `customer_id=eq.${user.id}` 
          },
          (payload) => {
            const newStatus = payload.new.status;
            let message = '';

            if (newStatus === 'received') message = 'Your laundry has been received!';
            else if (newStatus === 'processing') message = 'Your laundry is done and now being processed!';
            else if (newStatus === 'ready') message = 'Your laundry is ready for pickup/delivery! Check completed laundries to review.';

            if (message) {
              Alert.alert("Order Update", message);
              setHasNewUpdate(true);
            }

            fetchOrders(false); // refresh list
          }
        )
        .subscribe();
    };

    setupRealtime();

    return () => {
      if (subscription) supabase.removeChannel(subscription);
    };
  }, [fetchOrders]);

  // Check for existing review when selectedOrder changes
  useEffect(() => {
    if (selectedOrder) {
      checkExistingReview(selectedOrder.id);
    }
  }, [selectedOrder, checkExistingReview]);

  const handleTabSwitch = (tabName) => {
    setActiveTab(tabName);
    if (tabName === 'Ongoing') setHasNewUpdate(false);
  };

  const onRefresh = useCallback(async () => {
  setRefreshing(true);
  await fetchOrders(false); // fetch without the big center loading spinner
  setRefreshing(false);
}, [fetchOrders]);

  // Check if review exists for the selected order
  const checkExistingReview = useCallback(async (orderId) => {
    if (!orderId) {
      console.log('No orderId provided');
      return;
    }
    try {
      console.log('Checking for existing review for order:', orderId);
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        console.error('User fetch error:', userError);
        return;
      }

      const { data, error } = await supabase
        .from('reviews')
        .select('*')
        .eq('order_id', orderId)
        .eq('customer_id', user.id)
        .limit(1);

      if (error) {
        console.error('Error checking review:', error.message);
        setExistingReview(null);
        return;
      }

      console.log('Review check result:', { data, found: data && data.length > 0 });
      setExistingReview(data && data.length > 0 ? data[0] : null);
    } catch (err) {
      console.error('Error checking review:', err.message || err);
      setExistingReview(null);
    }
  }, []);

  // Open review modal and check for existing review in background
  const openReviewModal = useCallback((order) => {
    console.log('Opening review modal for order:', order.id);
    setReviewingLaundryId(order.laundry_id);
    setReviewingOrderId(order.id);
    setSelectedOrder(null);
    setReviewRating(0);
    setReviewComment('');
    setReviewModalVisible(true);
    
    // Check for existing review in background (non-blocking)
    checkExistingReview(order.id);
  }, [checkExistingReview]);

  // Submit review
  const submitReview = async () => {
    console.log('Submit review called', { reviewRating, comment: reviewComment.trim() });
    
    if (!reviewRating || reviewRating === 0) {
      Alert.alert('Required', 'Please select a rating');
      return;
    }
    if (!reviewComment.trim()) {
      Alert.alert('Required', 'Please write a comment');
      return;
    }

    setReviewLoading(true);
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) {
        throw new Error('Not authenticated');
      }

      console.log('Inserting review for laundry:', reviewingLaundryId);

      const { data, error } = await supabase
        .from('reviews')
        .insert({
          customer_id: user.id,
          laundry_id: reviewingLaundryId,
          order_id: reviewingOrderId,
          rating: reviewRating,
          comment: reviewComment.trim(),
          created_at: new Date().toISOString()
        });

      if (error) {
        console.error('Review insert error:', error.message);
        throw error;
      }

      console.log('Review submitted successfully');
      Alert.alert('Success', 'Your review has been submitted!');
      setReviewModalVisible(false);
      setReviewComment('');
      setReviewRating(0);
      await checkExistingReview(reviewingOrderId); // Refresh review state
    } catch (err) {
      console.error('Error submitting review:', err.message || err);
      Alert.alert('Error', err.message || 'Failed to submit review');
    } finally {
      setReviewLoading(false);
    }
  };

  const renderItem = ({ item }) => (
    <TouchableOpacity 
      style={[styles.orderRow, { borderBottomColor: theme.border }]} 
      onPress={() => {
        setExistingReview(null); 
        setSelectedOrder(item);
        checkExistingReview(item.id);
      }}
    >
      <View>
        <Text style={[styles.laundryName, { color: theme.text }]}>
          {item.laundries?.name || 'Laundry'}
        </Text>
        <Text style={[styles.orderDate, { color: theme.subText }]}>
          {new Date(item.created_at).toLocaleDateString()}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Text style={[styles.statusText, { color: getStatusColor(item.status) }]}>
          {item.status.replace('_', ' ').toUpperCase()}
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>My Laundry</Text>
        <View style={styles.tabContainer}>
          <TouchableOpacity 
            onPress={() => handleTabSwitch('Ongoing')} 
            style={[styles.tab, activeTab === 'Ongoing' && styles.activeTab]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[styles.tabText, { color: activeTab === 'Ongoing' ? theme.text : theme.tabInactive }]}>Ongoing laundry</Text>
              {hasNewUpdate && <View style={styles.redBadge} />}
            </View>
          </TouchableOpacity>
          <TouchableOpacity 
            onPress={() => handleTabSwitch('Completed')} 
            style={[styles.tab, activeTab === 'Completed' && styles.activeTab]}
          >
            <Text style={[styles.tabText, { color: activeTab === 'Completed' ? theme.text : theme.tabInactive }]}>Completed laundries</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={theme.accent} style={{ marginTop: 50 }} />
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshing={refreshing}    
          onRefresh={onRefresh}
          ListEmptyComponent={<Text style={styles.empty}>No {activeTab.toLowerCase()} orders yet.</Text>}
        />
      )}

      {/* Order Details Modal */}
      <Modal visible={!!selectedOrder} animationType="slide" transparent={true} onRequestClose={() => setSelectedOrder(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.modal }]}>
            {selectedOrder && (
              <>
                <View style={styles.modalHeaderRow}>
                  <Text style={[styles.modalHeader, { color: theme.text }]}>Order Details</Text>
                  <TouchableOpacity onPress={() => setSelectedOrder(null)}>
                    <Text style={styles.closeIconText}>✕</Text>
                  </TouchableOpacity>
                </View>
                <ScrollView showsVerticalScrollIndicator={false}>
                  <View style={[styles.detailCard, { backgroundColor: theme.card }]}>
                    <Text style={styles.detailLabel}>LAUNDRY</Text>
                    <Text style={[styles.detailValue, { color: theme.text }]}>{selectedOrder.laundries?.name}</Text>
                    <Text style={styles.detailLabel}>DATE PLACED</Text>
                    <Text style={[styles.detailValue, { color: theme.text }]}>{new Date(selectedOrder.created_at).toLocaleString()}</Text>
                    <Text style={styles.detailLabel}>ITEMS</Text>
                    <Text style={[styles.detailValue, { color: theme.text }]}>{selectedOrder.items_summary || 'No details'}</Text>
                    <Text style={styles.detailLabel}>TOTAL AMOUNT</Text>
                    <Text style={[styles.detailValue, { color: theme.text }]}>{formatCurrency(selectedOrder.total_price)}</Text>
                    
                    {activeTab === 'Completed' && (
                      <View style={{ marginTop: 20, paddingTop: 20, borderTopWidth: 1, borderTopColor: theme.border }}>
                        {existingReview ? (
                          <View style={[styles.reviewCard, { backgroundColor: isDarkMode ? '#2a2a2a' : '#f5f5f5' }]}>
                            <Text style={styles.ratingText}>{'⭐'.repeat(existingReview.rating)} {existingReview.rating}/5</Text>
                            <Text style={[styles.reviewText, { color: theme.text }]}>{existingReview.comment}</Text>
                          </View>
                        ) : (
                          <TouchableOpacity 
                            style={[styles.reviewButton, { backgroundColor: theme.accent }]}
                            onPress={() => openReviewModal(selectedOrder)}
                          >
                            <Text style={styles.reviewButtonText}>Write Review & Rate</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                  </View>
                </ScrollView>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Review Modal */}
      <Modal visible={reviewModalVisible} animationType="fade" transparent={true} onRequestClose={() => setReviewModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.reviewModalContent, { backgroundColor: theme.modal }]}>
            <View style={styles.reviewModalHeaderRow}>
              <Text style={[styles.reviewModalHeader, { color: theme.text }]}>Rate & Review</Text>
              <TouchableOpacity onPress={() => setReviewModalVisible(false)}>
                <Text style={styles.closeIconText}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.ratingSelector}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <TouchableOpacity key={star} onPress={() => setReviewRating(star)}>
                    <Text style={[styles.star, { opacity: star <= reviewRating ? 1 : 0.3 }]}>⭐</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                style={[styles.reviewInput, { backgroundColor: theme.card, borderColor: theme.border, color: theme.text }]}
                placeholder="Write your review..."
                placeholderTextColor={theme.subText}
                value={reviewComment}
                onChangeText={setReviewComment}
                multiline
              />
              <TouchableOpacity 
                style={[styles.submitButton, { backgroundColor: theme.accent }]}
                onPress={submitReview}
                disabled={reviewLoading}
              >
                <Text style={styles.submitButtonText}>{reviewLoading ? 'Submitting...' : 'Submit Review'}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 10 },
  title: { fontSize: 24, fontWeight: 'bold', marginBottom: 15 },
  tabContainer: { flexDirection: 'row' },
  tab: { marginRight: 25, paddingBottom: 12 },
  activeTab: { borderBottomWidth: 3, borderBottomColor: '#007AFF' },
  tabText: { fontSize: 16, fontWeight: '600' },
  redBadge: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF3B30', marginLeft: 6, marginBottom: 10 },
  listContent: { paddingHorizontal: 20 },
  orderRow: { paddingVertical: 18, borderBottomWidth: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  laundryName: { fontSize: 17, fontWeight: '500' },
  orderDate: { color: '#BBB', fontSize: 13 },
  statusText: { fontWeight: 'bold', fontSize: 13 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: 25, borderTopRightRadius: 25, padding: 25, height: '85%' },
  modalHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalHeader: { fontSize: 20, fontWeight: 'bold' },
  closeIconText: { fontSize: 22, color: '#999' },
  detailCard: { padding: 15, borderRadius: 12 },
  detailLabel: { color: '#999', fontSize: 11, fontWeight: 'bold', marginBottom: 4 },
  detailValue: { fontSize: 16, fontWeight: '500', marginBottom: 15 },
  empty: { color: '#CCC', textAlign: 'center', marginTop: 100, fontSize: 16 },
  reviewButton: { paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  reviewButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  reviewCard: { padding: 15, borderRadius: 10, marginTop: 10 },
  ratingText: { fontSize: 14, fontWeight: '600', color: '#FF9800' },
  reviewText: { fontSize: 14, marginVertical: 8 },
  reviewModalContent: { borderTopLeftRadius: 25, borderTopRightRadius: 25, padding: 25, height: '70%' },
  reviewModalHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  reviewModalHeader: { fontSize: 20, fontWeight: 'bold' },
  ratingSelector: { flexDirection: 'row', justifyContent: 'space-around', marginBottom: 20 },
  star: { fontSize: 32 },
  reviewInput: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 14, textAlignVertical: 'top', minHeight: 100 },
  submitButton: { paddingVertical: 14, borderRadius: 10, alignItems: 'center', marginTop: 20 },
  submitButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});