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
  Alert,
  Platform 
} from 'react-native';
// Switched from Mapbox to react-native-maps
import MapView, { Marker } from 'react-native-maps';
import * as Location from 'expo-location';
import { supabase } from '../supabase';

const { width } = Dimensions.get('window');

export default function HomeScreen({ navigation, isDarkMode }) {
  const [userLocation, setUserLocation] = useState(null);
  const [laundries, setLaundries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mapError, setMapError] = useState(false);
  const [isMapEnabled, setIsMapEnabled] = useState(false); 

  const theme = {
    background: isDarkMode ? '#121212' : '#ffffff',
    text: isDarkMode ? '#ffffff' : '#000000',
    subText: isDarkMode ? '#aaaaaa' : '#666666',
    card: isDarkMode ? '#1e1e1e' : '#f9f9f9',
    mapStyle: isDarkMode ? darkMapStyle : [], 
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

  const handleEnableMap = () => {
    setIsMapEnabled(true);
  };

  // Logic to hide the map
  const handleDisableMap = () => {
    setIsMapEnabled(false);
  };

  useEffect(() => {
    const fetchLocationAndLaundries = async () => {
      setLoading(true);
      try {
        let { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission Denied', 'Location permission is required');
          setLoading(false);
          return;
        }

        let location = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        
        setUserLocation(location.coords);

        const { data, error } = await supabase
          .from('laundries')
          .select('*, is_active, is_verified');

        if (error) throw error;

        const laundriesWithDistance = data
          .map(laundry => ({
            ...laundry,
            distanceKm: getDistanceKm(
              location.coords.latitude,
              location.coords.longitude,
              laundry.latitude,
              laundry.longitude
            )
          }))
          .filter(item => item.distanceKm <= 25)
          .sort((a, b) => a.distanceKm - b.distanceKm);

        setLaundries(laundriesWithDistance);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchLocationAndLaundries();
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* react-native-maps Implementation with Close Button */}
      {userLocation && isMapEnabled && (
        <View style={styles.mapContainer}>
          <MapView
            style={styles.map}
            customMapStyle={theme.mapStyle}
            initialRegion={{
              latitude: userLocation.latitude,
              longitude: userLocation.longitude,
              latitudeDelta: 0.05,
              longitudeDelta: 0.05,
            }}
            showsUserLocation={true}
          >
            {laundries.map((laundry) => (
              <Marker
                key={laundry.id}
                coordinate={{ latitude: laundry.latitude, longitude: laundry.longitude }}
                onPress={() => navigation.navigate('LaundryDetails', { laundry })}
              >
                <Image
                  source={require('../assets/laundry.png')}
                  style={{ width: 35, height: 35 }}
                />
              </Marker>
            ))}
          </MapView>

          {/* Close Map Floating Button */}
          <TouchableOpacity 
            style={styles.closeMapButton} 
            onPress={handleDisableMap}
          >
            <Text style={styles.closeMapButtonText}>✕ Hide Map</Text>
          </TouchableOpacity>
        </View>
      )}

      {!isMapEnabled && Platform.OS !== 'web' && (
        <View style={[styles.mapToggleContainer, { backgroundColor: theme.card }]}>
          <TouchableOpacity 
            style={styles.mapToggleButton}
            onPress={handleEnableMap}
          >
            <Text style={styles.mapToggleButtonText}>🗺️ Show Map</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.listContainer}>
        <Text style={[styles.listHeader, { color: theme.text }]}>
          Nearby Laundries ({laundries.length})
        </Text>
        <FlatList
          data={laundries}
          keyExtractor={(item) => item.id.toString()}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.laundryCard, { backgroundColor: theme.card }]}
              onPress={() => navigation.navigate('LaundryDetails', { laundry: item })}
            >
              <View style={styles.headerRow}>
                <View style={styles.nameStatusContainer}>
                  {item.is_verified && (
                    <Image source={require('../assets/verified.png')} style={styles.verifiedBadge} />
                  )}
                  <Text style={[styles.name, { color: '#007AFF' }]}>{item.name}</Text>
                  <View style={styles.availabilityContainer}>
                    <View style={[styles.availabilityDot, { backgroundColor: item.is_active ? '#4CAF50' : '#FF3B30' }]} />
                    <Text style={[styles.availabilityText, { color: item.is_active ? '#4CAF50' : '#FF3B30' }]}>
                      {item.is_active ? 'Open' : 'Closed'}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.rating, { color: theme.subText }]}>⭐ {item.rating || 'N/A'}</Text>
              </View>
              <Text style={[styles.distance, { color: theme.subText }]}>📍 {formatDistance(item.distanceKm)}</Text>
            </TouchableOpacity>
          )}
        />
      </View>
    </View>
  );
}

// Simple dark mode style for Google Maps
const darkMapStyle = [
  { "elementType": "geometry", "stylers": [{ "color": "#242f3e" }] },
  { "elementType": "labels.text.fill", "stylers": [{ "color": "#746855" }] },
  { "elementType": "labels.text.stroke", "stylers": [{ "color": "#242f3e" }] }
];

const styles = StyleSheet.create({
  container: { flex: 1 },
  mapContainer: { height: 280 },
  map: { flex: 1 },
  listContainer: { flex: 1, padding: 15 },
  listHeader: { fontSize: 18, fontWeight: 'bold', marginBottom: 12 },
  laundryCard: { padding: 16, borderRadius: 12, marginBottom: 12, borderWidth: 1, borderColor: '#777171' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  nameStatusContainer: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  name: { fontSize: 17, fontWeight: '600', marginRight: 12 },
  distance: { fontSize: 15, marginTop: 8 },
  rating: { fontSize: 15, fontWeight: '500' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  availabilityContainer: { flexDirection: 'row', alignItems: 'center' },
  availabilityDot: { width: 10, height: 10, borderRadius: 5, marginRight: 4 },
  availabilityText: { fontSize: 13, fontWeight: '600' },
  verifiedBadge: { width: 18, height: 18, marginRight: 6 },
  mapToggleContainer: { padding: 15, borderBottomWidth: 1, borderColor: '#eee' },
  mapToggleButton: { backgroundColor: '#007AFF', padding: 12, borderRadius: 8, alignItems: 'center' },
  mapToggleButtonText: { color: '#fff', fontWeight: 'bold' },
  // Added Close Button Styles
  closeMapButton: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
  },
  closeMapButtonText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
  },
});