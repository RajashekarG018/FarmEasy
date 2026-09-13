<div align="center">

# 🍅 FarmEasy 2.0

**AI-powered tomato crop disease detection for smallholder farmers.**  
Scan a leaf → get instant diagnosis → act fast.

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Expo SDK](https://img.shields.io/badge/Expo-SDK%2053-black.svg?logo=expo)](https://expo.dev)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-green.svg?logo=fastapi)](https://fastapi.tiangolo.com)
[![Supabase](https://img.shields.io/badge/Supabase-Auth%20%2B%20DB-3ECF8E.svg?logo=supabase)](https://supabase.io)

</div>

---

## 📱 What is FarmEasy?

FarmEasy is a mobile application (React Native + Expo) that lets a farmer take a photo of a tomato leaf and receive an instant AI-driven disease diagnosis with actionable treatment guidance — no internet agronomist required.

**Current Version (v1.0 — Tomato Only)**
- 📸 **Scan** — take a photo or pick one from your gallery (no forced cropping)
- 🔬 **Diagnose** — the on-premise FastAPI ML service classifies the leaf disease
- 📋 **Act** — get a clear action plan and treatment guidance on-screen
- 🔐 **Secure** — Supabase Auth + row-level security; all analysis history saved per user

---

## 🏗️ Architecture

```
┌─────────────────────────────────────┐
│  Mobile App  (Expo / React Native)  │
│  mobile/                            │
└──────────────┬──────────────────────┘
               │ REST (multipart/form-data)
               ▼
┌─────────────────────────────────────┐
│  ML Service  (FastAPI + PyTorch)    │
│  ml-service/                        │
│  • /predict/tomato                  │
│  • TorchScript model inference      │
└──────────────┬──────────────────────┘
               │ PostgreSQL / Auth / Storage
               ▼
┌─────────────────────────────────────┐
│  Supabase (Auth · DB · Storage)     │
└─────────────────────────────────────┘
```

---

## 🚀 Getting Started

### Prerequisites

| Tool | Version |
|------|---------|
| Node.js | ≥ 20 |
| Python | 3.11 – 3.13 |
| Expo Go | Latest (iOS / Android) |

---

### 1. Clone the repository

```bash
git clone https://github.com/<your-username>/FarmEasy2.0.git
cd FarmEasy2.0
```

### 2. ML Service

```bash
cd ml-service

# Create and activate virtual environment
python -m venv venv
# Windows
venv\Scripts\activate
# macOS / Linux
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Copy the env template and fill in your values
cp .env.example .env

# Start the server
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

> ⚠️ **Models not included.** Place your trained TorchScript model at  
> `ml-service/models/tomato/tomato_model.pt` and class map at  
> `ml-service/models/tomato/tomato_classes.json`.

### 3. Mobile App

```bash
cd mobile

# Install dependencies
npm install

# Copy the env template and fill in your values
cp .env.example .env

# Start Expo
npm run start
```

Scan the QR code with Expo Go on your phone.  
Make sure `EXPO_PUBLIC_ML_SERVICE_URL` points to your machine's LAN IP (not `localhost`).

---

## 🌿 Supported Diseases (v1.0)

| Class | Common Name |
|-------|-------------|
| `tomato_bacterial_spot` | Bacterial Spot |
| `tomato_early_blight` | Early Blight |
| `tomato_late_blight` | Late Blight |
| `tomato_leaf_mold` | Leaf Mold |
| `tomato_septoria_leaf_spot` | Septoria Leaf Spot |
| `tomato_spider_mites` | Spider Mites (Two-Spotted) |
| `tomato_healthy` | Healthy Leaf ✅ |

---

## 📁 Project Structure

```
FarmEasy2.0/
├── mobile/                  # Expo React Native app
│   ├── app/                 # Expo Router screens
│   │   ├── (tabs)/          # Home, History, Profile tabs
│   │   └── crop-check.tsx   # Scan & results screen
│   ├── components/          # Reusable UI components
│   ├── constants/           # Theme, colors, config
│   ├── contexts/            # Auth context
│   ├── hooks/               # Custom hooks
│   └── lib/                 # Supabase client
│
├── ml-service/              # FastAPI inference server
│   ├── app/
│   │   ├── api/             # Route handlers
│   │   ├── services/        # Inference logic
│   │   ├── schemas/         # Pydantic models
│   │   └── config.py        # Settings
│   ├── models/              # ⚠️ Not in git — add your own
│   └── tests/               # Pytest test suite
│
└── supabase/                # SQL migrations
    ├── 001_initial_schema.sql
    └── 002_restrict_crop_names.sql
```

---

## 🧪 Running Tests

```bash
# ML Service
cd ml-service
venv\Scripts\activate   # or source venv/bin/activate
pytest tests/ -v

# Mobile TypeScript check
cd mobile
npx tsc --noEmit
```

---

## 🔐 Environment Variables

### `mobile/.env`  (copy from `.env.example`)

| Variable | Description |
|----------|-------------|
| `EXPO_PUBLIC_SUPABASE_URL` | Your Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase anonymous public key |
| `EXPO_PUBLIC_ML_SERVICE_URL` | Full URL to the FastAPI service (e.g. `http://192.168.x.x:8000`) |

### `ml-service/.env`  (copy from `.env.example`)

| Variable | Description |
|----------|-------------|
| `SUPABASE_JWT_SECRET` | Used to verify user JWTs (optional for local dev) |
| `MAX_UPLOAD_MB` | Maximum image upload size in MB (default: 5) |

---

## 🗺️ Roadmap

### v1.1 — Multi-Crop Support
- Add **Paddy / Rice** disease detection (model training in progress)
- Add **Chilli / Pepper** disease detection
- Leaf-Guard validation layer — reject non-leaf images before inference
- Per-crop onboarding and tips

### v1.2 — Disease-Based Shop Filtering
- Integrated marketplace showing **local agrochemical shops** that stock the treatment for the detected disease
- Filter by pincode / taluk / district
- Distance-based sorting using device GPS
- Direct call / WhatsApp link to the shop

### v1.3 — Voice Assistant with Regional Language Support
- Speak your query, get results read back in your language
- Initial language targets: **Kannada, Telugu, Tamil, Hindi**
- Uses **on-device speech recognition** (Expo Speech / Whisper) + **TTS** (Google Cloud TTS / eSpeak)
- Summarises the diagnosis in simple regional-language sentences
- Future: voice-guided step-by-step treatment instructions

### v2.0 — Precision Farming Suite
- Satellite-based crop health maps (NDVI integration)
- Weather-aware disease risk forecasting
- Community forum for farmers (peer advice)
- Offline-capable model inference (TFLite / CoreML export)

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Commit your changes: `git commit -m 'feat: add my feature'`
4. Push: `git push origin feature/my-feature`
5. Open a Pull Request

Please follow [Conventional Commits](https://www.conventionalcommits.org/) for commit messages.

---

## 📜 License

MIT © 2024 FarmEasy Contributors
