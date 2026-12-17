# Monkeytype Speak

![Manifest V3](https://img.shields.io/badge/Manifest-V3-4285F4?logo=googlechrome&logoColor=white)
![Offline Audio](https://img.shields.io/badge/Offline%20Audio-5%2C002%20words-E2B714)
![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)

A lightweight Chrome Extension (Manifest V3) that pronounces each English word right as you finish typing it on **[Monkeytype](https://monkeytype.com/)** and **[10FastFingers](https://10fastfingers.com/)**, combining an **offline 5,002-word neural voice pack** with automatic `chrome.tts` fallback for rare words.

---

## Features

- **Zero-latency offline pronunciation:** Ships with **5,002 pre-generated Opus `.ogg` audio files** (~8.25 MB total) covering Monkeytype's `english_5k` vocabulary, synthesized using Microsoft Edge TTS (`en-US-AndrewNeural`) and normalized with `ffmpeg`.
- **Smart error pronunciation:** If you mistype a word, it reads the **expected target word** from the prompt instead of the typo—helping reinforce correct spelling and pronunciation together.
- **Pitch-preserved speed control:** Supports playback rates from `0.8x` to `3.0x` using preloaded `Blob` URLs and `HTMLAudioElement.preservesPitch = true`, avoiding chipmunk distortion at high speeds.
- **Interruption mode:** Optionally interrupts the previous word immediately when typing fast, or queues words sequentially.
- **Dual-site support:**
  - **Monkeytype** (`monkeytype.com`)
  - **10FastFingers** (`10fastfingers.com` — supports both the current Next.js interface and legacy DOM)
- **Automatic `chrome.tts` fallback:** Words outside the 5,002-word offline pack seamlessly fall back to the browser's `chrome.tts` engine with selectable English voices.
- **End-of-test final word handling:** Automatically speaks the last word when a timed or fixed test ends without a trailing `Space`.

---

## Architecture

```text
keyboard-type-speak/
├── manifest.json     # MV3 configuration, permissions (tts, storage), host & resource scopes
├── content.js        # Keystroke capture, site DOM adapters, Blob URL preloader & audio player
├── audio-list.js     # Lookup Set of the 5,002 bundled offline words
├── audio/            # 5,002 Opus .ogg word clips (24 kbps, 24 kHz, fade-smoothed)
├── background.js     # Service worker handling chrome.tts fallback & settings sync
├── popup.html        # Extension popup UI
└── popup.js          # Popup controls (toggle, speed slider, voice picker, test/stop)
```

---

## Installation (Load Unpacked)

1. Clone or download this repository:
   ```bash
   git clone https://github.com/khangdz069/keyboard-type-speak.git
   ```
2. Open Chrome and navigate to `chrome://extensions/`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `keyboard-type-speak` folder.
5. Open [Monkeytype](https://monkeytype.com/) or [10FastFingers](https://10fastfingers.com/), click the extension icon to adjust speed or test audio, and start typing.

---

## Tips

- When typing English with Vietnamese IMEs (e.g., Unikey / EVKey), switch to **English (`E`)** mode to prevent composition events from interfering with key capture.
- `Space` / `Enter` triggers pronunciation for the completed word; `Backspace` / `Ctrl+Backspace` / `Esc` / `Tab` updates or resets the internal buffer.

---

## License

[MIT](LICENSE)
