<div align="center">

# 🧬 EVE-Detect  
### AI-Powered Cancer Risk & Detection Platform

*Early detection, accessible intelligence, and real-world impact — built using deep learning and conversational AI.*

<br/>

[![Live Demo](https://img.shields.io/badge/Live-Demo-green.svg)](https://eve-detect.vercel.app/)
[![License: MIT](https://img.shields.io/badge/License-MIT-violet.svg)](LICENSE)
[![React](https://img.shields.io/badge/Frontend-React-blue.svg)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-teal.svg)](https://fastapi.tiangolo.com/)
[![HuggingFace](https://img.shields.io/badge/AI-HuggingFace-yellow.svg)](https://huggingface.co/)

<br/>

> **🌐 Live Application:** https://eve-detect.vercel.app/  

</div>

---

## 📌 The Problem

> *Late detection remains one of the biggest contributors to cancer mortality.*

Many individuals lack:
- Early-stage risk awareness  
- Accessible screening tools  
- Personalized guidance  

This results in:
- ❗ Delayed diagnosis  
- ❗ Reduced survival rates  
- ❗ Overburdened healthcare systems  

---

## ✨ What EVE-Detect Does

EVE-Detect is a **full-stack AI system** that combines:

- 🤖 Conversational risk assessment  
- 🧠 Deep learning–based image analysis  
- 📊 Actionable health insights  

It enables users to:
👉 Understand their cancer risk  
👉 Analyze medical images  
👉 Receive structured, guided recommendations  

---

## 🧠 Core Technical Highlights

### 🧬 CNN-Based Image Analysis
- Utilizes **Convolutional Neural Networks (CNNs)** for medical image classification  
- Designed for:
  - Breast cancer detection  
  - Cervical screening support  
  - Lung scan analysis  
- Handles feature extraction automatically from image data  
- Optimized for pattern recognition in complex biological structures  

---

### 🤖 EVE — AI Risk Assessment Assistant
- Built using **LLM (Gemma-2-9B-It via Hugging Face)**  
- Performs:
  - Symptom-based risk reasoning  
  - Lifestyle & genetic factor analysis  
- Includes:
  - Strict **oncology-only guardrails**  
  - Controlled response length (4–5 lines)  
  - Professional, empathetic tone  

---

### 🔗 Full-Stack Integration
- **Frontend:** React (interactive UI + chat interface)  
- **Backend:** FastAPI (API orchestration + inference routing)  
- **AI Layer:**  
  - LLM for reasoning  
  - CNN models for detection  

---

## 🏗️ System Architecture

```mermaid
graph TD

    subgraph L1["Frontend"]
        UI[User Interface]
        CHAT[AI Chat]
        IMG[Image Upload]
    end

    subgraph L2["Backend"]
        API[FastAPI Server]
        LOGIC[Processing Layer]
    end

    subgraph L3["AI Models"]
        LLM[Gemma LLM]
        CNN[CNN Models]
    end

    UI --> API
    CHAT --> LLM
    IMG --> CNN
    API --> LOGIC
    LOGIC --> LLM
    LOGIC --> CNN
```

---

## ⚙️ Full Project Setup

### 🔹 Prerequisites

- Node.js (v18+)  
- Python (3.9+)  
- Hugging Face Token  

---

### 🔹 Backend Setup

```bash
cd backend
python -m venv venv
```

Activate environment:

- Windows:
```bash
venv\Scripts\activate
```

- Mac/Linux:
```bash
source venv/bin/activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Create `.env`:

```
HF_TOKEN=your_token_here
```

Run server:

```bash
python main.py
```

📍 Runs at: http://localhost:8000  

---

### 🔹 Frontend Setup

```bash
npm install
npm run dev
```

📍 Runs at: http://localhost:5173  

---

## 📁 Project Structure

```
EVE-Detect/
├── frontend/        React UI & Chat Interface
├── backend/         FastAPI server & AI routing
├── models/          CNN-based detection models
├── utils/           Helper functions
├── docs/            Documentation
└── README.md
```

---

## 🔐 Collaboration & Git Rules

- 🚫 Never push `.env` or API tokens  
- 📦 Update backend deps:
```bash
pip freeze > requirements.txt
```
- 📁 `node_modules/` and `venv/` are ignored  

---

## ⚖️ Medical Disclaimer

> This platform is a **decision-support tool only** and does not replace professional medical advice, diagnosis, or treatment.

Always consult a qualified healthcare provider.

---

<div align="center">

---

### 💡 EVE-Detect  
*AI that assists — not replaces — critical healthcare decisions.*

</div>
