// Applies the saved interface language, theme and accent before first paint.
(function () {
  try {
    var ui = localStorage.getItem("kstt-ui-lang");
    if (
      ui !== "kurmanji" &&
      ui !== "sorani" &&
      ui !== "english" &&
      ui !== "arabic" &&
      ui !== "persian"
    ) {
      var speech = localStorage.getItem("kstt-speech-lang");
      ui = speech === "kurmanji" || speech === "sorani" ? speech : "sorani";
    }
    document.documentElement.lang =
      ui === "english"
        ? "en"
        : ui === "sorani"
          ? "ckb"
          : ui === "arabic"
            ? "ar"
            : ui === "persian"
              ? "fa"
              : "ku";
    document.documentElement.dir =
      ui === "sorani" || ui === "arabic" || ui === "persian" ? "rtl" : "ltr";

    var mode = localStorage.getItem("kstt-theme");
    if (mode !== "light" && mode !== "dark" && mode !== "system") mode = "system";
    document.documentElement.dataset.theme = mode;
    document.documentElement.style.colorScheme = mode === "system" ? "light dark" : mode;
    var dark =
      mode === "dark" ||
      (mode === "system" &&
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#12100D" : "#F7F3EC");

    var accent = localStorage.getItem("kstt-accent");
    if (accent === "red" || accent === "blue" || accent === "green" || accent === "purple") {
      document.documentElement.dataset.accent = accent;
    }
  } catch (e) {}
})();
