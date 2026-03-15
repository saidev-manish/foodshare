import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyCkh9nB-uuIURyB-S_Bf76qWKxPyCCooX0",
  authDomain: "food-9ea99.firebaseapp.com",
  projectId: "food-9ea99",
  storageBucket: "food-9ea99.firebasestorage.app",
  messagingSenderId: "418921916787",
  appId: "1:418921916787:web:02c3112073effbb930bd06",
  measurementId: "G-TFG3731EEK"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase Authentication and get a reference to the service
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Initialize Cloud Firestore and get a reference to the service
export const db = getFirestore(app);

// Initialize Cloud Storage and get a reference to the service
export const storage = getStorage(app);

export default app;
