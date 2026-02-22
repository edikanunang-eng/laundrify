import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  TouchableOpacity, 
  Image, 
  Dimensions,
  ActivityIndicator,
  Alert 
} from 'react-native';
// Updated imports for Mapbox
import Mapbox from '@rnmapbox/maps';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import { supabase } from '../supabase';

// Initialize Mapbox with the token from app.config.js
Mapbox.setAccessToken(Constants.expoConfig.extra.mapboxPublicToken);

const { width } = Dimensions.get('window');

export default function HomeScreen({ navigation, isDarkMode }) {
  const [userLocation, setUserLocation] = useState(null);
  const [laundries, setLaundries] = useState([]);
  const [loading, setLoading] = useState(true);

  const theme = {
    background: isDarkMode ? '#121212' : '#ffffff',
    text: isDarkMode ? '#ffffff' : '#000000',
    subText: isDarkMode ? '#aaaaaa' : '#666666',
    card: isDarkMode ? '#1e1e1e' : '#f9f9f9',
  };

  // Haversine distance (km)
  const getDistanceKm = (lat1, lon1, lat2, lon2) => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const formatDistance = (km) => {
    if (km < 1) return `${Math.round(km * 1000)} m`;
    return `${km.toFixed(1)} km`;
  };

  useEffect(() => {
    const fetchLocationAndLaundries = async () => {
      setLoading(true);

      // Get user location
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'Location permission is required to find nearby laundries');
        setLoading(false);
        return;
      }

      let location = await Location.getCurrentPositionAsync({});
      const userCoords = location.coords;
      setUserLocation(userCoords);

      // Fetch all laundries + is_active + is_verified
      const { data, error } = await supabase
        .from('laundries')
        .select('*, is_active, is_verified');

      if (error) {
        console.error('Error fetching laundries:', error);
        setLoading(false);
        return;
      }

      // Calculate distance and filter within ~45 minutes (≈ 25km in city)
      const laundriesWithDistance = data
        .map(laundry => {
          const distanceKm = getDistanceKm(
            userCoords.latitude,
            userCoords.longitude,
            laundry.latitude,
            laundry.longitude
          );
          return { ...laundry, distanceKm };
        })
        .filter(item => item.distanceKm <= 25) // 45 minutes max
        .sort((a, b) => a.distanceKm - b.distanceKm);

      setLaundries(laundriesWithDistance);
      setLoading(false);
    };

    fetchLocationAndLaundries();
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={{ marginTop: 12, color: theme.text }}>Finding nearby laundries...</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Mapbox Implementation */}
      {userLocation && (
        <View style={styles.mapContainer}>
          <Mapbox.MapView 
            style={styles.map} 
            styleURL={isDarkMode ? Mapbox.StyleURL.Dark : Mapbox.StyleURL.Street}
            logoEnabled={false}
          >
            <Mapbox.Camera
              zoomLevel={12}
              centerCoordinate={[userLocation.longitude, userLocation.latitude]}
            />

            {/* User location marker */}
            <Mapbox.PointAnnotation
              id="userLocation"
              coordinate={[userLocation.longitude, userLocation.latitude]}
            >
              <View style={styles.userLocationDot} />
            </Mapbox.PointAnnotation>

            {/* Laundry markers */}
            {laundries.map((laundry) => (
              <Mapbox.PointAnnotation
                key={laundry.id}
                id={laundry.id.toString()}
                coordinate={[laundry.longitude, laundry.latitude]}
                onSelected={() => navigation.navigate('LaundryDetails', { laundry })}
              >
                <Image
                  source={require('../assets/laundry.png')}
                  style={{ width: 35, height: 35 }}
                />
              </Mapbox.PointAnnotation>
            ))}
          </Mapbox.MapView>
        </View>
      )}

      {/* List of nearby laundries */}
      <View style={styles.listContainer}>
        <Text style={[styles.listHeader, { color: theme.text }]}>
          Nearby Laundries ({laundries.length})
        </Text>

        <FlatList
          data={laundries}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.laundryCard, { backgroundColor: theme.card }]}
              onPress={() => navigation.navigate('LaundryDetails', { laundry: item })}
            >
              {/* Row 1: Name, Status, Rating */}
              <View style={styles.headerRow}>
                <View style={styles.nameStatusContainer}>
                  {item.is_verified && (
                    <Image
                      source={require('../assets/verified.png')}
                      style={styles.verifiedBadge}
                    />
                  )}
                  <Text style={[styles.name, { color: '#007AFF' }]}>{item.name}</Text>
                  
                  <View style={styles.availabilityContainer}>
                    <View 
                      style={[
                        styles.availabilityDot, 
                        { backgroundColor: item.is_active ? '#4CAF50' : '#FF3B30' }
                      ]} 
                    />
                    <Text style={[
                      styles.availabilityText, 
                      { color: item.is_active ? '#4CAF50' : '#FF3B30' }
                    ]}>
                      {item.is_active ? 'Open' : 'Closed'}
                    </Text>
                  </View>
                </View>
                
                <Text style={[styles.rating, { color: theme.subText }]}>
                  ⭐ {item.rating || 'N/A'}
                </Text>
              </View>

              {/* Row 2: Distance */}
              <Text style={[styles.distance, { color: theme.subText, marginTop: 8 }]}>
                📍 {formatDistance(item.distanceKm)}
              </Text>

              {/* Row 3: Tap hint */}
              <Text style={[styles.tapHint, { color: theme.subText, marginTop: 6 }]}>
                Tap to see details
              </Text>
            </TouchableOpacity>
          )}
          showsVerticalScrollIndicator={false}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  mapContainer: { height: 280 },
  map: { flex: 1 },
  userLocationDot: {
    height: 14,
    width: 14,
    backgroundColor: '#007AFF',
    borderRadius: 7,
    borderWidth: 2,
    borderColor: 'white',
  },
  listContainer: { flex: 1, padding: 15 },
  listHeader: { 
    fontSize: 18, 
    fontWeight: 'bold', 
    marginBottom: 12 
  },
  laundryCard: {
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#777171',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  nameStatusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  name: { fontSize: 17, fontWeight: '600', marginRight: 12 },
  distance: { fontSize: 15, marginTop: 8 },
  rating: { fontSize: 15, fontWeight: '500' },
  tapHint: { fontSize: 13.5, fontStyle: 'italic', marginTop: 6 },
  center: { 
    flex: 1, 
    justifyContent: 'center', 
    alignItems: 'center' 
  },
  availabilityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  availabilityDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 4,
  },
  availabilityText: {
    fontSize: 13,
    fontWeight: '600',
  },
  verifiedBadge: {
    width: 18,
    height: 18,
    marginRight: 6,
  },
});