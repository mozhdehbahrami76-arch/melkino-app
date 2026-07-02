import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  getFirestore,
  collection,
  addDoc,
  onSnapshot,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
  deleteObject
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-storage.js";

// MELKINO Firebase web config
const firebaseConfig = {
  apiKey: "AIzaSyBe6uidCgpxnH3WpdBLLEICsJua8Ml0VV0",
  authDomain: "melkino-app-a4727.firebaseapp.com",
  projectId: "melkino-app-a4727",
  storageBucket: "melkino-app-a4727.firebasestorage.app",
  messagingSenderId: "526011659138",
  appId: "1:526011659138:web:8ad472471286bb48a2d59b"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);

export {
  collection,
  addDoc,
  onSnapshot,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  signInAnonymously,
  onAuthStateChanged,
  signOut,
  storageRef,
  uploadBytes,
  getDownloadURL,
  deleteObject
};
