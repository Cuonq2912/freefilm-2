import { initializeApp } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, collection, getDocs, deleteDoc, query, orderBy, limit } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAmJe7lhNlGOXowl2ILqzOXc0X5CnqqaNg",
  authDomain: "freefilm-pd.firebaseapp.com",
  projectId: "freefilm-pd",
  storageBucket: "freefilm-pd.firebasestorage.app",
  messagingSenderId: "481348896411",
  appId: "1:481348896411:web:5fd18773854ba0ade8e83e"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();

export {
  auth, db, googleProvider,
  signInWithPopup, signOut, onAuthStateChanged,
  doc, setDoc, getDoc, collection, getDocs, deleteDoc,
  query, orderBy, limit
};
