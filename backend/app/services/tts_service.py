
import os
import tempfile

import edge_tts


VOICE = "en-US-AriaNeural"


async def generate_speech(text: str) -> bytes:
    """
    Convert text into speech and return MP3 audio bytes.
    """

    temp_path = None

    try:
        with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as temp:
            temp_path = temp.name

        communicate = edge_tts.Communicate(text, VOICE)
        await communicate.save(temp_path)

        with open(temp_path, "rb") as audio_file:
            return audio_file.read()

    finally:
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)
