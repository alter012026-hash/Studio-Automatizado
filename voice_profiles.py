"""Neutral Piper voice treatment for Stickman Studio narration."""
from __future__ import annotations
import subprocess
from pathlib import Path

DEFAULT_MODEL = "pt_BR-faber-medium"
MODELS = ("pt_BR-faber-medium", "pt_BR-cadu-medium", "pt_BR-jeff-medium")
NEUTRAL = dict(model=DEFAULT_MODEL, length=1.0, noise=.667, noise_w=.8, formant=1.0, vibrato=0.0, eq="")

def profile_for(character: str | None) -> dict:
    return NEUTRAL

def polish(wav: Path, out: Path, profile: dict, ffmpeg: str | None, sample_rate: int) -> Path:
    """Aplica um tratamento leve de voz. Sem FFmpeg, devolve o áudio original."""
    if not ffmpeg:
        return wav
    f = profile["formant"]
    chain = [f"asetrate={round(sample_rate * f)}", f"aresample={sample_rate}", f"atempo={1 / f:.5f}"]
    chain += [
        "highpass=f=70", profile["eq"], "lowpass=f=7600",
        "aecho=0.85:0.9:19|41:0.07|0.045",
        "acompressor=threshold=-20dB:ratio=2.2:attack=8:release=180:makeup=2",
        "alimiter=limit=0.89",
    ]
    command = [ffmpeg, "-y", "-v", "error", "-i", str(wav), "-af",
               ",".join(part for part in chain if part), "-ar", str(sample_rate), str(out)]
    try:
        subprocess.run(command, check=True, capture_output=True, timeout=120)
    except (OSError, subprocess.SubprocessError):
        return wav
    return out if out.exists() else wav
