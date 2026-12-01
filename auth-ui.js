import { translate as t } from "./lib/i18n.mjs";
import { validateNewPassword } from "./lib/password-policy.mjs";
import {
  consumeAuthRedirect,
  getAuthUser,
  getSession,
  refreshSession,
  requestPasswordReset,
  signOut,
} from "./lib/supabase-client.js";

const RECOVERY_FLAG = "trainsync:password-recovery";

export function clearAuthFeedback() {
  const node = document.querySelector("#authFeedback");
  if (!node) return;
  node.textContent = "";
  node.className = "auth-feedback";
}

export function showAuthFeedback(message, kind = "error") {
  const modal = document.querySelector("#authModal");
  const node = document.querySelector("#authFeedback");
  if (!modal || modal.hidden || !node) return false;
  node.className = "auth-feedback" + (kind === "success" ? " success" : kind === "pending" ? " pending" : "");
  node.textContent = t(message);
  return true;
}

function toast(message, success = false) {
  if (showAuthFeedback(message, success ? "success" : "error")) return;
  const node = document.querySelector("#toast");
  if (!node) return;
  node.textContent = t(message);
  node.className = `toast show${success ? " success" : ""}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { node.className = "toast"; }, 4200);
}

function restoreAuthForm() {
  const modal = document.querySelector("#authModal");
  const password = document.querySelector("#authPassword");
  const submit = document.querySelector("#authSubmit");
  const heading = document.querySelector("#authMode");
  const switchButton = document.querySelector("#authSwitch");
  const forgot = document.querySelector("#authForgot");
  if (!modal || !password || !submit || !heading || !switchButton || !forgot) return;
  if (modal.dataset.mode !== "recovery") return;
  modal.dataset.mode = "signin";
  password.parentElement.hidden = false;
  password.required = true;
  password.autocomplete = "current-password";
  password.minLength = 1;
  heading.textContent = t("SIGN IN");
  submit.textContent = t("SIGN IN");
  switchButton.hidden = false;
  switchButton.textContent = t("New here? Create account");
  forgot.textContent = t("Forgot password?");
}

function setRecoveryMode() {
  const modal = document.querySelector("#authModal");
  const password = document.querySelector("#authPassword");
  const submit = document.querySelector("#authSubmit");
  const heading = document.querySelector("#authMode");
  const switchButton = document.querySelector("#authSwitch");
  const forgot = document.querySelector("#authForgot");
  if (!modal || !password || !submit || !heading || !switchButton || !forgot) return;
  modal.dataset.mode = "recovery";
  password.value = "";
  password.required = false;
  password.parentElement.hidden = true;
  heading.textContent = t("RESET PASSWORD");
  submit.textContent = t("SEND RESET LINK");
  switchButton.hidden = true;
  forgot.textContent = t("Back to sign in");
  document.querySelector("#authEmail")?.focus();
}

function syncPasswordAutocomplete() {
  const modal = document.querySelector("#authModal");
  const password = document.querySelector("#authPassword");
  if (!modal || !password || modal.dataset.mode === "recovery") return;
  password.autocomplete = modal.dataset.mode === "signup" ? "new-password" : "current-password";
}

function installRecoveryUi() {
  const form = document.querySelector("#authForm");
  const switchButton = document.querySelector("#authSwitch");
  if (!form || !switchButton || document.querySelector("#authForgot")) return;
  const forgot = document.createElement("button");
  forgot.type = "button";
  forgot.id = "authForgot";
  forgot.className = "auth-switch";
  forgot.textContent = t("Forgot password?");
  switchButton.insertAdjacentElement("afterend", forgot);

  forgot.addEventListener("click", () => {
    const modal = document.querySelector("#authModal");
    if (document.querySelector("#authSubmit")?.disabled) return;
    clearAuthFeedback();
    if (modal?.dataset.mode === "recovery") restoreAuthForm();
    else setRecoveryMode();
  });
  document.querySelector("#authClose")?.addEventListener("click", restoreAuthForm);
  document.querySelector("#authModal")?.addEventListener("click", (event) => {
    if (event.target?.id === "authModal") restoreAuthForm();
  });
  switchButton.addEventListener("click", restoreAuthForm, { capture:true });
  switchButton.addEventListener("click", () => queueMicrotask(syncPasswordAutocomplete));

  form.addEventListener("submit", async (event) => {
    const modal = document.querySelector("#authModal");
    const mode = modal?.dataset.mode || "signin";
    if (mode === "signup") {
      const verdict = validateNewPassword(document.querySelector("#authPassword")?.value || "");
      if (!verdict.valid) {
        event.preventDefault();
        event.stopImmediatePropagation();
        toast(verdict.message);
      }
      return;
    }
    if (mode !== "recovery") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const email = String(document.querySelector("#authEmail")?.value || "").trim();
    const submit = document.querySelector("#authSubmit");
    if (!email) return toast("Enter your email address.");
    if (submit.disabled) return;
    submit.disabled = true;
    submit.textContent = t("SENDING…");
    showAuthFeedback("Requesting a password reset link…", "pending");
    try {
      await requestPasswordReset(email);
      if (!modal.hidden && modal.dataset.mode === "recovery") {
        restoreAuthForm();
        showAuthFeedback("If an account exists for that email, a reset link has been requested. Check your inbox and spam folder.", "success");
      }
    } catch (error) {
      if (!modal.hidden && modal.dataset.mode === "recovery") showAuthFeedback(error?.message || "Could not request a password reset.");
    } finally {
      submit.disabled = false;
      if (modal.dataset.mode === "recovery") submit.textContent = t("SEND RESET LINK");
    }
  }, { capture:true });
}

async function bootstrapAuthRedirect() {
  if (!window.location.hash) return false;
  try {
    const result = await consumeAuthRedirect();
    if (!result) return false;
    if (result.type === "recovery") {
      sessionStorage.setItem(RECOVERY_FLAG, result.session.user.id);
      window.location.replace("/reset-password");
      return true;
    }
    sessionStorage.setItem("trainsync:auth-message", "Email confirmed. You are signed in.");
    window.location.reload();
    return true;
  } catch (error) {
    sessionStorage.setItem("trainsync:auth-message", error?.message || "Authentication link could not be completed.");
    window.location.reload();
    return true;
  }
}

async function validateStoredAuthSession() {
  if (window.location.hash) return;
  const existing = getSession();
  if (!existing?.access_token) return;
  try {
    await getAuthUser(existing.access_token);
    return;
  } catch (error) {
    if (![400,401,403].includes(Number(error?.status))) return;
    if (!existing.refresh_token) { await signOut(); window.location.reload(); return; }
  }
  try {
    await refreshSession();
  } catch (error) {
    if (![400, 401, 403].includes(Number(error?.status))) return;
    if (getSession()?.user?.id && getSession().user.id !== existing.user?.id) return;
    await signOut();
    sessionStorage.setItem("trainsync:auth-message", "Your session expired. Sign in again.");
    window.location.reload();
  }
}

installRecoveryUi();
const authMessage = sessionStorage.getItem("trainsync:auth-message");
if (authMessage) {
  sessionStorage.removeItem("trainsync:auth-message");
  setTimeout(() => toast(authMessage, /confirmed|signed in/i.test(authMessage)), 0);
}
bootstrapAuthRedirect();
validateStoredAuthSession();
