import { translate as t } from "./lib/i18n.mjs";
import { validateNewPassword } from "./lib/password-policy.mjs";
import { consumeAuthRedirect, getSession, signOut, updatePassword } from "./lib/supabase-client.js";

const RECOVERY_FLAG = "trainsync:password-recovery";
const form = document.querySelector("#recoveryForm");
const state = document.querySelector("#recoveryState");
const submit = document.querySelector("#recoverySubmit");

function setState(message, ok = false) {
  state.textContent = t(message);
  state.className = `recovery-state${ok ? " ok" : ""}`;
}

async function establishRecoverySession() {
  if (window.location.hash) {
    try {
      const result = await consumeAuthRedirect();
      if (result?.type === "recovery") sessionStorage.setItem(RECOVERY_FLAG, result.session.user.id);
      else sessionStorage.removeItem(RECOVERY_FLAG);
    } catch (error) {
      setState(error?.message || "This recovery link is invalid or expired.");
      form.hidden = true;
      return false;
    }
  }
  const authorizedRecovery = Boolean(getSession()?.user?.id && sessionStorage.getItem(RECOVERY_FLAG) === getSession().user.id);
  if (!authorizedRecovery || !getSession()?.access_token) {
    setState("Open this page from the password-reset link sent to your email.");
    form.hidden = true;
    return false;
  }
  form.hidden = false;
  submit.disabled = false;
  return true;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!getSession()?.user?.id || sessionStorage.getItem(RECOVERY_FLAG) !== getSession().user.id) return setState("Open a fresh password-reset link from your email.");
  const password = String(document.querySelector("#newPassword")?.value || "");
  const confirmation = String(document.querySelector("#confirmPassword")?.value || "");
  const verdict = validateNewPassword(password);
  if (!verdict.valid) return setState(verdict.message);
  if (password !== confirmation) return setState("The two passwords do not match.");
  submit.disabled = true;
  submit.textContent = t("UPDATING…");
  try {
    await updatePassword(password);
    sessionStorage.removeItem(RECOVERY_FLAG);
    setState("Password updated. Signing you out securely…", true);
    await signOut();
    setTimeout(() => window.location.replace("/"), 900);
  } catch (error) {
    setState(error?.message || "Could not update the password.");
    submit.disabled = false;
    submit.textContent = t("UPDATE PASSWORD");
  }
});

establishRecoverySession();
