import React from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  Linking,
  Image,
  Alert 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function LaundryDetailsScreen({ route, navigation, isDarkMode }) {
  const { laundry } = route.params;

  const theme = {
    background: isDarkMode ? '#121212' : '#ffffff',
    text: isDarkMode ? '#ffffff' : '#000000',
    subText: isDarkMode ? '#aaaaaa' : '#666666',
    card: isDarkMode ? '#1e1e1e' : '#f9f9f9',
    accent: '#007AFF',
    border: isDarkMode ? '#333333' : '#eeeeee',
  };

  const openPhone = (phone) => {
    Linking.openURL(`tel:${phone}`).catch(() => {
      // Alert import is now used here
      Alert.alert('Error', 'Could not open phone dialer');
    });
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        
        {/* Image import is now used here for a header banner */}
        {laundry.image_url && (
          <Image 
            source={{ uri: laundry.image_url }} 
            style={styles.bannerImage} 
            resizeMode="cover"
          />
        )}

        {/* Header: Name + Rating */}
        <View style={styles.header}>
          <Text style={[styles.laundryName, { color: theme.text }]}>
            {laundry.name}
          </Text>
          <View style={styles.ratingContainer}>
            <Text style={styles.star}>⭐</Text>
            <Text style={[styles.rating, { color: theme.text }]}>
              {laundry.rating ? laundry.rating.toFixed(1) : 'N/A'}
            </Text>
          </View>
        </View>

        {/* Address */}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.subText }]}>Address</Text>
          <Text style={[styles.detailText, { color: theme.text }]}>
            {laundry.address || 'No address provided'}
          </Text>
        </View>

        {/* Description */}
        {laundry.description && (
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.sectionTitle, { color: theme.subText }]}>About</Text>
            <Text style={[styles.detailText, { color: theme.text }]}>
              {laundry.description}
            </Text>
          </View>
        )}

        {/* Contact Details */}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.subText }]}>Contact</Text>
          {laundry.contact_details ? (
            <TouchableOpacity onPress={() => openPhone(laundry.contact_details)}>
              <Text style={[styles.detailText, { color: theme.accent }]}>
                📞 {laundry.contact_details}
              </Text>
            </TouchableOpacity>
          ) : (
            <Text style={[styles.detailText, { color: theme.text }]}>
              No contact info available
            </Text>
          )}
        </View>

        {/* Opening Hours */}
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.subText }]}>Hours</Text>
          <View style={styles.hoursRow}>
            <Text style={[styles.detailText, { color: theme.text }]}>Open:</Text>
            <Text style={[styles.detailText, { color: theme.text }]}>
              {laundry.open_time || 'N/A'}
            </Text>
          </View>
          <View style={styles.hoursRow}>
            <Text style={[styles.detailText, { color: theme.text }]}>Close:</Text>
            <Text style={[styles.detailText, { color: theme.text }]}>
              {laundry.close_time || 'N/A'}
            </Text>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: theme.accent }]}
            onPress={() => navigation.navigate('Services', { laundryId: laundry.id })} // Fixed: Passing laundryId correctly
          >
            <Text style={styles.buttonText}>View Services</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: '#4CAF50' }]}
            onPress={() => navigation.navigate('Reviews', { laundryId: laundry.id })} // Fixed: Consistency for Reviews
          >
            <Text style={styles.buttonText}>Reviews</Text>
          </TouchableOpacity>
        </View>

        {/* Bottom padding */}
        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 20 },
  bannerImage: {
    width: '100%',
    height: 200,
    borderRadius: 16,
    marginBottom: 20
  },
  header: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'space-between',
    marginBottom: 24 
  },
  laundryName: { fontSize: 26, fontWeight: 'bold', flex: 1 },
  ratingContainer: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: 'rgba(255, 193, 7, 0.15)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20 
  },
  star: { fontSize: 18, marginRight: 4 },
  rating: { fontSize: 16, fontWeight: '600' },
  card: { 
    padding: 18, 
    borderRadius: 16, 
    borderWidth: 1, 
    marginBottom: 16 
  },
  sectionTitle: { 
    fontSize: 13, 
    fontWeight: '700', 
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5 
  },
  detailText: { fontSize: 16, lineHeight: 24 },
  hoursRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    marginBottom: 8 
  },
  buttonContainer: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    marginTop: 20 
  },
  actionButton: { 
    flex: 1, 
    paddingVertical: 16, 
    borderRadius: 12, 
    alignItems: 'center', 
    marginHorizontal: 6 
  },
  buttonText: { 
    color: '#fff', 
    fontSize: 16, 
    fontWeight: 'bold' 
  }
});