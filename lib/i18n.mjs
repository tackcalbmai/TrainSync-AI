import { EXERCISE_LABELS } from "./i18n-exercises.mjs";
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
// Only registered, non-ambiguous standard titles can be reversed. Never
// machine-translate or overwrite personal notes and arbitrary stored names.
const STANDARD_TITLES = ["Workout","Training program","Strength program","Hypertrophy program","Upper Body","Upper Body A","Upper Body B","Upper Body C","Lower Body","Lower Body A","Lower Body B","Lower Body C","Full Body","Full Body A","Full Body B","Full Body C","Push","Push A","Push B","Push Strength","Pull","Pull A","Pull B","Pull Strength","Legs","Legs A","Legs B","Garmin activity"];
export function workoutTitle(value, language=getLanguage()) {
  const original=String(value??"");
  const matches=STANDARD_TITLES.filter(key=>[key,MESSAGES[key]?.ru,MESSAGES[key]?.lv].some(label=>label===original.trim()));
  return matches.length===1 ? translate(matches[0],language) : original;
}
export function exerciseLabel(key, fallback="", language=getLanguage()) {
  const locale=normalizeLanguage(language);
  const entry=Object.hasOwn(EXERCISE_LABELS,key) ? EXERCISE_LABELS[key] : Object.values(EXERCISE_LABELS).find(x=>x.en.toLowerCase()===String(fallback).toLowerCase());
  return entry?.[locale] || fallback || key || "";
}
export function languageInstruction(language) {
  const locale=normalizeLanguage(language);
  return "Write human-readable titles, descriptions, notes, summaries and progression explanations in "+({en:"English",ru:"Russian",lv:"Latvian"}[locale])+". Keep every schema key, enum and exerciseKey unchanged. Use clear descriptive names, not slogans. Do not invent evidence or modify numerical prescriptions for localization.";
}
export function labelCount(n, kind, language=getLanguage()) {
  const locale=normalizeLanguage(language);
  const forms={en:{sets:["set","sets"],exercises:["exercise","exercises"],sessions:["session","sessions"],changes:["change","changes"]},ru:{sets:["подход","подхода","подходов"],exercises:["упражнение","упражнения","упражнений"],sessions:["тренировка","тренировки","тренировок"],changes:["изменение","изменения","изменений"]},lv:{sets:["piegājiens","piegājieni","piegājienu"],exercises:["vingrinājums","vingrinājumi","vingrinājumu"],sessions:["treniņš","treniņi","treniņu"],changes:["izmaiņa","izmaiņas","izmaiņu"]}};
  const category=new Intl.PluralRules(locale).select(n);
  const index=locale==="ru"?(category==="one"?0:category==="few"?1:2):locale==="lv"?(category==="one"?0:category==="zero"?2:1):category==="one"?0:1;
  return new Intl.NumberFormat(locale).format(n)+" "+(forms[locale][kind]?.[index]||kind);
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
