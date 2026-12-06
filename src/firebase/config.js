// ─────────────────────────────────────────────────────────────────────────────
// Firebase configuration
//
// SETUP INSTRUCTIONS:
//   1. Go to https://console.firebase.google.com
//   2. Create a new project (e.g. "dnd-tracker")
//   3. Add a Web app inside the project
//   4. Copy the firebaseConfig values shown and paste them below
//   5. In the Firebase console, go to Firestore Database → Create database
//      (start in test mode for now, add security rules later)
// ─────────────────────────────────────────────────────────────────────────────

import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey:            "AIzaSyBOxdS4RKW5hPVwfBhaTE9Kzl-rTPkWODQ",
  authDomain:        "dnd-online-ddc45.firebaseapp.com",
  projectId:         "dnd-online-ddc45",
  storageBucket:     "dnd-online-ddc45.firebasestorage.app",
  messagingSenderId: "1047349330130",
  appId:             "1:1047349330130:web:0d2bf03116f8c76687ed0b",
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
