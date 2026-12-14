import React, { useState } from "react";
import Register from "./Register";

export default function App() {
  const [messages, setMessages] = useState([
    {
      sender: "ai",
      text: "Саламатсызбы! Тарых китеби боюнча мага суроо берсеңиз болот.",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const apiKey = process.env.REACT_APP_GEMINI_API_KEY;

  const sendMessage = async () => {
    if (!input.trim()) return;

    const userMessage = input;
    setMessages((prev) => [...prev, { sender: "user", text: userMessage }]);
    setInput("");
    setLoading(true);

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: userMessage }] }],
        }),
      });

      const data = await response.json();

      if (data.candidates && data.candidates.length > 0) {
        const aiReply = data.candidates[0].content.parts[0].text;
        setMessages((prev) => [...prev, { sender: "ai", text: aiReply }]);
      } else {
        setMessages((prev) => [
          ...prev,
          { sender: "ai", text: "Жооп келген жок, кайра аракет кылыңыз." },
        ]);
      }
    } catch (error) {
      console.error(error);
      setMessages((prev) => [
        ...prev,
        { sender: "ai", text: "Ката кетти, интернетти текшериңиз." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.pageContainer}>
      {/* Каттоо (Регистрация) бөлүмү */}
      <Register />

      {/* Негизги ИИ чат контейнери */}
      <div style={styles.chatWrapper}>
        <h2 style={styles.chatTitle}>ИИ Жардамчы</h2>

        <div style={styles.chatBox}>
          {messages.map((msg, index) => (
            <div
              key={index}
              style={{
                textAlign: msg.sender === "user" ? "right" : "left",
                margin: "8px 0",
              }}
            >
              <div
                style={{
                  display: "inline-block",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  background: msg.sender === "user" ? "#4a3a26" : "#e2e2e2",
                  color: msg.sender === "user" ? "#fff" : "#333",
                  fontSize: "14px",
                  maxWidth: "80%",
                  textAlign: "left",
                }}
              >
                {msg.text}
              </div>
            </div>
          ))}
          {loading && (
            <p style={{ fontSize: "13px", color: "#666", textAlign: "center" }}>
              Жооп жазылууда...
            </p>
          )}
        </div>

        <div style={{ display: "flex", gap: "10px" }}>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendMessage()}
            placeholder="Суроо жазыңыз..."
            style={styles.inputField}
          />
          <button onClick={sendMessage} style={styles.sendButton}>
            Жөнөтүү
          </button>
        </div>
      </div>

      {/* PDF Китептер карточкалары */}
      <div style={styles.pdfSection}>
        <h3 style={styles.pdfSectionTitle}>PDF КИТЕПТЕР ЖАНА МАТЕРИАЛДАР</h3>
        <div style={styles.pdfGrid}>
          {/* 1-карточка: Ислам дини боюнча */}
          <a
            href="/Books/Istoriya_Chelovechestva_Islam_KG_AR-v2.pdf"
            target="_blank"
            rel="noopener noreferrer"
            style={styles.pdfCard}
          >
            <div style={styles.pdfBadge}>PDF • 18 БЕТ</div>
            <div style={styles.pdfContent}>
              <div style={styles.pdfIcon}>📖</div>
              <div>
                <h4 style={styles.pdfCardTitle}>Ислам дини боюнча</h4>
                <p style={styles.pdfCardSubtitle}>
                  Адамзаттын улуу сапары: Жаратылуудан бүгүнкү күнгө чейин
                </p>
              </div>
            </div>
            <div style={styles.pdfFooter}>
              <span>Китепти ачуу</span>
              <span>↗️</span>
            </div>
          </a>

          {/* 2-карточка: Жазма булактар боюнча */}
          <a
            href="/Books/dunyo_taryhy_15bet.pdf"
            target="_blank"
            rel="noopener noreferrer"
            style={styles.pdfCard}
          >
            <div style={styles.pdfBadge}>PDF • 15 БЕТ</div>
            <div style={styles.pdfContent}>
              <div style={styles.pdfIcon}>📜</div>
              <div>
                <h4 style={styles.pdfCardTitle}>Жазма булактар боюнча</h4>
                <p style={styles.pdfCardSubtitle}>
                  Дүйнөлүк тарых: Байыркы доордон бүгүнкү күнгө чейин
                </p>
              </div>
            </div>
            <div style={styles.pdfFooter}>
              <span>Китепти ачуу</span>
              <span>↗️</span>
            </div>
          </a>
        </div>
      </div>
    </div>
  );
}

// Стилдер
const styles = {
  pageContainer: {
    maxWidth: "800px",
    margin: "30px auto",
    fontFamily: "Georgia, 'Times New Roman', serif",
    padding: "20px",
  },
  chatWrapper: {
    background: "#fbf7ee",
    border: "1px solid #d5c5ab",
    borderRadius: "10px",
    padding: "20px",
    boxShadow: "0 4px 12px rgba(0,0,0,0.05)",
    marginBottom: "40px",
  },
  chatTitle: {
    textAlign: "center",
    color: "#3a2e1f",
    marginBottom: "15px",
  },
  chatBox: {
    height: "280px",
    border: "1px solid #e8decb",
    borderRadius: "6px",
    padding: "10px",
    overflowY: "scroll",
    marginBottom: "15px",
    background: "#fffcf5",
  },
  inputField: {
    flex: 1,
    padding: "10px",
    borderRadius: "6px",
    border: "1px solid #d5c5ab",
    outline: "none",
    background: "#fffcf5",
  },
  sendButton: {
    padding: "10px 20px",
    background: "#4a3a26",
    color: "white",
    border: "none",
    borderRadius: "6px",
    cursor: "pointer",
  },
  pdfSection: {
    marginTop: "20px",
  },
  pdfSectionTitle: {
    fontSize: "13px",
    letterSpacing: "1.5px",
    color: "#6e5d46",
    marginBottom: "15px",
    fontWeight: "600",
    textTransform: "uppercase",
  },
  pdfGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
    gap: "20px",
  },
  pdfCard: {
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    backgroundColor: "#fbf7ee",
    border: "1px solid #d5c5ab",
    padding: "20px",
    textDecoration: "none",
    color: "#3a2e1f",
    borderRadius: "6px",
    boxShadow: "0 3px 8px rgba(74, 58, 38, 0.05)",
    transition: "transform 0.2s ease, box-shadow 0.2s ease",
  },
  pdfBadge: {
    alignSelf: "flex-end",
    fontSize: "11px",
    fontWeight: "600",
    letterSpacing: "0.8px",
    color: "#8c7352",
    backgroundColor: "#f1e9d8",
    padding: "3px 8px",
    border: "1px solid #dfd2bc",
    marginBottom: "10px",
  },
  pdfContent: {
    display: "flex",
    alignItems: "flex-start",
    gap: "15px",
    marginBottom: "15px",
  },
  pdfIcon: {
    fontSize: "24px",
    width: "42px",
    height: "42px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f4ecdc",
    border: "1px solid #d8c8ae",
    flexShrink: 0,
  },
  pdfCardTitle: {
    margin: "0 0 5px 0",
    fontSize: "18px",
    fontWeight: "600",
    color: "#2c2216",
    },
  pdfCardSubtitle: {
    margin: 0,
    fontSize: "13.5px",
    lineHeight: "1.4",
    color: "#6b5b45",
  },
  pdfFooter: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: "12px",
    borderTop: "1px dashed #dfd3be",
    fontSize: "13px",
    fontWeight: "600",
    color: "#7c6444",
  },
};