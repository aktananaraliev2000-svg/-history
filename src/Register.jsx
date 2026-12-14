import React, { useState } from "react";
import { auth, googleProvider, db } from "./firebase";
import { createUserWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { doc, setDoc, getDoc } from "firebase/firestore";

function Register() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const saveUserToDatabase = async (user, userName) => {
    const userRef = doc(db, "users", user.uid);
    const userSnap = await getDoc(userRef);

    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        name: userName || user.displayName || "Колдонуучу",
        email: user.email,
        createdAt: new Date(),
        role: "user"
      });
    }
  };

  const handleEmailRegister = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      await saveUserToDatabase(userCredential.user, name);
      alert("Ийгиликтүү катталдыңыз!");
      setName("");
      setEmail("");
      setPassword("");
    } catch (err) {
      setError("Ката: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleRegister = async () => {
    setError("");
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await saveUserToDatabase(result.user, result.user.displayName);
      alert("Google аркылуу ийгиликтүү кирдиңиз!");
    } catch (err) {
      setError("Google катасы: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: "400px", margin: "40px auto", padding: "25px", border: "1px solid #ddd", borderRadius: "10px", boxShadow: "0 4px 8px rgba(0,0,0,0.1)" }}>
      <h2 style={{ textAlign: "center", marginBottom: "20px" }}>Катталуу</h2>
      
      {error && <p style={{ color: "red", fontSize: "14px", marginBottom: "15px" }}>{error}</p>}

      <form onSubmit={handleEmailRegister}>
        <div style={{ marginBottom: "12px" }}>
          <label style={{ display: "block", marginBottom: "5px" }}>Аты-жөнүңүз:</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Атыңызды жазыңыз"
            required
            style={{ width: "100%", padding: "10px", boxSizing: "border-box", borderRadius: "5px", border: "1px solid #ccc" }}
          />
        </div>

        <div style={{ marginBottom: "12px" }}>
          <label style={{ display: "block", marginBottom: "5px" }}>Электрондук почта:</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="example@gmail.com"
            required
            style={{ width: "100%", padding: "10px", boxSizing: "border-box", borderRadius: "5px", border: "1px solid #ccc" }}
          />
        </div>

        <div style={{ marginBottom: "20px" }}>
          <label style={{ display: "block", marginBottom: "5px" }}>Сырсөз (кеминде 6 белги):</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="******"
            required
            style={{ width: "100%", padding: "10px", boxSizing: "border-box", borderRadius: "5px", border: "1px solid #ccc" }}
          />
        </div>

        <button 
          type="submit" 
          disabled={loading}
          style={{ width: "100%", padding: "12px", background: "#007bff", color: "#fff", border: "none", borderRadius: "5px", fontSize: "16px", cursor: "pointer" }}
        >
          {loading ? "Күтө туруңуз..." : "Катталуу"}
        </button>
      </form>

      <div style={{ textAlign: "center", margin: "15px 0", color: "#888" }}>же</div>
      <button 
        onClick={handleGoogleRegister} 
        disabled={loading}
        style={{ width: "100%", padding: "12px", background: "#db4437", color: "#fff", border: "none", borderRadius: "5px", fontSize: "16px", cursor: "pointer" }}
      >
        Google менен катталуу
      </button>
    </div>
  );
}

export default Register;