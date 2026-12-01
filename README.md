# VoxAI — AI Conversation Pipeline

A locally powered AI conversation assistant that streams real-time responses, generates voice output, and lets users interact with AI through text and speech.

## Features

- **Streaming AI responses** — responses appear as they are generated.
- **Local LLM integration** — powered by Ollama and Llama 3.2 (1B).
- **Text-to-speech** — converts AI responses into speech using Edge-TTS.
- **Sentence highlighting** — highlights the current sentence while audio is playing.
- **Response summarization** — generates shorter versions of AI responses.
- **Regenerate responses** — generates a fresh answer to the same question.
- **Copy responses and summaries** — copies content to the clipboard.
- **Conversation management** — create, search, open, clear, and delete chats.
- **Persistent history** — saves conversations locally in the browser.
- **Response length control** — concise, balanced, or detailed answers.

## Tech Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Python, FastAPI |
| AI Model | Ollama, Llama 3.2 1B |
| Text-to-Speech | Edge-TTS |
| Communication | HTTP, Streaming, SSE-style events |
| Storage | Browser LocalStorage |

## Architecture

```text
User
  │
  ▼
React + TypeScript Frontend
  │
  ▼
FastAPI Backend
  │
  ├── Chat Streaming ──► Ollama (Llama 3.2 1B)
  │
  ├── Summarization ──► Local LLM
  │
  └── Text-to-Speech ──► Edge-TTS
                              │
                              ▼
                         Audio Playback
```

## Requirements

- Python 3.13
- Node.js and npm
- Ollama
- Internet connection for Edge-TTS voice generation

## Setup

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd ai-conversation-pipeline
```

### 2. Download the AI model

Install Ollama and run:

```bash
ollama pull llama3.2:1b
```

### 3. Start the backend

```bash
cd backend
python -m venv .venv
```

Activate the environment.

**Windows PowerShell:**

```powershell
.\.venv\Scripts\Activate.ps1
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Start the backend:

```bash
python -m uvicorn app.main:app --reload --port 8000
```

Backend API:

`http://127.0.0.1:8000`

API documentation:

`http://127.0.0.1:8000/docs`

### 4. Start the frontend

Open a new terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local frontend:

`http://localhost:5173`

## How It Works

1. The user enters a message in the VoxAI chat interface.
2. The React frontend sends the request to the FastAPI backend.
3. The backend communicates with Ollama running the local Llama model.
4. The AI response streams back to the frontend.
5. The user can summarize, copy, regenerate, or listen to the response.
6. Edge-TTS generates speech audio, which plays in the browser.
7. Sentence highlighting follows the speech playback.
8. Conversation history is saved in browser LocalStorage.

## Project Structure

```text
ai-conversation-pipeline/
├── frontend/
│   ├── src/
│   ├── public/
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   └── services/
│   │ ├── llm_service.py
│   │ └── tts_service.py
│   └── requirements.txt
└── README.md
```

## Privacy

AI chat inference is performed locally through Ollama. Conversation history is stored in the browser's LocalStorage. Voice generation uses Edge-TTS and requires an internet connection.

## Project Purpose

Built as a hands-on AI application to learn and implement LLM integration, streaming responses, backend API development, text-to-speech, and interactive frontend features.