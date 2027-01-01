// Speech languages the app offers, built from tinyasr's published speech models
// (TelegramMessenger/TinyASR models.json at the pinned revision). One model file can serve
// several languages; each file is downloaded once on its own and cached under `cache`.

import { LANGUAGES } from "./i18n.js";

const MODEL_REVISION = "688bb321efd4609a4ff1378647faba0a6ce4e48e";
const MODEL_BASE = `https://huggingface.co/TelegramMessenger/TinyASR/resolve/${MODEL_REVISION}/models/`;

// Kurdish keeps the URL and cache name it has always used, so a model already downloaded stays on the device.
const KURDISH_MODEL_URL =
  "https://huggingface.co/TelegramMessenger/TinyASR/resolve/0b8ad96c026b90e3d47e20fa2b3d7b0c87a68239/models/ku.tzf.gz";

function lang(code, label, options = {}) {
  return {
    key: options.key || code,
    code,
    label,
    htmlLang: options.htmlLang || code,
    dir: options.dir || "ltr",
  };
}

const MODELS = [
  {
    id: "ku",
    url: KURDISH_MODEL_URL,
    cache: "kstt-model-ku-v1",
    bytes: 36787158,
    languages: [
      {
        key: "kurmanji",
        code: LANGUAGES.kurmanji.code,
        label: LANGUAGES.kurmanji.label,
        htmlLang: LANGUAGES.kurmanji.htmlLang,
        dir: LANGUAGES.kurmanji.dir,
      },
      {
        key: "sorani",
        code: LANGUAGES.sorani.code,
        label: LANGUAGES.sorani.label,
        htmlLang: LANGUAGES.sorani.htmlLang,
        dir: LANGUAGES.sorani.dir,
      },
    ],
  },
  {
    id: "en-ru-uk",
    bytes: 33400935,
    languages: [lang("en", "English"), lang("ru", "Русский"), lang("uk", "Українська")],
  },
  {
    id: "en-es-it-pt",
    bytes: 32201841,
    languages: [lang("es", "Español"), lang("it", "Italiano"), lang("pt", "Português")],
  },
  { id: "fr-de", bytes: 32274593, languages: [lang("fr", "Français"), lang("de", "Deutsch")] },
  {
    id: "pl-cs-sk",
    bytes: 31813763,
    languages: [lang("pl", "Polski"), lang("cs", "Čeština"), lang("sk", "Slovenčina")],
  },
  {
    id: "nl-sv-no-da-is-af",
    bytes: 38278216,
    languages: [
      lang("nl", "Nederlands"),
      lang("sv", "Svenska"),
      lang("no-Bokmål", "Norsk bokmål", { htmlLang: "nb" }),
      lang("da", "Dansk"),
      lang("is", "Íslenska"),
      lang("af", "Afrikaans"),
    ],
  },
  { id: "ro-sq", bytes: 36809390, languages: [lang("ro", "Română"), lang("sq", "Shqip")] },
  {
    id: "hu-fi-et",
    bytes: 37774766,
    languages: [lang("hu", "Magyar"), lang("fi", "Suomi"), lang("et", "Eesti")],
  },
  { id: "el", bytes: 35845004, languages: [lang("el", "Ελληνικά")] },
  {
    id: "bg-sr-hr-bs-sl-mk",
    bytes: 36792910,
    languages: [
      lang("bg", "Български"),
      lang("sr", "Српски"),
      lang("hr", "Hrvatski"),
      lang("bs", "Bosanski"),
      lang("sl", "Slovenščina"),
      lang("mk", "Македонски"),
    ],
  },
  { id: "be", bytes: 36771925, languages: [lang("be", "Беларуская")] },
  { id: "lt-lv", bytes: 36807639, languages: [lang("lt", "Lietuvių"), lang("lv", "Latviešu")] },
  {
    id: "hi-mr-ur",
    bytes: 31845582,
    languages: [
      lang("hi", "हिन्दी"),
      lang("mr", "मराठी"),
      lang("ur", "اردو", { dir: "rtl" }),
    ],
  },
  { id: "bn", bytes: 35834382, languages: [lang("bn", "বাংলা")] },
  {
    id: "gu-bn-pa-si-or-as",
    bytes: 38290793,
    languages: [
      lang("gu", "ગુજરાતી"),
      lang("pa", "ਪੰਜਾਬੀ"),
      lang("si", "සිංහල"),
      lang("or", "ଓଡ଼ିଆ"),
      lang("as", "অসমীয়া"),
    ],
  },
  {
    id: "ta-te-kn-ml",
    bytes: 38749394,
    languages: [
      lang("ta", "தமிழ்"),
      lang("te", "తెలుగు"),
      lang("kn", "ಕನ್ನಡ"),
      lang("ml", "മലയാളം"),
    ],
  },
  { id: "zh", bytes: 37248428, languages: [lang("zh-Hans", "简体中文", { htmlLang: "zh-Hans" })] },
  { id: "ja", bytes: 38764152, languages: [lang("ja", "日本語")] },
  { id: "yue", bytes: 39728127, languages: [lang("yue", "廣東話")] },
  { id: "ko", bytes: 37771646, languages: [lang("ko", "한국어")] },
  { id: "ar", bytes: 31288180, languages: [lang("ar", "العربية", { dir: "rtl" })] },
  { id: "fa", bytes: 35815690, languages: [lang("fa", "فارسی", { dir: "rtl" })] },
  { id: "am", bytes: 36730123, languages: [lang("am", "አማርኛ")] },
  { id: "he", bytes: 37799563, languages: [lang("he", "עברית", { dir: "rtl" })] },
  {
    id: "id-ms",
    bytes: 31307736,
    languages: [lang("id", "Bahasa Indonesia"), lang("ms", "Bahasa Melayu")],
  },
  { id: "vi", bytes: 36794068, languages: [lang("vi", "Tiếng Việt")] },
  { id: "th-lo", bytes: 36804870, languages: [lang("th", "ไทย"), lang("lo", "ລາວ")] },
  { id: "my", bytes: 35838550, languages: [lang("my", "မြန်မာ")] },
  { id: "en-km", bytes: 30127841, languages: [lang("km", "ខ្មែរ")] },
  { id: "tr-az", bytes: 31313496, languages: [lang("tr", "Türkçe"), lang("az", "Azərbaycan dili")] },
  {
    id: "uz",
    bytes: 34192838,
    languages: [lang("uz-Latn", "Oʻzbekcha", { htmlLang: "uz" })],
  },
  { id: "kk-ky", bytes: 37766858, languages: [lang("kk", "Қазақша"), lang("ky", "Кыргызча")] },
  { id: "tg", bytes: 36742394, languages: [lang("tg", "Тоҷикӣ")] },
  { id: "tk", bytes: 36778359, languages: [lang("tk", "Türkmençe")] },
  { id: "mn", bytes: 36715471, languages: [lang("mn", "Монгол")] },
  { id: "tt-ba", bytes: 37754681, languages: [lang("tt", "Татарча"), lang("ba", "Башҡортса")] },
  { id: "ka-hy", bytes: 36813389, languages: [lang("ka", "ქართული"), lang("hy", "Հայերեն")] },
];

for (const model of MODELS) {
  if (!model.url) model.url = `${MODEL_BASE}${model.id}.tzf.gz`;
  if (!model.cache) model.cache = `kstt-model-${model.id}-v1`;
  for (const language of model.languages) language.model = model.id;
}

export const SPEECH_MODELS = Object.fromEntries(MODELS.map((model) => [model.id, model]));
export const SPEECH_LANGUAGES = MODELS.flatMap((model) => model.languages);
export const SPEECH_BY_KEY = new Map(SPEECH_LANGUAGES.map((language) => [language.key, language]));
