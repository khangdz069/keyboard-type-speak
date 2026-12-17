const DEFAULT_SETTINGS = {
  enabled: true,
  rate: 1.3,
  interrupt: true,
  voiceName: ""
};

let cachedSettings = { ...DEFAULT_SETTINGS };

const settingsReady = new Promise((resolve) => {
  chrome.storage.local.get(DEFAULT_SETTINGS, (items) => {
    cachedSettings = { ...DEFAULT_SETTINGS, ...items };
    resolve(cachedSettings);
  });
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(DEFAULT_SETTINGS, (items) => {
    chrome.storage.local.set({ ...DEFAULT_SETTINGS, ...items });
  });
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  for (const [key, { newValue }] of Object.entries(changes)) {
    if (key in cachedSettings) {
      cachedSettings[key] = newValue;
    }
  }
  if (changes.enabled && changes.enabled.newValue === false) {
    chrome.tts.stop();
  }
});

async function triggerSpeak(text, forceInterrupt) {
  await settingsReady;
  const cleanText = String(text || "").trim();
  if (!cleanText) return;

  const shouldInterrupt = forceInterrupt || cachedSettings.interrupt;
  const options = {
    lang: "en-US",
    rate: Number(cachedSettings.rate) || 1.3,
    enqueue: !shouldInterrupt
  };

  if (cachedSettings.voiceName) {
    options.voiceName = cachedSettings.voiceName;
  }

  // `enqueue: false` already interrupts the current utterance without extra stop() latency.
  chrome.tts.speak(cleanText, options);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object") return;

  if (message.type === "SPEAK_WORD") {
    settingsReady.then(() => {
      if (cachedSettings.enabled) {
        triggerSpeak(message.word, false);
      }
      sendResponse({ ok: true });
    });
    return true;
  }

  if (message.type === "SPEAK_TEST") {
    triggerSpeak(message.word || "monkeytype", true).then(() => {
      sendResponse({ ok: true });
    });
    return true;
  }

  if (message.type === "STOP_SPEAK") {
    chrome.tts.stop();
    sendResponse({ ok: true });
  }
});
