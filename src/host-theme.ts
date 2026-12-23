type HostTheme = "darkest" | "dark" | "light" | "lightest" | string;

interface ThemeListenerList {
  addListener?: (listener: (theme: HostTheme) => void) => void;
  removeListener?: (listener: (theme: HostTheme) => void) => void;
  addEventListener?: (
    type: string,
    listener: (event: { theme?: HostTheme } | HostTheme) => void
  ) => void;
}

interface UxpDocumentTheme {
  getCurrent?: () => HostTheme;
  onUpdated?: ThemeListenerList;
}

const readHostTheme = function readHostTheme(): HostTheme | null {
  const themeApi = (document as Document & { theme?: UxpDocumentTheme }).theme;
  if (!themeApi?.getCurrent) {
    return null;
  }

  try {
    return themeApi.getCurrent();
  } catch {
    return null;
  }
};

const isDarkTheme = function isDarkTheme(theme: HostTheme | null) {
  if (!theme) {
    return true;
  }
  return theme.includes("dark");
};

const applyHostTheme = function applyHostTheme(
  theme: HostTheme | null = readHostTheme()
) {
  document.documentElement.classList.toggle("dark", isDarkTheme(theme));
};

const onThemeChange = (theme: HostTheme) => {
  applyHostTheme(theme);
};

const subscribeHostTheme = function subscribeHostTheme() {
  const themeApi = (document as Document & { theme?: UxpDocumentTheme }).theme;
  const updated = themeApi?.onUpdated;
  if (!updated) {
    return;
  }

  if (typeof updated.addListener === "function") {
    updated.addListener(onThemeChange);
    return;
  }

  if (typeof updated.addEventListener === "function") {
    updated.addEventListener("updated", (event) => {
      const theme = typeof event === "string" ? event : event.theme;
      applyHostTheme(theme ?? readHostTheme());
    });
  }
};

applyHostTheme();
subscribeHostTheme();
