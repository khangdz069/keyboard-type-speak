(() => {
  const audioWords =
    window.__MONKEYTYPE_AUDIO_WORDS instanceof Set
      ? window.__MONKEYTYPE_AUDIO_WORDS
      : new Set();

  const is10FastFingers = location.hostname.endsWith("10fastfingers.com");

  let enabled = true;
  let rate = 1.3;
  let interrupt = true;
  let buffer = "";
  let currentTargetWord = "";

  let currentAudio = null;
  let usedFallbackTts = false;
  const blobUrlCache = new Map();
  const pendingLoads = new Map();

  chrome.storage.local.get(
    { enabled: true, rate: 1.3, interrupt: true },
    (items) => {
      enabled = Boolean(items.enabled);
      rate = Number(items.rate) || 1.3;
      interrupt = Boolean(items.interrupt);
    }
  );

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;
    if (changes.enabled) {
      enabled = Boolean(changes.enabled.newValue);
      if (!enabled) {
        buffer = "";
        currentTargetWord = "";
        stopLocalAudio();
      }
    }
    if (changes.rate) {
      rate = Number(changes.rate.newValue) || 1.3;
    }
    if (changes.interrupt) {
      interrupt = Boolean(changes.interrupt.newValue);
    }
  });

  function stopLocalAudio() {
    if (currentAudio) {
      try {
        currentAudio.pause();
        currentAudio.currentTime = 0;
      } catch {
        // Ignore if already stopped
      }
      currentAudio = null;
    }
  }

  function isContextValid() {
    return typeof chrome !== "undefined" && Boolean(chrome.runtime && chrome.runtime.id);
  }

  function safeGetURL(path) {
    if (!isContextValid()) return "";
    try {
      return chrome.runtime.getURL(path);
    } catch {
      return "";
    }
  }

  function safeSendMessage(payload) {
    if (!isContextValid()) return;
    try {
      chrome.runtime.sendMessage(payload, () => {
        void chrome.runtime.lastError;
      });
    } catch {
      // Ignore invalidated context after extension reload
    }
  }

  const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/;

  async function loadWordAudio(lowerWord) {
    if (blobUrlCache.has(lowerWord)) return blobUrlCache.get(lowerWord);
    if (pendingLoads.has(lowerWord)) return pendingLoads.get(lowerWord);

    const fileBase = WINDOWS_RESERVED_NAMES.test(lowerWord) ? `_${lowerWord}` : lowerWord;
    const url = safeGetURL(`audio/${fileBase}.ogg`);
    if (!url) return null;

    const promise = fetch(url)
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob) return null;
        const url = URL.createObjectURL(blob);
        blobUrlCache.set(lowerWord, url);
        return url;
      })
      .catch(() => null)
      .finally(() => {
        pendingLoads.delete(lowerWord);
      });

    pendingLoads.set(lowerWord, promise);
    return promise;
  }

  async function speakLocalWord(lowerWord) {
    const blobUrl = await loadWordAudio(lowerWord);
    if (!blobUrl || !enabled) return false;

    if (interrupt) {
      stopLocalAudio();
      if (usedFallbackTts) {
        usedFallbackTts = false;
        safeSendMessage({ type: "STOP_SPEAK" });
      }
    }

    const audio = new Audio(blobUrl);
    audio.playbackRate = rate;
    audio.preservesPitch = true;
    audio.onended = () => {
      if (currentAudio === audio) currentAudio = null;
    };
    currentAudio = audio;
    try {
      await audio.play();
      return true;
    } catch {
      if (currentAudio === audio) currentAudio = null;
      return false;
    }
  }

  function hasWordBoxSuffix(el, suffix) {
    if (!el || !el.classList) return false;
    const tail = `-${suffix}`;
    for (const cls of el.classList) {
      if (cls.startsWith("wb-") && cls.endsWith(tail)) {
        return true;
      }
    }
    return false;
  }

  function get10FFWordBox() {
    return document.querySelector('[data-testid="word-box-words"]');
  }

  function get10FFInput() {
    return (
      document.querySelector('textarea[data-testid="Typing-box-input"]') ||
      document.getElementById("inputfield")
    );
  }

  function preloadWordList(words) {
    let count = 0;
    for (const raw of words) {
      if (count >= 15) break;
      const w = String(raw || "").trim().toLowerCase();
      if (w && audioWords.has(w) && !blobUrlCache.has(w)) {
        loadWordAudio(w);
        count++;
      }
    }
  }

  let lastPreloadAt = 0;
  function preloadVisibleWords() {
    if (!enabled || audioWords.size === 0) return;
    const now = Date.now();
    if (now - lastPreloadAt < 400) return;
    lastPreloadAt = now;

    if (is10FastFingers) {
      const wordBox = get10FFWordBox();
      if (wordBox) {
        const words = (wordBox.textContent || "").trim().split(/\s+/);
        preloadWordList(words);
        return;
      }
      const legacySpans = document.querySelectorAll("#row1 span");
      preloadWordList(Array.from(legacySpans, (el) => el.textContent));
      return;
    }

    const wordEls = document.querySelectorAll("#words .word");
    preloadWordList(Array.from(wordEls, (el) => el.textContent));
  }

  function isTypingContext() {
    const el = document.activeElement;
    if (!el) return true;
    if (el.isContentEditable) return false;

    const tag = el.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      if (is10FastFingers) {
        return el.dataset?.testid === "Typing-box-input" || el.id === "inputfield";
      }
      // Monkeytype uses a hidden input#wordsInput to capture test keystrokes.
      return el.id === "wordsInput";
    }
    return true;
  }

  function getActiveTargetWord() {
    if (is10FastFingers) {
      const wordBox = get10FFWordBox();
      if (wordBox) {
        let text = "";
        for (const span of wordBox.querySelectorAll("span")) {
          if (hasWordBoxSuffix(span, "aw")) {
            text += span.textContent || "";
          }
        }
        return text.trim();
      }
      const legacyActive = document.querySelector("#row1 span.highlight");
      return legacyActive ? (legacyActive.textContent || "").trim() : "";
    }

    const activeEl = document.querySelector("#words .word.active");
    if (!activeEl) return "";
    const letters = activeEl.querySelectorAll("letter:not(.extra)");
    if (letters.length > 0) {
      let text = "";
      for (const letter of letters) {
        text += letter.textContent || "";
      }
      return text.trim();
    }
    return (activeEl.textContent || "").trim();
  }

  function checkHasTypedOnPage() {
    if (is10FastFingers) {
      const inputEl = get10FFInput();
      if (inputEl && typeof inputEl.value === "string" && inputEl.value.trim().length > 0) {
        return true;
      }
      const wordBox = get10FFWordBox();
      if (wordBox) {
        for (const span of wordBox.querySelectorAll("span")) {
          if (
            hasWordBoxSuffix(span, "aw") &&
            (hasWordBoxSuffix(span, "t") ||
              hasWordBoxSuffix(span, "e") ||
              hasWordBoxSuffix(span, "eu"))
          ) {
            return true;
          }
        }
      }
      return false;
    }

    const activeEl = document.querySelector("#words .word.active");
    return Boolean(
      activeEl && activeEl.querySelector("letter.correct, letter.incorrect, letter.extra")
    );
  }

  function flushBuffer() {
    const typed = buffer.trim();
    const hasTypedOnPage = checkHasTypedOnPage();
    const target = (currentTargetWord || getActiveTargetWord()).trim();
    const word = target && /[a-zA-Z]/.test(target) ? target : typed;
    buffer = "";
    currentTargetWord = "";
    if ((!typed && !hasTypedOnPage) || !word || !/[a-zA-Z]/.test(word)) return;

    const lower = word.toLowerCase();
    if (audioWords.has(lower)) {
      speakLocalWord(lower).then((played) => {
        if (!played) {
          usedFallbackTts = true;
          safeSendMessage({ type: "SPEAK_WORD", word });
        }
      });
    } else {
      if (interrupt) stopLocalAudio();
      usedFallbackTts = true;
      safeSendMessage({ type: "SPEAK_WORD", word });
    }
  }

  window.addEventListener(
    "keydown",
    (e) => {
      if (!enabled) return;
      if (e.isComposing || e.altKey || e.metaKey) return;
      if (!isTypingContext()) {
        buffer = "";
        currentTargetWord = "";
        return;
      }

      if (e.key === "Escape" || e.key === "Tab") {
        buffer = "";
        currentTargetWord = "";
        return;
      }

      if (e.key === "Backspace") {
        if (e.ctrlKey) {
          buffer = "";
        } else {
          buffer = buffer.slice(0, -1);
        }
        return;
      }

      if (e.key === " " || e.key === "Enter") {
        if (!currentTargetWord) {
          currentTargetWord = getActiveTargetWord();
        }
        flushBuffer();
        preloadVisibleWords();
        return;
      }

      if (e.ctrlKey) return;

      if (e.key.length === 1 && /^[a-zA-Z0-9'\-]$/.test(e.key)) {
        if (buffer.length === 0) {
          currentTargetWord = getActiveTargetWord();
          preloadVisibleWords();
        }
        buffer += e.key;
      }
    },
    true
  );

  // Clear stale buffer when clicking around (e.g. restarting or switching modes)
  window.addEventListener(
    "mousedown",
    () => {
      buffer = "";
      currentTargetWord = "";
    },
    true
  );

  window.addEventListener("blur", () => {
    buffer = "";
    currentTargetWord = "";
  });

  // Speak the final word if the test ends without a trailing Space
  let wasResultVisible = false;
  function isTestEnded() {
    if (is10FastFingers) {
      const inputEl = get10FFInput();
      if (inputEl && inputEl.disabled) return true;
      const wordBox = get10FFWordBox();
      if (wordBox && hasWordBoxSuffix(wordBox, "d")) return true;
      const legacyResult = document.getElementById("auswertung-result");
      return Boolean(legacyResult && getComputedStyle(legacyResult).display !== "none");
    }

    const resultEl = document.getElementById("result");
    return Boolean(
      resultEl &&
        !resultEl.classList.contains("hidden") &&
        getComputedStyle(resultEl).display !== "none"
    );
  }

  function checkTestEnded() {
    const isResultVisible = isTestEnded();
    if (isResultVisible && !wasResultVisible && enabled && (buffer.trim() || checkHasTypedOnPage())) {
      flushBuffer();
    }
    wasResultVisible = isResultVisible;
  }

  const resultObserver = new MutationObserver(checkTestEnded);

  const attachObserver = () => {
    const target = document.body || document.documentElement;
    if (target) {
      resultObserver.observe(target, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "style", "disabled"]
      });
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", attachObserver, { once: true });
  } else {
    attachObserver();
  }
})();
