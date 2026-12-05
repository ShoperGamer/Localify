

<div align="center">

<p align="center">
  <img src="https://raw.githubusercontent.com/ShoperGamer/Localify/main/public/Localify.webp" alt="Localify Logo" width="100" height="100">
</p>

**แอปฟังเพลงออฟไลน์และสตูดิโอจัดการเนื้อเพลง (.LRC) สำหรับมือถือ**  
*Offline-First Mobile Music Player & Hybrid LRC Sync Studio*

![Svelte 5](https://img.shields.io/badge/Svelte_5-FF3E00?style=for-the-badge&logo=svelte&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS_v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Capacitor](https://img.shields.io/badge/Capacitor-119EFF?style=for-the-badge&logo=capacitor&logoColor=white)
![Dexie.js](https://img.shields.io/badge/Dexie.js-IndexedDB-4F46E5?style=for-the-badge)

[🇹🇭 ภาษาไทย](#-ภาษาไทย-thai) • [🇬🇧 English](#-english)

</div>

---

## 🇹🇭 ภาษาไทย (Thai)

### ✨ ภาพรวมของแอป (Overview)

**Localify** คือแอปพลิเคชันฟังเพลงแบบ **100% Local-First & Offline** ที่พัฒนาด้วย Capacitor, Vite, Svelte 5 (Runes), TypeScript, Tailwind CSS v4 และ Dexie.js ออกแบบมาสำหรับการใช้งานบนสมาร์ตโฟนโดยเน้นขนาดแอปที่เบา ประสิทธิภาพลื่นไหล ประหยัดหน่วยความจำ และเสถียรในระยะยาว


### 🚀 ฟีเจอร์หลัก (Key Features)

#### 🎧 1. ระบบฟังเพลงออฟไลน์เต็มรูปแบบ (100% Offline Music Player)
* **นำเข้าเพลงยืดหยุ่น:** รองรับการนำเข้าทั้งแบบรายไฟล์และยกโฟลเดอร์ (`.mp3`, `.flac`, `.m4a`, `.wav`, `.ogg` และไฟล์เนื้อเพลง `.lrc`)
* **ฐานข้อมูลในเครื่อง:** จัดเก็บข้อมูลเพลง เมทาดาต้า ปกอัลบั้ม เนื้อเพลง และสถิติการเล่นลงใน IndexedDB (`Dexie.js`) โดยตรง
* **ประสบการณ์ใช้งานระดับ Native:** รองรับระบบค้นหาเพลง, คิวเล่นเพลง (Queue Drawer), หน้าเล่นเพลงเต็มจอ (Now Playing Modal), มินิเพลเยอร์ และรองรับปุ่มย้อนกลับของสมาร์ตโฟนผ่าน `@capacitor/app`

#### 🎙️ 2. LRC Sync Studio (ระบบ DSP ไฮบริด 0 MB AI)
* **DSP Vocal Activity Detection:** วิเคราะห์คลื่นเสียงในเครื่องด้วย Web Audio API กรองย่านความถี่เสียงร้องมนุษย์ (`300Hz – 3.4kHz`) แบบออฟไลน์ 100% โดยไม่พึ่งพาโมเดล AI ขนาดใหญ่
* **Auto-Align & สแกนท่อนร้อง:** จับคู่เนื้อเพลงที่วางลงไปเข้ากับช่วงเวลาเสียงร้องที่ตรวจพบอัตโนมัติ หรือสแกนหาเฉพาะช่วงเวลาที่มีเสียงร้อง
* **1-Click AI Lyrics Prompt:** สร้างคำสั่ง Prompt สำเร็จรูปจากชื่อเพลงและศิลปินในคลิกเดียว เพื่อนำไปถาม AI ภายนอกให้ช่วยหาเนื้อเพลงภาษาไทยที่สะกดถูกต้อง แล้วนำกลับมาวางในแอปได้ทันที
* **Tap-to-Sync & ปรับเวลาละเอียด:** โหมดเคาะจังหวะตามเสียงเพลงจริง (รองรับการแตะหน้าจอ และปุ่ม `Spacebar` / `Enter` บนคีย์บอร์ด) พร้อมปุ่มปรับเวลาละเอียดทีละ `-0.2s` / `+0.2s` และปุ่มล้างเวลา
* **นำเข้าและส่งออก `.lrc`:** รองรับการนำเข้าไฟล์ `.lrc` จากเครื่อง และบันทึกหรือดาวน์โหลดเนื้อเพลงที่ซิงก์เสร็จแล้วออกเป็นไฟล์ `.lrc`

### 🛠️ สถาปัตยกรรมและเทคโนโลยีที่ใช้ (Tech Stack)

| หมวดหมู่ | เทคโนโลยี | รายละเอียดการใช้งาน |
|---|---|---|
| **Mobile Runtime** | Capacitor (`@capacitor/app`) | ห่อหุ้มเว็บแอปเป็นแอปมือถือและจัดการปุ่ม Back ของอุปกรณ์ |
| **Frontend & State** | Svelte 5 (Runes) + TypeScript | จัดการ UI และ Reactive State (`$state`, `$derived`, `$effect`) |
| **Build & Styling** | Vite + Tailwind CSS v4 | Bundler ความเร็วสูงและระบบจัดการสไตล์ยุคใหม่ |
| **Local Storage** | Dexie.js (IndexedDB) | จัดเก็บคลังเพลง ปกอัลบั้ม และเนื้อเพลงแบบออฟไลน์ในเครื่อง |
| **Audio Processing** | Web Audio API | ใช้ `AudioContext`, `OfflineAudioContext`, `BiquadFilterNode` วิเคราะห์ย่านเสียงร้อง |

### 📂 โครงสร้างโปรเจกต์ (Project Structure)

```text
Localify/
├── public/
│   └── Localify.webp                   # โลโก้แอปและไอคอน
├── src/
│   ├── lib/
│   │   ├── components/
│   │   │   ├── BrandLogo.svelte        # คอมโพเนนต์โลโก้แอป
│   │   │   ├── ConfirmDeleteModal.svelte
│   │   │   ├── Icons.svelte
│   │   │   ├── LibraryView.svelte
│   │   │   ├── LrcMakerModal.svelte    # สตูดิโอจัดการและซิงก์เนื้อเพลง (.LRC)
│   │   │   ├── MetadataEditorModal.svelte
│   │   │   ├── MiniPlayer.svelte
│   │   │   ├── NowPlayingModal.svelte
│   │   │   └── QueueDrawer.svelte
│   │   ├── services/
│   │   │   └── autoLyricsGenerator.ts  # ระบบ DSP ตรวจจับเสียงร้องและ Auto-Align
│   │   ├── stores/
│   │   │   ├── libraryStore.svelte.ts  # จัดการคลังเพลงและ IndexedDB
│   │   │   └── playerStore.svelte.ts   # จัดการสถานะการเล่นเพลงและคิว
│   │   └── types/
│   │       └── music.ts
│   ├── App.svelte
│   └── main.ts
├── index.html
├── package.json
└── vite.config.ts
```

### ⚡ การติดตั้งและใช้งานสำหรับนักพัฒนา (Getting Started)

```bash
# 1. ติดตั้งแพ็กเกจทั้งหมด
npm install

# 2. รันโหมดพัฒนาเพื่อทดสอบการทำงาน
npm run dev

# 3. สร้างไฟล์ Production Build และซิงก์กับ Capacitor
npm run build
npx cap sync

# 4. เปิดโปรเจกต์เพื่อรันบนแพลตฟอร์มมือถือ
npx cap open android
# หรือสำหรับ iOS
npx cap open ios
```

----------

## 🇬🇧 English

### ✨ Overview

**Localify** is a **100% Local-First & Offline** mobile music player built with Capacitor, Vite, Svelte 5 (Runes), TypeScript, Tailwind CSS v4, and Dexie.js. It is engineered specifically for mobile devices with a lightweight footprint, smooth runtime performance, low memory overhead, and dependable offline operation.

### 🚀 Key Features

#### 🎧 1. 100% Offline Local Music Library

-   **Flexible Audio Import:** Import individual audio tracks or entire folders, supporting `.mp3`, `.flac`, `.m4a`, `.wav`, `.ogg`, and `.lrc` lyrics files.
    
-   **Local Persistence:** Store tracks, metadata, cover art, lyrics, and playback statistics directly in IndexedDB (`Dexie.js`).
    
-   **Native-Like Mobile UX:** Includes instant search, playback queue drawer, full-screen Now Playing modal, mini player, and hardware back-button handling via `@capacitor/app`.
    

#### 🎙️ 2. LRC Sync Studio (0 MB AI Hybrid DSP)

-   **DSP Vocal Activity Detection:** Analyzes audio locally via the Web Audio API using a `300Hz – 3.4kHz` bandpass filter with zero large AI models.
    
-   **Auto-Align & Vocal Segment Scan:** Automatically maps plain lyrics onto detected vocal segments or scans vocal timestamps across the track.
    
-   **One-Click External AI Lyrics Prompt:** Generates a copy-ready prompt from the track title and artist so users can fetch accurate lyrics from an external AI assistant and paste them back into the app.
    
-   **Tap-to-Sync & Fine Time Adjustment:** Stamp timestamps in real time on touchscreens (or via `Spacebar` / `Enter` during desktop testing), fine-tune with `-0.2s` / `+0.2s` buttons, or clear timestamps as needed.
    
-   **`.lrc` Import & Export:** Import existing `.lrc` files from device storage and save or download synced `.lrc` lyrics.
    


### 📂 Project Structure

```text
Localify/
├── public/
│   └── Localify.webp                      # App logo and icon asset
├── src/
│   ├── lib/
│   │   ├── components/
│   │   │   ├── BrandLogo.svelte        # Reusable brand logo component
│   │   │   ├── ConfirmDeleteModal.svelte
│   │   │   ├── Icons.svelte
│   │   │   ├── LibraryView.svelte
│   │   │   ├── LrcMakerModal.svelte    # LRC lyrics & timing studio
│   │   │   ├── MetadataEditorModal.svelte
│   │   │   ├── MiniPlayer.svelte
│   │   │   ├── NowPlayingModal.svelte
│   │   │   └── QueueDrawer.svelte
│   │   ├── services/
│   │   │   └── autoLyricsGenerator.ts  # DSP vocal detection & Auto-Align
│   │   ├── stores/
│   │   │   ├── libraryStore.svelte.ts  # Library & IndexedDB store
│   │   │   └── playerStore.svelte.ts   # Playback & queue store
│   │   └── types/
│   │       └── music.ts
│   ├── App.svelte
│   └── main.ts
├── index.html
├── package.json
└── vite.config.ts
```

### ⚡ Getting Started (Mobile App Workflow)

```bash
# 1. Install project dependencies
npm install

# 2. Start the development server
npm run dev

# 3. Build the production bundle and sync with Capacitor
npm run build
npx cap sync

# 4. Launch the native mobile project
npx cap open android
# or for iOS
npx cap open ios
```