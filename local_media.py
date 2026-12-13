"""Conversão local e sincronização fonética do Estúdio de Animação."""
import json
import math
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
def executable(name):
    bundled = ROOT / "tools" / (name + ".exe")
    return str(bundled) if os.name == "nt" and bundled.is_file() else shutil.which(name)


def capabilities():
    ffmpeg = bool(executable("ffmpeg"))
    return {"videoMp4": ffmpeg, "phonetic": ffmpeg and bool(executable("rhubarb"))}


def run_tool(command, timeout):
    try:
        subprocess.run(command, check=True, capture_output=True, timeout=timeout)
    except (OSError, subprocess.SubprocessError) as error:
        raise ValueError("O processamento falhou. Confira o arquivo enviado e a instalação das ferramentas locais.") from error


def save_input(handler, destination, max_size):
    length = int(handler.headers.get("Content-Length", "0"))
    if not 0 < length <= max_size:
        handler.close_connection = True
        raise ValueError("Arquivo vazio ou acima do limite desta operação.")
    with destination.open("wb") as target:
        while length:
            part = handler.rfile.read(min(length, 1024 * 1024))
            if not part:
                raise ValueError("O envio do arquivo foi interrompido.")
            target.write(part)
            length -= len(part)


def phonetic_cues(handler):
    rhubarb, ffmpeg = executable("rhubarb"), executable("ffmpeg")
    if not rhubarb or not ffmpeg:
        handler.close_connection = True
        handler.send_json(501, {"error": "Sincronia fonética precisa de Rhubarb e FFmpeg. A animação por volume continua disponível."})
        return
    with tempfile.TemporaryDirectory() as tmp:
        source, audio, cues = (Path(tmp) / name for name in ("voice", "voice.wav", "mouth.json"))
        save_input(handler, source, 35 * 1024 * 1024)
        with source.open("rb") as voice:
            header = voice.read(12)
        if header.startswith(b"RIFF") and header[8:] == b"WAVE":
            demux = "wav"
        elif header.startswith(b"OggS"):
            demux = "ogg"
        elif header[4:8] == b"ftyp":
            demux = "mov"
        elif header.startswith(b"\x1a\x45\xdf\xa3"):
            demux = "matroska"
        elif header.startswith(b"ID3") or (len(header) >= 2 and header[0] == 255 and header[1] & 224 == 224):
            demux = "mp3"
        else:
            raise ValueError("Para sincronia fonética, use WAV, MP3, OGG, M4A ou WebM.")
        run_tool([ffmpeg, "-nostdin", "-v", "error", "-protocol_whitelist", "file", "-f", demux,
                  "-threads", "2", "-i", str(source), "-vn", "-map", "0:a:0",
                  "-ar", "16000", "-ac", "1", "-t", "120", str(audio)], 90)
        run_tool([rhubarb, "--recognizer", "phonetic", "--exportFormat", "json",
                  "--threads", "1", "--output", str(cues), str(audio)], 180)
        mouth_cues = json.loads(cues.read_text(encoding="utf-8"))["mouthCues"]
    result = []
    for cue in mouth_cues:
        start, end, pose = cue["start"], cue["end"], cue["value"]
        if math.isfinite(start) and math.isfinite(end) and 0 <= start < end and pose in "ABCDEFGHX":
            result.append([start, end, pose])
    handler.send_json(200, {"cues": result})


def convert_mp4(handler):
    ffmpeg = executable("ffmpeg")
    if not ffmpeg:
        handler.close_connection = True
        handler.send_json(501, {"error": "Instale o FFmpeg com libx264 para converter em MP4."})
        return
    with tempfile.TemporaryDirectory() as tmp:
        source, output = Path(tmp) / "in.webm", Path(tmp) / "out.mp4"
        save_input(handler, source, 500 * 1024 * 1024)
        with source.open("rb") as video:
            if video.read(4) != b"\x1a\x45\xdf\xa3":
                raise ValueError("Selecione um vídeo WebM válido.")
        run_tool([ffmpeg, "-nostdin", "-v", "error", "-protocol_whitelist", "file",
                  "-f", "matroska", "-threads", "2", "-i", str(source),
                  "-map", "0:v:0", "-map", "0:a:0?", "-filter_threads", "1",
                  "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2,setsar=1",
                  "-c:v", "libx264", "-threads", "2", "-preset", "veryfast", "-crf", "21",
                  "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k",
                  "-movflags", "+faststart", str(output)], 600)
        handler.send_response(200)
        handler.send_header("Content-Type", "video/mp4")
        handler.send_header("Content-Length", str(output.stat().st_size))
        handler.end_headers()
        with output.open("rb") as video:
            shutil.copyfileobj(video, handler.wfile)
