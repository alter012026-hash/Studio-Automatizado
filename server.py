"""Servidor local do Estúdio de Animação."""
from __future__ import annotations
import json
from importlib.util import find_spec
import mimetypes
import tempfile
import threading
import wave
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from frame_render import render_request
from local_media import capabilities, convert_mp4, executable, phonetic_cues
from voice_profiles import DEFAULT_MODEL, MODELS, polish, profile_for

ROOT = Path(__file__).resolve().parent
MODEL_DIR = ROOT / "models"
ALLOWED_VOICES = set(MODELS)
LOADED = {}
VOICE_LOCK = threading.Lock()


class AppHandler(BaseHTTPRequestHandler):
    server_version = "EstudioAnimacao/1.0"

    def log_message(self, fmt, *args):
        print(f"[{self.log_date_time_string()}] {fmt % args}")

    def do_GET(self):
        if self.path == "/api/local-media":
            self.send_json(200, capabilities()); return
        if self.path == "/api/health":
            model = MODEL_DIR / "pt_BR-faber-medium.onnx"
            self.send_json(200, {"ok": True, "voiceReady": model.is_file() and model.with_suffix(model.suffix + ".json").is_file() and find_spec("piper") is not None})
            return
        requested = self.path.split("?", 1)[0]
        if requested == "/": requested = "/index.html"
        path = (ROOT / requested.lstrip("/")).resolve()
        if ROOT not in path.parents and path != ROOT:
            self.send_json(403, {"error": "Acesso negado."}); return
        if not path.is_file():
            self.send_json(404, {"error": "Arquivo não encontrado."}); return
        body = path.read_bytes()
        mime = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        self.send_response(200); self.send_header("Content-Type", mime); self.send_header("Content-Length", str(len(body))); self.send_header("X-Content-Type-Options", "nosniff"); self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(body)

    def do_POST(self):
        endpoint = urlsplit(self.path)
        if endpoint.path.startswith("/api/render/"):
            action, _, job_id = endpoint.path.removeprefix("/api/render/").partition("/")
            try:
                render_request(self, action, job_id)
            except (OSError, ValueError) as error:
                self.close_connection = True
                self.send_json(422, {"error": str(error)})
            return
        if endpoint.path in {"/api/phonetic", "/api/convert-mp4"}:
            try:
                if endpoint.path == "/api/phonetic":
                    phonetic_cues(self)
                else:
                    convert_mp4(self)
            except (OSError, ValueError, KeyError) as error:
                self.close_connection = True
                self.send_json(422, {"error": str(error)})
            return
        if self.path == "/api/finalize": self.finalize_video(); return
        if endpoint.path in {"/api/cartesia/voices", "/api/cartesia/tts"}:
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 1_000_000: raise ValueError("Pedido inválido ou muito grande.")
                data = json.loads(self.rfile.read(length))
                if endpoint.path.endswith("/voices"):
                    self.cartesia_voices(data)
                else:
                    self.cartesia_tts(data)
            except ValueError as exc: self.send_json(400, {"error": str(exc)})
            except Exception as exc: self.send_json(502, {"error": f"Falha na Cartesia: {exc}"})
            return
        if endpoint.path == "/api/groq/script":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 100_000: raise ValueError("Pedido inválido ou muito grande.")
                data = json.loads(self.rfile.read(length))
                self.groq_script(data)
            except ValueError as exc: self.send_json(400, {"error": str(exc)})
            except Exception as exc: self.send_json(502, {"error": f"Falha no Groq Cloud: {exc}"})
            return
        if endpoint.path != "/api/narrate":
            self.send_json(404, {"error": "Rota não encontrada."}); return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 1_000_000: raise ValueError("Pedido inválido ou muito grande.")
            data = json.loads(self.rfile.read(length))
            self.generate_voice(data)
        except ValueError as exc: self.send_json(400, {"error": str(exc)})
        except Exception as exc: self.send_json(500, {"error": f"Erro local: {exc}"})

    def finalize_video(self):
        import subprocess
        ffmpeg = executable("ffmpeg")
        if not ffmpeg: self.send_json(501, {"error": "ffmpeg não instalado."}); return
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 1_500_000_000: self.send_json(400, {"error": "Arquivo inválido."}); return
        with tempfile.TemporaryDirectory() as tmp:
            src, dst = Path(tmp) / "in.webm", Path(tmp) / "out.webm"
            with open(src, "wb") as fh:
                left = length
                while left > 0:
                    chunk = self.rfile.read(min(1 << 20, left))
                    if not chunk: break
                    fh.write(chunk); left -= len(chunk)
            try: subprocess.run([ffmpeg, "-y", "-v", "error", "-i", str(src), "-c", "copy", str(dst)], check=True, timeout=600)
            except Exception as err: self.send_json(500, {"error": f"Falha ao finalizar: {err}"}); return
            data = dst.read_bytes()
        self.send_response(200); self.send_header("Content-Type", "video/webm"); self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)

    def generate_voice(self, data):
        text = str(data.get("text", "")).strip()
        character = str(data.get("character") or "") or None
        profile = profile_for(character)
        voice = str(data.get("voice") or profile["model"])
        try: rate = max(0.75, min(1.25, float(data.get("rate", 1))))
        except (TypeError, ValueError): rate = 1.0
        if voice not in ALLOWED_VOICES: self.send_json(400, {"error": "Voz não disponível."}); return
        if not text: self.send_json(400, {"error": "Não há texto para narrar."}); return
        if len(text) > 15000: self.send_json(400, {"error": "A narração pode ter até 15.000 caracteres por vez."}); return
        if not (MODEL_DIR / f"{voice}.onnx").exists(): voice = DEFAULT_MODEL  # modelo do personagem ausente: usa o Faber com o timbre dele
        model = MODEL_DIR / f"{voice}.onnx"
        if not model.exists(): self.send_json(503, {"error": "A voz neural opcional não está configurada. Use Enviar fala para importar MP3 ou WAV, ou execute configurar_windows.bat para tentar instalar o Piper."}); return
        try:
            from piper import PiperVoice, SynthesisConfig
        except ImportError:
            self.send_json(503, {"error": "Piper indisponível. Use Enviar fala para importar MP3 ou WAV, ou execute configurar_windows.bat para tentar instalar a voz neural."}); return
        raw = Path(tempfile.NamedTemporaryFile(suffix=".wav", delete=False).name)
        final = raw.with_name(raw.stem + "-final.wav")
        try:
            with VOICE_LOCK:
                if voice not in LOADED: LOADED[voice] = PiperVoice.load(str(model))  # mantém carregada: trocar de personagem não recarrega
                voice_model = LOADED[voice]
                config = SynthesisConfig(length_scale=profile["length"] / rate, noise_scale=profile["noise"], noise_w_scale=profile["noise_w"])
                with wave.open(str(raw), "wb") as wav_file: voice_model.synthesize_wav(text, wav_file, syn_config=config)
                sample_rate = voice_model.config.sample_rate
            wav = polish(raw, final, profile, executable("ffmpeg"), sample_rate).read_bytes()
            self.send_response(200); self.send_header("Content-Type", "audio/wav"); self.send_header("Content-Length", str(len(wav))); self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(wav)
        finally:
            for path in (raw, final):
                try: path.unlink(missing_ok=True)
                except OSError: pass

    def cartesia_request(self, path, api_key, payload=None):
        url = "https://api.cartesia.ai" + path
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Cartesia-Version": "2026-08-14",
            "Accept": "application/json" if payload is None else "audio/wav",
        }
        body = None
        if payload is not None:
            headers["Content-Type"] = "application/json"
            body = json.dumps(payload).encode("utf-8")
        request = urllib.request.Request(url, data=body, headers=headers, method="GET" if body is None else "POST")
        try:
            with urllib.request.urlopen(request, timeout=180 if body else 45) as response:
                return response.read(), response.headers.get_content_type()
        except urllib.error.HTTPError as error:
            detail = error.read(4000).decode("utf-8", "replace")
            try:
                parsed = json.loads(detail)
                detail = parsed.get("message") or parsed.get("error") or detail
            except (ValueError, AttributeError):
                pass
            raise ValueError(f"Cartesia respondeu HTTP {error.code}: {detail[:500]}") from None
        except urllib.error.URLError as error:
            raise ValueError(f"Não foi possível conectar à Cartesia: {error.reason}") from None

    def cartesia_voices(self, data):
        api_key = str(data.get("apiKey") or "").strip()
        language = str(data.get("language") or "pt").strip()[:12]
        if not api_key: self.send_json(400, {"error": "Informe a chave de API Cartesia."}); return
        query = urllib.parse.urlencode({"limit": 100, "language": language})
        raw, _ = self.cartesia_request("/voices?" + query, api_key)
        result = json.loads(raw)
        voices = result if isinstance(result, list) else result.get("data", result.get("voices", []))
        clean = [{"id": voice.get("id"), "name": voice.get("name") or voice.get("id"), "description": voice.get("description", "")}
                 for voice in voices if isinstance(voice, dict) and voice.get("id")]
        self.send_json(200, {"voices": clean})

    def cartesia_tts(self, data):
        api_key = str(data.get("apiKey") or "").strip()
        text = str(data.get("text") or "").strip()
        voice_id = str(data.get("voiceId") or "").strip()
        model_id = str(data.get("modelId") or "sonic-3.6").strip()
        language = str(data.get("language") or "pt").strip()[:12]
        if not api_key: self.send_json(400, {"error": "Informe a chave de API Cartesia."}); return
        if not text: self.send_json(400, {"error": "Não há texto para narrar."}); return
        if len(text) > 15000: self.send_json(400, {"error": "A narração pode ter até 15.000 caracteres por vez."}); return
        if not voice_id: self.send_json(400, {"error": "Busque e selecione uma voz Cartesia."}); return
        if model_id not in {"sonic-3.6", "sonic-3.5", "sonic-3", "sonic-latest"}: self.send_json(400, {"error": "Modelo Cartesia inválido."}); return
        try: speed = max(0.6, min(1.5, float(data.get("rate", 1))))
        except (TypeError, ValueError): speed = 1.0
        generation_config = {"speed": speed}
        emotion = str(data.get("emotion") or "").strip()
        # Cartesia documents request-level emotion guidance for English only.
        if language.startswith("en") and emotion and emotion != "neutral": generation_config["emotion"] = emotion
        locale = {"pt": "pt-BR", "en": "en-US", "es": "es-ES", "fr": "fr-FR"}.get(language, language)
        payload = {
            "model_id": model_id,
            "transcript": text,
            "voice": voice_id,
            "locale": locale,
            "output_format": {"container": "wav", "encoding": "pcm_s16le", "sample_rate": 44100},
            "generation_config": generation_config,
        }
        audio, _ = self.cartesia_request("/tts/bytes", api_key, payload)
        self.send_response(200); self.send_header("Content-Type", "audio/wav"); self.send_header("Content-Length", str(len(audio))); self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(audio)

    def groq_script(self, data):
        api_key = str(data.get("apiKey") or "").strip()
        model = str(data.get("model") or "llama-3.3-70b-versatile").strip()
        messages = data.get("messages")
        if not api_key: raise ValueError("Informe sua chave de API Groq.")
        if len(api_key) > 500: raise ValueError("A chave Groq informada é inválida.")
        if not model or len(model) > 120 or any(char.isspace() for char in model):
            raise ValueError("Informe um ID de modelo Groq válido.")
        if not isinstance(messages, list) or len(messages) != 2:
            raise ValueError("O briefing do roteiro está incompleto.")
        clean_messages = []
        for message in messages:
            if not isinstance(message, dict) or message.get("role") not in {"system", "user"}:
                raise ValueError("Formato de mensagem inválido.")
            content = str(message.get("content") or "").strip()
            if not content or len(content) > 40_000:
                raise ValueError("O prompt está vazio ou excede 40.000 caracteres.")
            clean_messages.append({"role": message["role"], "content": content})
        payload = json.dumps({
            "model": model,
            "messages": clean_messages,
            "temperature": 0.75,
            "max_completion_tokens": 6000,
        }).encode("utf-8")
        request = urllib.request.Request(
            "https://api.groq.com/openai/v1/chat/completions",
            data=payload,
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=180) as response:
                result = json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as error:
            detail = error.read(4000).decode("utf-8", "replace")
            try:
                parsed = json.loads(detail)
                detail = (parsed.get("error") or {}).get("message") or parsed.get("message") or detail
            except (ValueError, AttributeError):
                pass
            raise ValueError(f"Groq respondeu HTTP {error.code}: {str(detail)[:500]}") from None
        except urllib.error.URLError as error:
            raise ValueError(f"Não foi possível conectar ao Groq Cloud: {error.reason}") from None
        choices = result.get("choices") if isinstance(result, dict) else None
        content = choices[0].get("message", {}).get("content") if choices else None
        if not isinstance(content, str) or not content.strip():
            raise ValueError("O Groq não retornou conteúdo de roteiro.")
        self.send_json(200, {"text": content.strip(), "model": model})

    def send_json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status); self.send_header("Content-Type", "application/json; charset=utf-8"); self.send_header("Content-Length", str(len(body))); self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(body)

if __name__ == "__main__":
    import sys
    import webbrowser

    open_turma = "--turma" in sys.argv
    host, port = "127.0.0.1", 8791
    try:
        server = ThreadingHTTPServer((host, port), AppHandler)
    except OSError:
        if not open_turma:
            raise
        server = ThreadingHTTPServer((host, 0), AppHandler)
    with server:
        url = f"http://{host}:{server.server_port}/"
        print(f"Estúdio de Animação em {url}", flush=True)
        print("Feche esta janela para parar o servidor.", flush=True)
        if open_turma and "--sem-navegador" not in sys.argv:
            threading.Thread(target=webbrowser.open, args=(url,), daemon=True).start()
        server.serve_forever()
