import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDpGLUAlkDj6pMPDjWR722n5xNK5BAX8zo",
  authDomain: "teg-app-3e4b1.firebaseapp.com",
  projectId: "teg-app-3e4b1",
  storageBucket: "teg-app-3e4b1.firebasestorage.app",
  messagingSenderId: "126367556285",
  appId: "1:126367556285:web:ff8b5390b572849ffd8dd4"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

export const googleProvider = new GoogleAuthProvider();