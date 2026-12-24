# Mazekty Pro 🎵 (مزيكتي برو)
### Offline High-Resolution Audio Downloader, Pro Studio & Apple/iPhone Sync Engine

[![Latest Release](https://img.shields.io/github/v/release/AlAhmedElHamed/Mazekty?color=blue&label=Download%20Latest)](https://github.com/AlAhmedElHamed/Mazekty/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-macOS%20|%20Windows%20|%20Linux-brightgreen)](https://github.com/AlAhmedElHamed/Mazekty/releases)

<p align="center">
  <img src="AppIcon.png" alt="Mazekty Logo" width="128" height="128">
</p>

### 📥 [Download Mazekty Pro for macOS, Windows & Linux](https://github.com/AlAhmedElHamed/Mazekty/releases/latest)

Mazekty is a cross-platform (macOS, Windows, Linux) desktop music application designed for downloading high-fidelity audio from YouTube, live searching, audio manipulation (vocal isolation, karaoke creation, pitch/tempo shifting, 8D spatial audio, 10-band graphic EQ, silence cutting, ringtone creator), and seamless syncing with **Apple Music** and **iPhones / mobile devices** (via **AirSync QR Code** & **USB Type-C auto-detection**).

**100% Local & Offline — Zero external API keys, zero subscriptions, zero tracking.**

---

## 🌍 Multilingual Support (8 Languages)
Mazekty defaults to **English** and provides real-time instant localization across 8 major languages:
- 🇺🇸 **English** (Default)
- 🇸🇦 **العربية** (Arabic)
- 🇪🇸 **Español** (Spanish)
- 🇫🇷 **Français** (French)
- 🇩🇪 **Deutsch** (German)
- 🇹🇷 **Türkçe** (Turkish)
- 🇧🇷 **Português** (Portuguese)
- 🇷🇺 **Русский** (Russian)

---

## 🚀 Key Features

### 🆓 Free Tier (10 Core Features):
1. **Multi-Format Downloads**: High-res MP3 (320kbps, 256kbps, 192kbps, 128kbps), M4A, FLAC, WAV, and MP4 Video.
2. **Bandwidth Limiter**: Cap download speeds (Unlimited, 500 KB/s, 1 MB/s, 3 MB/s) to preserve network traffic.
3. **Queue Manager**: Full control to pause, resume, and cancel individual items or batch operations.
4. **Smart Clipboard Detector**: Instant 1-click URL pasting and detection.
5. **Playlist Range Selector**: Select specific track indices or custom ranges (e.g., tracks 1-15).
6. **ID3 Metadata Editor**: Edit Title, Artist, Album, Year, and Genre directly in the app.
7. **Volume Boost (+6dB)**: 1-click lossless volume booster for quiet tracks.
8. **Export to M3U Playlists**: Export any folder or selection into standard `.m3u` playlists compatible with VLC and car stereos.
9. **Library Search & Sorting**: Fast client-side filtering and sorting by Newest, Oldest, Name, or File Size.
10. **Theme & Accent Customization**: Dark Glass, OLED Black, and Light Modern modes with 5 vibrant neon accents.

### 👑 Pro Studio (10 Pro Audio Engineering Tools - 100% Local):
Search, the studio, transfers (USB, Android, Apple, phone QR) and scheduled downloads open with a serial, entered in **Settings → Mazekty Pro**. Activation works without internet.

1. **Vocal Remover & Karaoke Maker**: Out-of-phase stereo vocal cancellation engine to isolate instruments.
2. **Pitch & BPM Shifter**: Transpose audio (-6 to +6 semitones) and adjust playback speed (0.5x to 1.8x).
3. **8D Spatial Audio**: 360-degree rotating binaural surround sound effect for headphones.
4. **10-Band Graphic Equalizer**: Studio presets including Bass Boost, Vocal Clarity, Rock, Electronic, and Podcast.
5. **Smart Silence Trimmer**: Auto-detects and removes dead air from audio beginnings and endings.
6. **Batch Format Converter**: Convert entire folders of audio files in one click.
7. **Album Art Injector**: Embed custom cover artwork permanently into audio ID3 tags.
8. **Lyrics & Subtitle Extractor**: Downloads synchronized YouTube subtitles and transcripts.
9. **Scheduled Download Timer**: Set automated downloads to trigger after a custom delay.
10. **Direct Apple Music Sync**: 1-click integration with macOS Apple Music library and Windows/Linux Music folders.

---

## 📱 Dedicated Apple & Mobile Sync Tab (AirSync & USB Type-C)

- **AirSync (WiFi / QR Code)**:
  - Generates a local QR code with direct IP link.
  - Scan with your iPhone Camera or Android device to instantly open the mobile-optimized player.
  - Download songs directly to your iPhone's **Files / Safari Downloads** and listen on the go.
- **iPhone USB Type-C Auto-Detection**:
  - Automatically queries Apple `usbmuxd` and macOS `system_profiler` / Windows USB enumerators.
  - Instantly detects connected iPhones and prompts 1-click sync into Apple Music playlists.
- **Custom Playlist Creation**:
  - Create custom playlists (e.g. *Gym Hits*, *Roadtrip 2026*) and sync selected songs directly into named Apple Music playlists.

- **Android on a cable**: choose the playlists to send, watch the progress, and only new songs are copied next time (needs `adb` and USB debugging).
- The phone page shows your playlists, and downloads each one as its own ZIP.

## 📚 Downloads & Library

- Songs are saved as `Singer - Song`, without "Official Music Video" and the like. English, Arabic or original names.
- The queue and scheduled downloads survive closing the app.
- A YouTube playlist link becomes a playlist in the app, in the same order.
- The same song from another video is recognised before it is downloaded again, with a button to download it anyway.
- The recommended quality matches what YouTube really has, instead of making bigger files that sound the same.
- Clean up the names of songs you already have, in the library or on the drive, in English or Arabic letters. You see every new name first, and can put the old ones back.
- Downloads sit in a panel beside every page, so you can keep picking songs while others come down. It opens and closes from the menu.
- Search finds songs and YouTube playlists; asking for a "playlist" opens the playlists first, and a playlist downloads whole or shows its songs to choose from.
- Search by voice on the download page: say the song's name, or let the app hear a song that is playing.
- Favourites, grouping by singer or mood, search in Arabic or English letters, and deleting or adding many songs at once.
- Repeated songs are found by listening to them. You choose what goes to the recycle bin, and playlists switch to the copy that stays.

## 🚗 Playlists & USB Flash Drive Sync

- Create any number of playlists, and add tracks in bulk or straight from the library and video pages.
- Sync several playlists at once: each gets its own folder and `.m3u` on the drive.
- Later syncs copy only what is new. Reordering or renaming a playlist renames files instead of copying them again.
- Songs removed from a playlist can be removed from the drive too, after a confirmation. Mazekty only ever deletes files it copied there itself.
- Songs that are already somewhere else on the drive are not copied twice, even under another name. The `.m3u` points to the old copy.
- See how many songs of your library are not on the drive yet, and copy them straight into one folder per mood after a review. Videos go to a folder of their own.
- See the used and free space on the drive, and sort the songs already on it into one folder per mood. Moods are suggested from the title, singer and beat, you review them first, and one click puts every song back.

---

## 💻 Installation & Platforms

###  macOS:
- Open `build/mac/Mazekty Installer.dmg`
- Drag **Mazekty** to your **Applications** folder.
- Run as a native macOS window!

### 🪟 Windows:
- Unzip `build/windows/Mazekty-Windows-Portable.zip`
- Double-click `start_windows.bat` to launch immediately.
- Optional: Use `installer_windows.iss` with Inno Setup to create a standard Windows setup `.exe`.

### 🐧 Linux:
- Extract `build/linux/Mazekty-Linux-Portable.tar.gz`
- Run `./install_linux.sh` to install desktop shortcut, or run `./start_linux.sh` directly.

---

## 🛠 Tech Stack
- **Backend**: Python 3, FastAPI, Uvicorn, yt-dlp, FFmpeg, Mutagen
- **Frontend**: Vanilla JS (ES6+), HTML5, Modern CSS Glassmorphism
- **Native Shells**: macOS `pywebview` / WebKit native cocoa window

---

## 📄 License
Released under the [MIT License](LICENSE).
