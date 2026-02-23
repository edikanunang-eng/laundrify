import 'dotenv/config';

export default {
  "expo": {
    "name": "Laundrify",
    "scheme": "laundrify",
    "slug": "laundrify",
    "version": "1.0.0",
    "orientation": "portrait",
    "icon": "./assets/icon.png",
    "userInterfaceStyle": "automatic",
    "splash": {
      "image": "./assets/splash_icon.png",
      "resizeMode": "contain",
      "backgroundColor": "#bbd2f0",
      "duration": 3000,
      "imageStyle": {
        "width": 180,
        "height": 180
      }
    },
    "updates": {
      "fallbackToCacheTimeout": 0
    },
    "assetBundlePatterns": [
      "**/*"
    ],
    "ios": {
      "supportsTablet": true,
      "bundleIdentifier": "com.edikan.laundrify",
      "infoPlist": {
        "NSLocationWhenInUseUsageDescription": "We need your location to show nearby laundries.",
        "NSCameraUsageDescription": "We need camera access for profile photos."
      },
      "config": {
        "googleMapsApiKey": process.env.GOOGLE_MAPS_API_KEY // Optional: only if using Google Maps on iOS
      },
      "associatedDomains": [
        "applinks:laundrify.com.ng"
      ]
    },
    "android": {
      "adaptiveIcon": {
        "foregroundImage": "./assets/adaptive_icon.png",
        "backgroundColor": "#bbd2f0"
      },
      "package": "com.edikan.laundrify",
      "permissions": [
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.ACCESS_COARSE_LOCATION"
      ],
      "config": {
        "googleMaps": {
          "apiKey": process.env.GOOGLE_MAPS_API_KEY // Required for Android Google Maps
        }
      },
      "intentFilters": [
        {
          "action": "VIEW",
          "autoVerify": true,
          "data": [
            {
              "scheme": "laundrify",
              "host": "payment"
            },
            {
              "scheme": "https",
              "host": "laundrify.com.ng",
              "pathPrefix": "/payment"
            }
          ],
          "category": [
            "BROWSABLE",
            "DEFAULT"
          ]
        }
      ]
    },
    "web": {
      "favicon": "./assets/favicon.png",
      "bundler": "metro"
    },
    "plugins": [
      [
        "expo-notifications",
        {
          "icon": "./assets/adaptive_icon.png",
          "color": "#bbd2f0",
          "sounds": [
            "./assets/notification_sound.wav"
          ]
        }
      ],
      "expo-mail-composer"
      
    ],
    "extra": {
      "eas": {
        "projectId": "ffc3394e-a71a-4e74-a6e8-587a5c9732cc"
      },
      "supabaseUrl": process.env.SUPABASE_URL,
      "supabaseAnonKey": process.env.SUPABASE_ANON_KEY
    },
    "owner": "edikannot"
  }
};