"""Exportação local de quadros JPEG em lotes."""
import shutil
import tempfile
import threading
import time
import uuid
from pathlib import Path
from local_media import executable, run_tool, save_input

jobs = {}
lock = threading.Lock()


def render_request(handler, action, job_id):
    if action == "start":
        with lock:
            for key, (folder, stamp) in list(jobs.items()):
                if time.monotonic() - stamp > 3600:
                    shutil.rmtree(folder, ignore_errors=True)
                    del jobs[key]
            if len(jobs) >= 4:
                raise ValueError("Há exportações locais em andamento.")
            job_id = uuid.uuid4().hex
            jobs[job_id] = (Path(tempfile.mkdtemp(prefix="estudio-quadros-")), time.monotonic())
        handler.send_json(200, {"id": job_id})
        return

    with lock:
        if job_id not in jobs:
            raise ValueError("A sessão de exportação expirou.")
        folder, _ = jobs[job_id]
        jobs[job_id] = (folder, time.monotonic())
    if action == "cancel":
        clean(job_id)
        handler.send_json(200, {"ok": True})
    elif action == "frames":
        part = folder / "batch"
        save_input(handler, part, 16 * 1024 * 1024)
        with (folder / "frames.mjpg").open("ab") as frames, part.open("rb") as chunk:
            shutil.copyfileobj(chunk, frames)
        part.unlink()
        handler.send_json(200, {"ok": True})
    elif action in {"mp4", "webm"}:
        try:
            encode(handler, folder, action)
        finally:
            clean(job_id)
    else:
        raise ValueError("Operação de exportação inválida.")


def clean(job_id):
    with lock:
        entry = jobs.pop(job_id, None)
    if entry:
        shutil.rmtree(entry[0], ignore_errors=True)


def encode(handler, folder, fmt):
    ffmpeg = executable("ffmpeg")
    if not ffmpeg:
        raise ValueError("FFmpeg indisponível.")
    fps = int(handler.headers.get("X-Frame-Rate", "24"))
    if fps not in {24, 30}:
        raise ValueError("Taxa de quadros inválida.")
    file = folder / ("animacao." + fmt)
    args = [ffmpeg, "-nostdin", "-v", "error", "-f", "mjpeg", "-framerate", str(fps),
            "-threads", "2", "-i", str(folder / "frames.mjpg")]
    if int(handler.headers.get("Content-Length", "0")):
        audio = folder / "mix.wav"
        save_input(handler, audio, 240 * 1024 * 1024)
        args += ["-f", "wav", "-i", str(audio), "-af", "alimiter=limit=0.95:level=false:latency=1"]
    if fmt == "mp4":
        args += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
                 "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart"]
    else:
        args += ["-c:v", "libvpx", "-deadline", "good", "-cpu-used", "4",
                 "-b:v", "2500k", "-pix_fmt", "yuv420p", "-c:a", "libopus"]
    run_tool(args + ["-threads", "2", str(file)], 1800)
    handler.send_response(200)
    handler.send_header("Content-Type", "video/" + fmt)
    handler.send_header("Content-Length", str(file.stat().st_size))
    handler.end_headers()
    with file.open("rb") as source:
        shutil.copyfileobj(source, handler.wfile)
