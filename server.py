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
        requested = urllib.parse.unquote(self.path.split("?", 1)[0])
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
        if endpoint.path == "/api/groq/continue":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 1_000_000: raise ValueError("Pedido inválido ou muito grande.")
                data = json.loads(self.rfile.read(length))
                self.continue_series_with_groq(data)
            except ValueError as exc: self.send_json(400, {"error": str(exc)})
            except Exception as exc: self.send_json(502, {"error": f"Falha na Groq: {exc}"})
            return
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

    def groq_chat_completion(self, api_key, payload):
        request = urllib.request.Request(
            "https://api.groq.com/openai/v1/chat/completions",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=180) as response:
                return json.loads(response.read())
        except urllib.error.HTTPError as error:
            detail = error.read(4000).decode("utf-8", "replace")
            try:
                parsed = json.loads(detail)
                detail = parsed.get("error", {}).get("message") or parsed.get("message") or detail
            except (ValueError, AttributeError):
                pass
            raise ValueError(f"Groq respondeu HTTP {error.code}: {detail[:500]}") from None
        except urllib.error.URLError as error:
            raise ValueError(f"Não foi possível conectar à Groq: {error.reason}") from None

    def continue_series_with_groq(self, data):
        api_key = str(data.get("apiKey") or "").strip()
        title = str(data.get("seriesTitle") or "").strip()[:100]
        if not api_key: raise ValueError("Informe sua chave API Groq.")
        if not title: raise ValueError("Informe o nome da série.")
        model = str(data.get("model") or "llama-3.3-70b-versatile").strip()
        if model not in {"llama-3.3-70b-versatile", "openai/gpt-oss-120b"}:
            raise ValueError("Selecione um modelo Groq disponível no painel.")
        try: latest = max(0, min(999, int(data.get("latestEpisode", 0))))
        except (TypeError, ValueError): latest = 0
        try: duration = max(15, min(600, int(data.get("durationSeconds", 30))))
        except (TypeError, ValueError): duration = 30
        summary = str(data.get("previousSummary") or "").strip()[:3000]
        hook = str(data.get("openHook") or "").strip()[:1000]
        direction = str(data.get("nextDirection") or "").strip()[:1200]
        protagonist = str(data.get("protagonist") or "").strip()[:500]
        setting = str(data.get("setting") or "").strip()[:500]
        tone = str(data.get("tone") or "Suspense / sobrevivência").strip()[:100]
        next_episode = latest + 1
        system = (
            "Você é roteirista de séries curtas para vídeo e guardião rigoroso da continuidade. "
            "Escreva em português do Brasil. Preserve fatos, personalidade, relações, cenário e regras já estabelecidas. "
            "Não faça resumo antes da ação: comece no meio do perigo ou de uma decisão marcante e dê contexto em até 3 segundos. "
            "Crie progressão própria para este episódio, sem repetir o anterior; termine com um gancho concreto que abra o próximo. "
            "Entregue somente um objeto JSON válido com estas chaves exatas: episode_number (inteiro), title (texto curto), "
            "summary (resumo factual para continuidade), narration (texto falado, sem rubricas de câmera), final_hook (gancho final), "
            "takes (lista com 5 a 8 objetos contendo caption e visual). Cada visual indica ação e enquadramento de câmera. "
            "A narração deve caber na duração pedida, com frases faláveis e gancho inicial; não invente mudanças de personagem sem motivo."
        )
        context = {
            "serie": title, "episodio_a_criar": next_episode, "episodio_anterior_mais_recente": latest or None,
            "resumo_anterior": summary or "Não fornecido; proponha continuidade coerente com a direção abaixo.",
            "gancho_pendente": hook or "Não fornecido; crie um novo gancho que faça sentido.",
            "direcao_deste_episodio": direction or "Proponha uma continuação original que mantenha a promessa central da série.",
            "protagonista": protagonist or "Mantenha o protagonista já definido na série.",
            "local": setting or "Mantenha o cenário estabelecido na série.", "tom": tone,
            "duracao_segundos": duration,
        }
        completion = self.groq_chat_completion(api_key, {
            "model": model,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": json.dumps(context, ensure_ascii=False)},
            ],
            "temperature": 0.8,
            "max_completion_tokens": 6000,
            "response_format": {"type": "json_object"},
        })
        choices = completion.get("choices") or []
        content = ((choices[0].get("message") or {}).get("content") if choices else "")
        try: episode = json.loads(content)
        except (TypeError, ValueError): raise ValueError("A Groq retornou um roteiro fora do formato esperado. Tente novamente.") from None
        episode["episode_number"] = next_episode
        episode["title"] = str(episode.get("title") or f"Episódio {next_episode}")[:140]
        episode["summary"] = str(episode.get("summary") or "")[:3000]
        episode["narration"] = str(episode.get("narration") or "")[:18000]
        episode["final_hook"] = str(episode.get("final_hook") or "")[:1000]
        takes = episode.get("takes") if isinstance(episode.get("takes"), list) else []
        episode["takes"] = [
            {"caption": str(take.get("caption") or "")[:160], "visual": str(take.get("visual") or "")[:500]}
            for take in takes[:8] if isinstance(take, dict)
        ]
        if not episode["narration"]: raise ValueError("A Groq retornou o episódio sem narração. Tente novamente.")
        self.send_json(200, {"episode": episode, "model": model})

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
