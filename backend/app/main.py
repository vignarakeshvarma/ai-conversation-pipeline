
import json

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, Response
from pydantic import BaseModel, Field

from app.services.llm_service import stream_chat
from app.services.tts_service import generate_speech

app = FastAPI(title="AI Conversation Pipeline")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class ChatRequest(BaseModel):
    message: str
    response_length: str = "balanced"

class TTSRequest(BaseModel):
    text: str = Field(min_length=1, max_length=5000)

class SummaryRequest(BaseModel):
    text: str = Field(min_length=1, max_length=5000)

RESPONSE_INSTRUCTIONS = {
    "concise": "Give a concise answer. Keep it short and direct, focusing only on the key information.",
    "balanced": "Give a balanced answer with clear explanations and useful details. Avoid unnecessary repetition.",
    "detailed": "Give a detailed answer with thorough explanations, examples, and step-by-step guidance when useful.",
}

@app.get("/")
def home():
    return {"message": "AI Conversation Pipeline API is running"}

@app.post("/api/chat/stream")
def chat_stream(request: ChatRequest):
    instruction = RESPONSE_INSTRUCTIONS.get(
        request.response_length,
        RESPONSE_INSTRUCTIONS["balanced"],
    )

    prompt = f"{instruction}\n\nUser message:\n{request.message}"

    def generate():
        for token in stream_chat(prompt):
            yield f"data: {json.dumps(token)}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(generate(), media_type="text/event-stream")

@app.post("/api/summarize")
def summarize_response(request: SummaryRequest):
    prompt = (
        "Summarize the following AI response into a shorter, easy-to-understand "
        "version. Preserve the important facts, key points, and meaning. "
        "Use simple language and bullet points when helpful. "
        "Do not add information that is not present in the original response.\n\n"
        f"Response to summarize:\n{request.text}"
    )

    try:
        summary = "".join(stream_chat(prompt)).strip()

        if not summary:
            raise HTTPException(
                status_code=502,
                detail="The AI returned an empty summary.",
            )

        return {"summary": summary}

    except HTTPException:
        raise

    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Summary generation failed: {str(exc)}",
        ) from exc

@app.post("/api/tts")
async def text_to_speech(request: TTSRequest):
    try:
        audio_bytes = await generate_speech(request.text)
        return Response(
            content=audio_bytes,
            media_type="audio/mpeg",
            headers={"Content-Disposition": "inline; filename=speech.mp3"},
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Text-to-speech generation failed: {str(exc)}",
        ) from exc
