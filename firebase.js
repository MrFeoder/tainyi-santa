import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const app = initializeApp(firebaseConfig);
const authInstance = getAuth(app);

export const authReady = new Promise((resolve) => {
  const unsubscribe = onAuthStateChanged(authInstance, () => {
    unsubscribe();
    resolve();
  });
});

export const db = getFirestore(app);

export const auth = {
  get currentUser() { return authInstance.currentUser; },
  signInAnonymously: () => signInAnonymously(authInstance),
  signInWithEmailAndPassword: (email, password) =>
    signInWithEmailAndPassword(authInstance, email, password),
  signOut: () => firebaseSignOut(authInstance),
};

export const fs = {
  collection: (database, path) => collection(database, path),
  doc: (database, path, id) => doc(database, path, id),
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  serverTimestamp,
};
