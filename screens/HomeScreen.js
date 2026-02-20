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
import MapView, { Marker } from 'react-native-maps';
import * as Location from 'expo-location';
import { supabase } from '../supabase';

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

      // Fetch all laundries
      const { data, error } = await supabase
        .from('laundries')
        .select('*');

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
      {/* Map */}
      {userLocation && (
        <MapView
          style={styles.map}
          initialRegion={{
            latitude: userLocation.latitude,
            longitude: userLocation.longitude,
            latitudeDelta: 0.08,
            longitudeDelta: 0.08,
          }}
        >
          {/* User location */}
          <Marker
            coordinate={userLocation}
            title="You are here"
            pinColor="#007AFF"
          />

          {/* Laundry markers */}
          {laundries.map((laundry) => (
            <Marker
              key={laundry.id}
              coordinate={{
                latitude: laundry.latitude,
                longitude: laundry.longitude,
              }}
              title={laundry.name}
              description={`${laundry.distanceKm.toFixed(1)} km away`}
              onPress={() => navigation.navigate('LaundryDetails', { laundry })}
            >
              <Image
                source={require('../assets/laundry.png')}
                style={{ width: 35, height: 35 }}
              />
            </Marker>
          ))}
        </MapView>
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
              <View style={styles.nameRow}>
                <Text style={[styles.name, { color: '#007AFF' }]}>{item.name}</Text>
                <Text style={[styles.distance, { color: theme.subText }]}>
                  {formatDistance(item.distanceKm)}
                </Text>
                <Text style={[styles.rating, { color: theme.subText }]}>
                  ⭐ {item.rating || 'No rating yet'}
                </Text>
                <Text style={[styles.tapHint, { color: theme.subText }]}>
                  Tap to see details
                </Text>
              </View>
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
  map: { height: 340 },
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
    borderColor: '#eee',
  },
  info: { flex: 1 },
  name: { fontSize: 17, fontWeight: '600', marginBottom: 4 },
  distance: { fontSize: 15, marginBottom: 2 },
  rating: { fontSize: 15, marginBottom: 6 },
  tapHint: { fontSize: 13.5, fontStyle: 'italic' },
  center: { 
    flex: 1, 
    justifyContent: 'center', 
    alignItems: 'center' 
  },
});