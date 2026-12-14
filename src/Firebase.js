import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "СИЗДИН_API_KEY",
  authDomain: "СИЗДИН_://firebaseapp.com",
  projectId: "СИЗДИН_PROJECT_ID",
  storageBucket: "СИЗДИН_://appspot.com",
  messagingSenderId: "СИЗДИН_SENDER_ID",
  appId: "СИЗДИН_APP_ID"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
export const db = getFirestore(app);