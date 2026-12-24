import uxpModule from "uxp";

export const pluginName = "Time-lapse";

const messages = {
  cancel: "Cancel",
  confirm: "Confirm",
  deleteRecord: "Delete record",
  duration: "Time-lapse Duration:",
  exportVideo: "Export video",
  high: "High",
  loading: "Loading",
  low: "Low",
  medium: "Medium",
  quality: "Quality",
  recording: "Time-lapse Recording",
  size: "Time-lapse Size:",
} as const;

export type MessageKey = keyof typeof messages;

type Dictionary = Record<MessageKey, string>;

type Language =
  | "cs"
  | "da"
  | "de"
  | "en"
  | "es"
  | "fi"
  | "fr"
  | "hu"
  | "it"
  | "ja"
  | "ko"
  | "nb"
  | "nl"
  | "pl"
  | "pt"
  | "ru"
  | "sv"
  | "tr"
  | "uk"
  | "zh"
  | "zh-Hant";

const dictionaries: Record<Language, Dictionary> = {
  cs: {
    cancel: "Zrušit",
    confirm: "Potvrdit",
    deleteRecord: "Smazat záznam",
    duration: "Délka časosběru:",
    exportVideo: "Exportovat video",
    high: "Vysoká",
    loading: "Načítání",
    low: "Nízká",
    medium: "Střední",
    quality: "Kvalita",
    recording: "Časosběrné nahrávání",
    size: "Velikost časosběru:",
  },
  da: {
    cancel: "Annuller",
    confirm: "Bekræft",
    deleteRecord: "Slet optagelse",
    duration: "Timelapse-varighed:",
    exportVideo: "Eksporter video",
    high: "Høj",
    loading: "Indlæser",
    low: "Lav",
    medium: "Mellem",
    quality: "Kvalitet",
    recording: "Timelapse-optagelse",
    size: "Timelapse-størrelse:",
  },
  de: {
    cancel: "Abbrechen",
    confirm: "Bestätigen",
    deleteRecord: "Aufnahme löschen",
    duration: "Zeitrafferdauer:",
    exportVideo: "Video exportieren",
    high: "Hoch",
    loading: "Laden",
    low: "Niedrig",
    medium: "Mittel",
    quality: "Qualität",
    recording: "Zeitrafferaufnahme",
    size: "Zeitraffergröße:",
  },
  en: messages,
  es: {
    cancel: "Cancelar",
    confirm: "Confirmar",
    deleteRecord: "Eliminar registro",
    duration: "Duración del time-lapse:",
    exportVideo: "Exportar vídeo",
    high: "Alta",
    loading: "Cargando",
    low: "Baja",
    medium: "Media",
    quality: "Calidad",
    recording: "Grabación time-lapse",
    size: "Tamaño del time-lapse:",
  },
  fi: {
    cancel: "Peruuta",
    confirm: "Vahvista",
    deleteRecord: "Poista tallenne",
    duration: "Timelapse-kesto:",
    exportVideo: "Vie video",
    high: "Korkea",
    loading: "Ladataan",
    low: "Matala",
    medium: "Keskitaso",
    quality: "Laatu",
    recording: "Timelapse-tallennus",
    size: "Timelapse-koko:",
  },
  fr: {
    cancel: "Annuler",
    confirm: "Confirmer",
    deleteRecord: "Supprimer l'enregistrement",
    duration: "Durée de l'accéléré :",
    exportVideo: "Exporter la vidéo",
    high: "Élevée",
    loading: "Chargement",
    low: "Faible",
    medium: "Moyenne",
    quality: "Qualité",
    recording: "Enregistrement accéléré",
    size: "Taille de l'accéléré :",
  },
  hu: {
    cancel: "Mégse",
    confirm: "Megerősítés",
    deleteRecord: "Felvétel törlése",
    duration: "Time-lapse hossza:",
    exportVideo: "Videó exportálása",
    high: "Magas",
    loading: "Betöltés",
    low: "Alacsony",
    medium: "Közepes",
    quality: "Minőség",
    recording: "Time-lapse felvétel",
    size: "Time-lapse mérete:",
  },
  it: {
    cancel: "Annulla",
    confirm: "Conferma",
    deleteRecord: "Elimina registrazione",
    duration: "Durata time-lapse:",
    exportVideo: "Esporta video",
    high: "Alta",
    loading: "Caricamento",
    low: "Bassa",
    medium: "Media",
    quality: "Qualità",
    recording: "Registrazione time-lapse",
    size: "Dimensione time-lapse:",
  },
  ja: {
    cancel: "キャンセル",
    confirm: "確認",
    deleteRecord: "記録を削除",
    duration: "タイムラプス時間：",
    exportVideo: "動画を書き出す",
    high: "高",
    loading: "読み込み中",
    low: "低",
    medium: "中",
    quality: "画質",
    recording: "タイムラプス撮影",
    size: "タイムラプス容量：",
  },
  ko: {
    cancel: "취소",
    confirm: "확인",
    deleteRecord: "기록 삭제",
    duration: "타임랩스 길이:",
    exportVideo: "동영상 내보내기",
    high: "높음",
    loading: "불러오는 중",
    low: "낮음",
    medium: "보통",
    quality: "품질",
    recording: "타임랩스 녹화",
    size: "타임랩스 크기:",
  },
  nb: {
    cancel: "Avbryt",
    confirm: "Bekreft",
    deleteRecord: "Slett opptak",
    duration: "Timelapse-varighet:",
    exportVideo: "Eksporter video",
    high: "Høy",
    loading: "Laster",
    low: "Lav",
    medium: "Middels",
    quality: "Kvalitet",
    recording: "Timelapse-opptak",
    size: "Timelapse-størrelse:",
  },
  nl: {
    cancel: "Annuleren",
    confirm: "Bevestigen",
    deleteRecord: "Opname verwijderen",
    duration: "Timelapseduur:",
    exportVideo: "Video exporteren",
    high: "Hoog",
    loading: "Laden",
    low: "Laag",
    medium: "Gemiddeld",
    quality: "Kwaliteit",
    recording: "Timelapse-opname",
    size: "Timelapsegrootte:",
  },
  pl: {
    cancel: "Anuluj",
    confirm: "Potwierdź",
    deleteRecord: "Usuń nagranie",
    duration: "Czas trwania timelapse:",
    exportVideo: "Eksportuj wideo",
    high: "Wysoka",
    loading: "Ładowanie",
    low: "Niska",
    medium: "Średnia",
    quality: "Jakość",
    recording: "Nagrywanie timelapse",
    size: "Rozmiar timelapse:",
  },
  pt: {
    cancel: "Cancelar",
    confirm: "Confirmar",
    deleteRecord: "Excluir registro",
    duration: "Duração do time-lapse:",
    exportVideo: "Exportar vídeo",
    high: "Alta",
    loading: "A carregar",
    low: "Baixa",
    medium: "Média",
    quality: "Qualidade",
    recording: "Gravação time-lapse",
    size: "Tamanho do time-lapse:",
  },
  ru: {
    cancel: "Отмена",
    confirm: "Подтвердить",
    deleteRecord: "Удалить запись",
    duration: "Длительность таймлапса:",
    exportVideo: "Экспорт видео",
    high: "Высокое",
    loading: "Загрузка",
    low: "Низкое",
    medium: "Среднее",
    quality: "Качество",
    recording: "Запись таймлапса",
    size: "Размер таймлапса:",
  },
  sv: {
    cancel: "Avbryt",
    confirm: "Bekräfta",
    deleteRecord: "Ta bort inspelning",
    duration: "Timelapse-längd:",
    exportVideo: "Exportera video",
    high: "Hög",
    loading: "Laddar",
    low: "Låg",
    medium: "Medel",
    quality: "Kvalitet",
    recording: "Timelapse-inspelning",
    size: "Timelapse-storlek:",
  },
  tr: {
    cancel: "İptal",
    confirm: "Onayla",
    deleteRecord: "Kaydı sil",
    duration: "Timelapse süresi:",
    exportVideo: "Videoyu dışa aktar",
    high: "Yüksek",
    loading: "Yükleniyor",
    low: "Düşük",
    medium: "Orta",
    quality: "Kalite",
    recording: "Timelapse kaydı",
    size: "Timelapse boyutu:",
  },
  uk: {
    cancel: "Скасувати",
    confirm: "Підтвердити",
    deleteRecord: "Видалити запис",
    duration: "Тривалість таймлапсу:",
    exportVideo: "Експорт відео",
    high: "Висока",
    loading: "Завантаження",
    low: "Низька",
    medium: "Середня",
    quality: "Якість",
    recording: "Запис таймлапсу",
    size: "Розмір таймлапсу:",
  },
  zh: {
    cancel: "取消",
    confirm: "确认",
    deleteRecord: "删除记录",
    duration: "延时时长：",
    exportVideo: "导出视频",
    high: "高",
    loading: "加载中",
    low: "低",
    medium: "中",
    quality: "质量",
    recording: "延时摄影",
    size: "延时大小：",
  },
  "zh-Hant": {
    cancel: "取消",
    confirm: "確認",
    deleteRecord: "刪除紀錄",
    duration: "縮時長度：",
    exportVideo: "匯出影片",
    high: "高",
    loading: "載入中",
    low: "低",
    medium: "中",
    quality: "品質",
    recording: "縮時攝影",
    size: "縮時大小：",
  },
};

const panelNames: Record<Language, string> = {
  cs: "Časosběr",
  da: "Timelapse",
  de: "Zeitraffer",
  en: pluginName,
  es: "Time-lapse",
  fi: "Timelapse",
  fr: "Accéléré",
  hu: "Time-lapse",
  it: "Time-lapse",
  ja: "タイムラプス",
  ko: "타임랩스",
  nb: "Timelapse",
  nl: "Timelapse",
  pl: "Timelapse",
  pt: "Time-lapse",
  ru: "Таймлапс",
  sv: "Timelapse",
  tr: "Timelapse",
  uk: "Таймлапс",
  zh: "延时摄影",
  "zh-Hant": "縮時攝影",
};

const languages = new Set<string>(Object.keys(dictionaries));

const readHostLocale = function readHostLocale() {
  try {
    const { host } = uxpModule as unknown as { host?: { uiLocale?: string } };
    return host?.uiLocale ?? null;
  } catch {
    return null;
  }
};

export const resolveLanguage = function resolveLanguage(
  locale: string | null | undefined
): Language {
  if (!locale) {
    return "en";
  }

  const normalized = locale.replaceAll("_", "-").toLowerCase();
  if (
    normalized.startsWith("zh-hant") ||
    normalized.startsWith("zh-tw") ||
    normalized.startsWith("zh-hk") ||
    normalized.startsWith("zh-mo")
  ) {
    return "zh-Hant";
  }
  if (normalized.startsWith("zh")) {
    return "zh";
  }

  const base = normalized.split("-")[0] ?? "en";
  if (base === "no") {
    return "nb";
  }
  if (isLanguage(base)) {
    return base;
  }
  return "en";
};

const isLanguage = function isLanguage(value: string): value is Language {
  return languages.has(value);
};

const detectLanguage = function detectLanguage(): Language {
  const hostLocale = readHostLocale();
  if (hostLocale) {
    return resolveLanguage(hostLocale);
  }
  if (typeof navigator !== "undefined" && navigator.language) {
    return resolveLanguage(navigator.language);
  }
  return "en";
};

export const language = detectLanguage();

export const t = function t(key: MessageKey) {
  return dictionaries[language][key];
};

export const localizedPluginName = panelNames[language];

if (typeof document !== "undefined") {
  document.documentElement.lang = language === "zh-Hant" ? "zh-Hant" : language;
  document.title = localizedPluginName;
}
