const DEFAULT_SETTINGS = {
  enabled: true,
  rate: 1.3,
  interrupt: true,
  voiceName: ""
};

const enabledEl = document.getElementById("enabled");
const rateEl = document.getElementById("rate");
const rateValueEl = document.getElementById("rateValue");
const voiceSelectEl = document.getElementById("voiceName");
const interruptEl = document.getElementById("interrupt");
const testBtn = document.getElementById("testBtn");
const stopBtn = document.getElementById("stopBtn");

function updateRateLabel(val) {
  rateValueEl.textContent = `${Number(val).toFixed(1)}x`;
}

function saveSetting(patch) {
  chrome.storage.local.set(patch);
}

function populateVoices(selectedVoice) {
  chrome.tts.getVoices((voices) => {
    const enVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith("en"));
    const list = enVoices.length > 0 ? enVoices : voices;

    // Sort local (offline, low latency) voices first.
    list.sort((a, b) => Number(Boolean(a.remote)) - Number(Boolean(b.remote)));

    voiceSelectEl.innerHTML = '<option value="">Mặc định hệ thống (en-US)</option>';
    for (const voice of list) {
      const opt = document.createElement("option");
      opt.value = voice.voiceName;
      const modeTag = voice.remote ? "Online - dễ trễ" : "Offline - nhanh";
      const langPart = voice.lang ? `${voice.lang} · ` : "";
      opt.textContent = `${voice.voiceName} (${langPart}${modeTag})`;
      voiceSelectEl.appendChild(opt);
    }

    if (selectedVoice) {
      voiceSelectEl.value = selectedVoice;
    }
  });
}

chrome.storage.local.get(DEFAULT_SETTINGS, (items) => {
  const settings = { ...DEFAULT_SETTINGS, ...items };
  enabledEl.checked = Boolean(settings.enabled);
  rateEl.value = String(settings.rate);
  updateRateLabel(settings.rate);
  interruptEl.checked = Boolean(settings.interrupt);
  populateVoices(settings.voiceName);
});

enabledEl.addEventListener("change", () => {
  saveSetting({ enabled: enabledEl.checked });
});

rateEl.addEventListener("input", () => {
  const rate = Number(rateEl.value);
  updateRateLabel(rate);
  saveSetting({ rate });
});

voiceSelectEl.addEventListener("change", () => {
  saveSetting({ voiceName: voiceSelectEl.value });
});

interruptEl.addEventListener("change", () => {
  saveSetting({ interrupt: interruptEl.checked });
});

function safeSendMessage(payload) {
  try {
    chrome.runtime.sendMessage(payload, () => {
      void chrome.runtime.lastError;
    });
  } catch {
    // Ignore if popup is closing or worker unavailable
  }
}

let testAudio = null;
testBtn.addEventListener("click", () => {
  if (testAudio) {
    testAudio.pause();
    testAudio = null;
  }
  const url = chrome.runtime.getURL("audio/typing.ogg");
  testAudio = new Audio(url);
  testAudio.playbackRate = Number(rateEl.value) || 1.3;
  testAudio.preservesPitch = true;
  testAudio.play().catch(() => {
    safeSendMessage({ type: "SPEAK_TEST", word: "monkeytype speak ready" });
  });
});

stopBtn.addEventListener("click", () => {
  if (testAudio) {
    testAudio.pause();
    testAudio = null;
  }
  safeSendMessage({ type: "STOP_SPEAK" });
});
