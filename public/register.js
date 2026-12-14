import { initializeApp } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js";
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  signInWithPopup,
  updateProfile,
} from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";
import { firebaseConfig } from "/firebase-config.js";
import { messages } from "/i18n.js";

const form = document.querySelector("#register-form");
const nameInput = document.querySelector("#register-name");
const emailInput = document.querySelector("#register-email");
const passwordInput = document.querySelector("#register-password");
const confirmInput = document.querySelector("#register-confirm");
const termsInput = document.querySelector("#register-terms");
const submitButton = document.querySelector("#register-submit");
const googleButton = document.querySelector("#google-register");
const statusMessage = document.querySelector("#register-status");
const languageToggle = document.querySelector("#language-toggle");

const errorKeys = {
  "auth/email-already-in-use": "registerEmailDuplicate",
  "auth/invalid-email": "registerInvalidEmail",
  "auth/weak-password": "registerWeakPassword",
  "auth/operation-not-allowed": "registerProviderDisabled",
  "auth/invalid-api-key": "registerInvalidKey",
  "auth/unauthorized-domain": "registerDomain",
  "auth/network-request-failed": "registerNetwork",
  "auth/too-many-requests": "registerTooMany",
  "auth/popup-blocked": "registerPopupBlocked",
  "auth/popup-closed-by-user": "registerPopupClosed",
  "auth/cancelled-popup-request": "registerCancelled",
};

let language = "ky";
try {
  const savedLanguage = localStorage.getItem("adamzat-language");
  if (savedLanguage === "ru" || savedLanguage === "ky") language = savedLanguage;
} catch (error) {
  console.error("Тил тандоосун окуу мүмкүн болгон жок.", error);
}

function text(key) {
  return messages[language][key];
}

function translateRegisterPage() {
  document.documentElement.lang = language;
  document.title = `${text("register")} · ${text("readyTitle")}`;
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const key = element.dataset.i18n;
    if (key in messages[language]) element.textContent = text(key);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
    const key = element.dataset.i18nPlaceholder;
    if (key in messages[language]) element.setAttribute("placeholder", text(key));
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((element) => {
    const key = element.dataset.i18nAria;
    if (key in messages[language]) element.setAttribute("aria-label", text(key));
  });
  languageToggle.value = language;
  document.querySelectorAll("[data-password-toggle]").forEach((button) => {
    const input = document.getElementById(button.dataset.passwordToggle);
    const key = input.type === "password" ? "passwordShow" : "passwordHide";
    button.querySelector("span").textContent = text(key);
    button.setAttribute(
      "aria-label",
      input.type === "password" ? text("passwordShow") : text("passwordHide"),
    );
  });
}

translateRegisterPage();

languageToggle.addEventListener("change", () => {
  language = languageToggle.value === "ru" ? "ru" : "ky";
  translateRegisterPage();
  try {
    localStorage.setItem("adamzat-language", language);
  } catch (error) {
    console.error("Тил тандоосун сактоо мүмкүн болгон жок.", error);
  }
});

function showStatus(message, type = "error") {
  statusMessage.textContent = message;
  statusMessage.dataset.type = type;
  statusMessage.hidden = false;
}

function getErrorMessage(error) {
  const key = errorKeys[error.code];
  return key ? text(key) : text("registerUnknown");
}

function isFirebaseConfigured() {
  return ["apiKey", "authDomain", "projectId", "appId"].every(
    (key) => typeof firebaseConfig[key] === "string" && firebaseConfig[key].trim(),
  );
}

const configured = isFirebaseConfigured();
const auth = configured ? getAuth(initializeApp(firebaseConfig)) : null;
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

if (!configured) {
  showStatus(
    text("registerNoConfig"),
    "info",
  );
  submitButton.disabled = true;
  googleButton.disabled = true;
}

document.querySelectorAll("[data-password-toggle]").forEach((button) => {
  button.addEventListener("click", () => {
    const input = document.getElementById(button.dataset.passwordToggle);
    const showPassword = input.type === "password";
    input.type = showPassword ? "text" : "password";
    button.querySelector("span").textContent = text(
      showPassword ? "passwordHide" : "passwordShow",
    );
    button.setAttribute("aria-pressed", String(showPassword));
    button.setAttribute(
      "aria-label",
      text(showPassword ? "passwordHide" : "passwordShow"),
    );
  });
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  statusMessage.hidden = true;

  const name = nameInput.value.trim();
  const email = emailInput.value.trim().toLowerCase();
  const password = passwordInput.value;

  if (!configured || !auth) {
    showStatus(
      text("registerNoConfig"),
      "info",
    );
    return;
  }

  if (password !== confirmInput.value) {
    showStatus(text("registerPasswordMismatch"));
    confirmInput.focus();
    return;
  }

  submitButton.disabled = true;
  submitButton.querySelector("span:first-child").textContent = language === "ru"
    ? "Создаём аккаунт…"
    : "Аккаунт түзүлүүдө…";

  try {
    const credential = await createUserWithEmailAndPassword(
      auth,
      email,
      password,
    );

    await updateProfile(credential.user, { displayName: name });
    form.reset();

    try {
      await sendEmailVerification(credential.user);
      showStatus(
        text("registerCreated"),
        "success",
      );
    } catch (error) {
      showStatus(
        `${text("registerVerifyFailed")} ${getErrorMessage(error)}`,
        "info",
      );
    }
  } catch (error) {
    showStatus(getErrorMessage(error));
  } finally {
    submitButton.disabled = false;
    submitButton.querySelector("span:first-child").textContent =
      text("registerSubmit");
  }
});

googleButton.addEventListener("click", async () => {
  statusMessage.hidden = true;

  if (!termsInput.checked) {
    showStatus(text("registerTermsRequired"));
    termsInput.focus();
    return;
  }

  if (!configured || !auth) {
    showStatus(
      text("registerNoConfig"),
      "info",
    );
    return;
  }

  googleButton.disabled = true;
  googleButton.querySelector("span:nth-child(2)").textContent =
    text("registerGoogleConnecting");

  try {
    const credential = await signInWithPopup(auth, googleProvider);
    const displayName = credential.user.displayName;
    showStatus(
      displayName
        ? `${text("registerSuccessGoogle")}, ${displayName}! ${text("registerGoogleSuccess")}`
        : text("registerGoogleSuccess"),
      "success",
    );
  } catch (error) {
    showStatus(getErrorMessage(error));
  } finally {
    googleButton.disabled = false;
    googleButton.querySelector("span:nth-child(2)").textContent =
      text("googleRegister");
  }
});
