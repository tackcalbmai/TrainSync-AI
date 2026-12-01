import { MESSAGES } from "./i18n-messages.mjs";
export const LANGUAGES = Object.freeze({ en:"English", ru:"Русский", lv:"Latviešu" });
export const LANGUAGE_KEY = "trainsync:language";
export function normalizeLanguage(value) {
  const language = String(value || "").toLowerCase().split("-")[0];
  return Object.hasOwn(LANGUAGES, language) ? language : "en";
}
export function getLanguage() {
  try { return normalizeLanguage(localStorage.getItem(LANGUAGE_KEY)); } catch { return "en"; }
}
export function translate(message, language = getLanguage()) {
  const source = String(message ?? "");
  const locale = normalizeLanguage(language);
  if (locale === "en" || !Object.hasOwn(MESSAGES, source)) return source;
  return MESSAGES[source][locale] || source;
}
export function localizeStaticPage(doc, language = getLanguage()) {
  language = normalizeLanguage(language);
  doc.documentElement.lang = language;
  doc.title = translate(doc.title,language);
  if (language === "en") return;
  const walker = doc.createTreeWalker(doc.body, 4);
  let node;
  while ((node = walker.nextNode())) {
    const parent = node.parentElement;
    if (!parent || parent.closest("script,style,textarea,[data-no-translate]")) continue;
    const source = node.nodeValue.trim();
    const translated = translate(source, language);
    if (source !== translated) {
      // Preserve option values: translated labels must not alter domain identifiers.
      if (parent.tagName === "OPTION" && !parent.hasAttribute("value")) parent.setAttribute("value",parent.value);
      node.nodeValue = node.nodeValue.replace(source, translated);
    }
  }
  for (const element of doc.querySelectorAll("[aria-label],[placeholder],[title]")) {
    for (const attr of ["aria-label","placeholder","title"]) {
      if (element.hasAttribute(attr)) element.setAttribute(attr,translate(element.getAttribute(attr),language));
    }
  }
}
function mountLanguageSelector(doc) {
  const container = doc.querySelector("[data-language-selector]");
  if (!container) return;
  const label = doc.createElement("label");
  label.className = "language-picker";
  const caption = doc.createElement("span");
  caption.textContent = translate("Language");
  const select = doc.createElement("select");
  select.id = "appLanguage";
  select.setAttribute("aria-label",translate("Language"));
  for (const [value,name] of Object.entries(LANGUAGES)) {
    const option = doc.createElement("option"); option.value=value; option.textContent=name; select.append(option);
  }
  select.value = getLanguage();
  let dirty = false;
  doc.addEventListener("input", event => { if (event.isTrusted && event.target !== select && event.target.matches("input,textarea,select")) dirty = true; });
  doc.addEventListener("change", event => { if (event.isTrusted && event.target !== select && event.target.matches("input,textarea,select")) dirty = true; });
  select.addEventListener("change", () => {
    if (dirty && !window.confirm(translate("Changing language reloads this page. Unsaved changes may be lost. Continue?"))) { select.value=getLanguage(); return; }
    try { localStorage.setItem(LANGUAGE_KEY,normalizeLanguage(select.value)); }
    catch { select.value=getLanguage(); return; }
    location.reload();
  });
  label.append(caption,select); container.append(label);
}
if (typeof document !== "undefined" && document.body) {
  localizeStaticPage(document);
  mountLanguageSelector(document);
}
