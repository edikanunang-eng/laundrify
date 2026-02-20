import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  TouchableOpacity, 
  ActivityIndicator 
} from 'react-native';
import { supabase } from '../supabase';

export default function ReviewsScreen({ route, isDarkMode }) {
  // Extract laundryId (passed from Details) or laundry (for backward compatibility)
  const { laundryId, laundry: laundryParam } = route.params || {};
  const finalId = laundryId || laundryParam?.id;

  const [laundryName, setLaundryName] = useState(laundryParam?.name || 'Laundry');
  const [reviews, setReviews] = useState([]);
  const [filteredReviews, setFilteredReviews] = useState([]);
  const [filter, setFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [averageRating, setAverageRating] = useState(0);
  const [ratingCounts, setRatingCounts] = useState({1:0, 2:0, 3:0, 4:0, 5:0});

  const theme = {
    background: isDarkMode ? '#121212' : '#ffffff',
    text: isDarkMode ? '#ffffff' : '#000000',
    subText: isDarkMode ? '#aaaaaa' : '#666666',
    card: isDarkMode ? '#1e1e1e' : '#f9f9f9',
    border: isDarkMode ? '#333' : '#eeeeee',
    accent: '#bbd2f0', 
  };

  useEffect(() => {
    if (finalId) {
      fetchLaundryDetails(); // Fetch name if we only have ID
      fetchReviews();
    }
  }, [finalId]);

  // New function to get the Laundry Name for the header
  const fetchLaundryDetails = async () => {
    if (laundryParam?.name) return; // Skip if we already have the name
    try {
      const { data } = await supabase
        .from('laundries')
        .select('name')
        .eq('id', finalId)
        .single();
      if (data) setLaundryName(data.name);
    } catch (e) {
      console.log("Error fetching laundry name:", e);
    }
  };

  const fetchReviews = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('reviews')
        .select(`
          id,
          rating,
          comment,
          created_at,
          profiles!reviews_customer_id_fkey (
            full_name
          )
        `)
        .eq('laundry_id', finalId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      setReviews(data || []);
      setFilteredReviews(data || []);

      if (data && data.length > 0) {
        const total = data.reduce((sum, r) => sum + (r.rating || 0), 0);
        setAverageRating((total / data.length).toFixed(1));

        const counts = {1:0, 2:0, 3:0, 4:0, 5:0};
        data.forEach(r => {
          if (r.rating && r.rating >= 1 && r.rating <= 5) {
            counts[r.rating]++;
          }
        });
        setRatingCounts(counts);
      } else {
        setAverageRating(0);
        setRatingCounts({1:0, 2:0, 3:0, 4:0, 5:0});
      }
    } catch (error) {
      console.error('Error fetching reviews:', error);
    } finally {
      setLoading(false);
    }
  };

  const filterReviews = (star) => {
    setFilter(star);
    if (star === 'All') {
      setFilteredReviews(reviews);
    } else {
      const filtered = reviews.filter(r => r.rating === star);
      setFilteredReviews(filtered);
    }
  };

  const renderReview = ({ item }) => {
    const date = new Date(item.created_at).toLocaleDateString('en-NG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });

    return (
      <View style={[styles.reviewCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.reviewHeader}>
          <Text style={[styles.customerName, { color: theme.text }]}>
            {item.profiles?.full_name || 'Anonymous Customer'}
          </Text>
          <Text style={styles.stars}>
            {'★'.repeat(item.rating || 0)}{'☆'.repeat(5 - (item.rating || 0))}
          </Text>
        </View>
        
        <Text style={[styles.comment, { color: theme.text }]}>
          {item.comment || 'No comment provided'}
        </Text>
        
        <Text style={[styles.date, { color: theme.subText }]}>
          {date}
        </Text>
      </View>
    );
  };

  const totalReviews = reviews.length;
  const maxCount = Math.max(...Object.values(ratingCounts), 1);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>
          Reviews for {laundryName}
        </Text>
        <View style={styles.averageRow}>
          <Text style={[styles.averageSmall, { color: '#007AFF' }]}>
            {averageRating}
          </Text>
          <Text style={[styles.averageSmall, { color: "#007AFF" }]}>
            /5 • {totalReviews} reviews
          </Text>
        </View>
      </View>

      <View style={styles.ratingBars}>
        {[5,4,3,2,1].map(star => {
          const count = ratingCounts[star];
          const percentage = (count / maxCount) * 100;

          return (
            <TouchableOpacity
              key={star}
              style={styles.barRow}
              onPress={() => filterReviews(star)}
            >
              <Text style={[styles.barLabel, { color: theme.subText }]}>
                {star}★
              </Text>
              <View style={styles.barBackground}>
                <View 
                  style={[
                    styles.barFill, 
                    { width: `${percentage}%`, backgroundColor: '#FFD700' }
                  ]} 
                />
              </View>
              <Text style={[styles.barCount, { color: theme.subText }]}>
                {count}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {filter !== 'All' && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', padding: 12 }}>
          <Text style={[styles.filterIndicator, { color: theme.subText }]}>
            Showing {filter}★ reviews only • 
          </Text>
          <TouchableOpacity onPress={() => filterReviews('All')}>
            <Text style={{ color: "#007AFF", fontSize: 14 }}> Show all</Text>
          </TouchableOpacity>
        </View>
      )}

      {loading ? (
        <ActivityIndicator size="large" color={theme.accent} style={styles.loader} />
      ) : filteredReviews.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={[styles.emptyText, { color: theme.subText }]}>
            No {filter !== 'All' ? `${filter}★ ` : ''}reviews yet.
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredReviews}
          keyExtractor={item => item.id}
          renderItem={renderReview}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { 
    padding: 24, 
    alignItems: 'center', 
    borderBottomWidth: 1, 
    borderBottomColor: '#eee' 
  },
  title: { fontSize: 22, fontWeight: 'bold', marginBottom: 8 },
  averageRow: { flexDirection: 'row', alignItems: 'baseline' },
  averageBig: { fontSize: 36, fontWeight: 'bold' },
  averageSmall: { fontSize: 16, marginLeft: 6 },
  ratingBars: { paddingHorizontal: 24, paddingVertical: 16 },
  barRow: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    marginVertical: 6 
  },
  barLabel: { width: 30, fontSize: 15, fontWeight: '600' },
  barBackground: { 
    flex: 1, 
    height: 12, 
    backgroundColor: '#eee', 
    borderRadius: 6, 
    marginHorizontal: 8 
  },
  barFill: { 
    height: '100%', 
    borderRadius: 6 
  },
  barCount: { width: 30, textAlign: 'right', fontSize: 13 },
  filterIndicator: { 
    textAlign: 'center', 
    fontSize: 14 
  },
  listContent: { padding: 16 },
  reviewCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  customerName: { fontSize: 15, fontWeight: '600' },
  stars: { fontSize: 18 },
  comment: { fontSize: 15, lineHeight: 22, marginBottom: 8 },
  date: { fontSize: 13 },
  loader: { flex: 1, justifyContent: 'center' },
  emptyContainer: { 
    flex: 1, 
    justifyContent: 'center', 
    alignItems: 'center', 
    padding: 40 
  },
  emptyText: { fontSize: 16, textAlign: 'center' },
});