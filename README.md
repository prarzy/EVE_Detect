# EVE-Detect: AI-Powered Cancer Risk & Detection Platform

EVE-Detect is a full-stack application designed to empower women’s health through early cancer detection support. It features an AI-powered Risk Assessment Assistant (EVE) and specialized image analysis modules for Breast, Cervical, and Lung cancer.

---

## 🚀 Full Project Setup

Follow these steps in order to get the project running on your local machine.

### 1. Prerequisites
* **Node.js** (v18+) & **Python** (3.9+)
* **Hugging Face Token**: 
    * Create a free account at [huggingface.co](https://huggingface.co/).
    * Go to **Settings > Tokens > New Token**.
    * Select **Fine-grained**, name it `EVE-Project`, and under "Inference" check **"Make calls to inference providers"**.

---

### 2. Backend & AI Configuration
Open your terminal in the `backend/` folder:

1. **Navigate:** `cd backend`
2. **Create and activate virtual environment:**
   * Windows: `python -m venv venv` and then `venv\Scripts\activate`
   * Mac/Linux: `python -m venv venv` and then `source venv/bin/activate`
3. **Install Python dependencies:**
   * `pip install -r requirements.txt`
4. **Set up Environment Variables:**
   * Create a file named `.env` in the `backend/` folder.
   * Inside the file, add: `HF_TOKEN=your_token_here_starting_with_hf_`
5. **Start the FastAPI server:**
   * `python main.py`

*Backend runs at: http://localhost:8000*

---

### 3. Frontend Configuration
Open a new terminal window in the root folder:

1. **Install Node packages:**
   * `npm install`
2. **Start the React development server:**
   * `npm run dev`

*Frontend runs at: http://localhost:5173*

---

## 🤖 EVE AI Assistant Logic



* **Specialization**: Strictly restricted to Oncology, lifestyle risks, and genetic markers.
* **Tone**: Empathetically professional and concise (strictly 4-5 lines).
* **Topic Guardrails**: Automatically refuses non-medical or off-topic queries.
* **Model**: Utilizes `google/gemma-2-9b-it` for high-accuracy medical reasoning.

---

## 📁 Collaboration & Git Rules



* **Security**: The `.env` file is ignored. **NEVER** push your `HF_TOKEN` to GitHub.
* **Dependencies**: 
    * **Backend**: If you install a new library, run `pip freeze > requirements.txt`.
* **Node Modules & Venv**: These folders are huge and are excluded from Git. Always run the install commands above after pulling new code.

---

## ⚖️ Medical Disclaimer
**IMPORTANT:** This platform is a decision-support tool only. It is not intended to replace professional medical advice, diagnosis, or treatment. Always consult with a qualified healthcare provider for medical concerns.