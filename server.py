"""Servidor local do Estúdio de Animação."""
from __future__ import annotations
import base64
import hashlib
import hmac
import json
import re
import secrets
import time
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
ADMIN_DIR = Path.home() / ".stickman-studio"
ADMIN_STORE = ADMIN_DIR / "admin.json"
ADMIN_BOOTSTRAP_CODE = secrets.token_urlsafe(9)
ADMIN_SESSIONS: dict[str, float] = {}
ADMIN_LOGIN_FAILURES: dict[str, list[float]] = {}
USER_STORE = ADMIN_DIR / "users.json"
USER_SESSIONS: dict[str, dict[str, object]] = {}
USER_LOGIN_FAILURES: dict[str, list[float]] = {}


def default_admin_settings():
    return {
        "schemaVersion": 1,
        "brandName": "Fábrica de Animações",
        "carouselAutoplay": True,
        "carouselInterval": 5,
        "carousel": [
            {"id": "slide-crash", "title": "Uma queda. Uma missão.", "caption": "A história começa nos destroços da Amazônia.", "alt": "Protagonista diante de um avião em chamas na selva.", "image": "assets/series-carousel-sprite.png", "position": "0% 0%", "active": True},
            {"id": "slide-danger", "title": "O perigo está perto.", "caption": "Um par de olhos rompe a superfície do rio.", "alt": "O protagonista encara os olhos de um jacaré na água escura.", "image": "assets/series-carousel-sprite.png", "position": "100% 0%", "active": True},
            {"id": "slide-rain", "title": "A mata não dá trégua.", "caption": "Chuva, lama e cada passo em risco.", "alt": "O protagonista avança sob chuva forte com uma faca.", "image": "assets/series-carousel-sprite.png", "position": "0% 100%", "active": True},
            {"id": "slide-river", "title": "Ainda há um caminho.", "caption": "O rio conduz à próxima parte da jornada.", "alt": "O protagonista segue o curso do rio ao entardecer.", "image": "assets/series-carousel-sprite.png", "position": "100% 100%", "active": True},
        ],
        "defaults": {"aspectRatio": "9:16", "durationSeconds": 30, "captions": "palavra", "cameraMove": "cinematic", "groqModel": "llama-3.3-70b-versatile"},
        "channels": [
            {"id": "youtube", "name": "YouTube", "enabled": True, "destination": ""},
            {"id": "tiktok", "name": "TikTok", "enabled": True, "destination": ""},
            {"id": "facebook", "name": "Facebook", "enabled": True, "destination": ""},
        ],
    }


def validate_admin_settings(raw):
    if not isinstance(raw, dict): raise ValueError("Configurações administrativas inválidas.")
    defaults = default_admin_settings()
    brand = str(raw.get("brandName") or defaults["brandName"]).strip()[:70]
    try: interval = max(3, min(30, int(raw.get("carouselInterval", 5))))
    except (TypeError, ValueError): interval = 5
    slides_in = raw.get("carousel") if isinstance(raw.get("carousel"), list) else []
    if len(slides_in) > 12: raise ValueError("O carrossel aceita até 12 imagens.")
    slides, total_bytes = [], 0
    for slide in slides_in:
        if not isinstance(slide, dict): continue
        image = str(slide.get("image") or "")
        if image.startswith("assets/series-carousel-sprite.png"):
            if slide.get("position") not in {"0% 0%", "100% 0%", "0% 100%", "100% 100%"}:
                raise ValueError("A posição da imagem padrão do carrossel é inválida.")
        else:
            match = re.fullmatch(r"data:image/(webp|jpeg|png);base64,([A-Za-z0-9+/=]+)", image)
            if not match: raise ValueError("Cada cartão do carrossel precisa usar uma imagem JPG, PNG ou WebP válida.")
            try: decoded = base64.b64decode(match.group(2), validate=True)
            except ValueError: raise ValueError("Não foi possível validar uma imagem do carrossel.") from None
            if len(decoded) > 4_000_000: raise ValueError("Cada imagem do carrossel deve ter até 4 MB.")
            total_bytes += len(decoded)
            if total_bytes > 20_000_000: raise ValueError("O conjunto de imagens do carrossel excede 20 MB.")
            mime = match.group(1)
            signature_ok = (mime == "png" and decoded.startswith(b"\x89PNG\r\n\x1a\n")) or (mime == "jpeg" and decoded.startswith(b"\xff\xd8\xff")) or (mime == "webp" and decoded[:4] == b"RIFF" and decoded[8:12] == b"WEBP")
            if not signature_ok: raise ValueError("O conteúdo de uma imagem não corresponde ao formato do arquivo.")
        slide_id = str(slide.get("id") or secrets.token_hex(8))
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,48}", slide_id): slide_id = secrets.token_hex(8)
        slides.append({
            "id": slide_id, "title": str(slide.get("title") or "Cena do estúdio").strip()[:100],
            "caption": str(slide.get("caption") or "").strip()[:200], "alt": str(slide.get("alt") or slide.get("title") or "Cena do carrossel").strip()[:240],
            "image": image, "position": slide.get("position") if image.startswith("assets/series-carousel-sprite.png") else "50% 50%",
            "active": bool(slide.get("active", True)),
        })
    if slides and not any(item["active"] for item in slides): raise ValueError("Mantenha pelo menos uma imagem ativa no carrossel.")
    raw_defaults = raw.get("defaults") if isinstance(raw.get("defaults"), dict) else {}
    aspect = raw_defaults.get("aspectRatio")
    duration = raw_defaults.get("durationSeconds")
    captions = raw_defaults.get("captions")
    camera = raw_defaults.get("cameraMove")
    groq = raw_defaults.get("groqModel")
    defaults = {
        "aspectRatio": aspect if aspect in {"9:16", "16:9", "1:1"} else "9:16",
        "durationSeconds": duration if duration in {15, 30, 35, 60, 180, 600} else 30,
        "captions": captions if captions in {"palavra", "cena", "nenhuma"} else "palavra",
        "cameraMove": camera if camera in {"cinematic", "in", "push", "still"} else "cinematic",
        "groqModel": groq if groq in {"llama-3.3-70b-versatile", "llama-3.1-8b-instant", "openai/gpt-oss-120b"} else "llama-3.3-70b-versatile",
    }
    incoming_channels = raw.get("channels") if isinstance(raw.get("channels"), list) else []
    known = {"youtube": "YouTube", "tiktok": "TikTok", "facebook": "Facebook"}
    by_id = {str(item.get("id")): item for item in incoming_channels if isinstance(item, dict)}
    channels = []
    for channel_id, name in known.items():
        item = by_id.get(channel_id, {})
        destination = str(item.get("destination") or "").strip()[:300]
        if destination and not destination.startswith(("https://", "@")): raise ValueError("Os destinos de canais devem ser links HTTPS ou @nomes de usuário.")
        channels.append({"id": channel_id, "name": name, "enabled": bool(item.get("enabled", True)), "destination": destination})
    return {"schemaVersion": 1, "brandName": brand or defaults["brandName"], "carouselAutoplay": bool(raw.get("carouselAutoplay", True)), "carouselInterval": interval, "carousel": slides or defaults["carousel"], "defaults": defaults, "channels": channels}


class AppHandler(BaseHTTPRequestHandler):
    server_version = "EstudioAnimacao/1.0"

    def log_message(self, fmt, *args):
        print(f"[{self.log_date_time_string()}] {fmt % args}")

    def do_GET(self):
        if self.path == "/api/account/status":
            token = str(self.headers.get("X-User-Token") or "")
            session = USER_SESSIONS.get(token)
            if session and float(session["expiry"]) >= time.time():
                self.send_json(200, {"authenticated": True, "user": {"id": session["id"], "name": session["name"], "email": session["email"]}})
            else:
                if token:
                    USER_SESSIONS.pop(token, None)
                self.send_json(200, {"authenticated": False})
            return
        if self.path == "/api/account/me":
            token = str(self.headers.get("X-User-Token") or "")
            session = USER_SESSIONS.get(token)
            if not session or float(session["expiry"]) < time.time():
                if token:
                    USER_SESSIONS.pop(token, None)
                self.send_json(401, {"error": "Entre na sua conta para continuar."})
            else:
                self.send_json(200, {"id": session["id"], "name": session["name"], "email": session["email"]})
            return
        if self.path == "/api/admin/status":
            store = self._read_admin_store()
            self.send_json(200, {"setupRequired": not bool(store.get("password")), "authenticated": self._admin_token_valid()}); return
        if self.path == "/api/public-config":
            store = self._read_admin_store()
            self.send_json(200, store.get("settings") or default_admin_settings()); return
        if self.path == "/api/admin/settings":
            if not self._admin_token_valid(): self.send_json(401, {"error": "Entre na administração para continuar."}); return
            self.send_json(200, self._read_admin_store().get("settings") or default_admin_settings()); return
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
        if endpoint.path == "/api/groq/models":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 100_000:
                    raise ValueError("Pedido inválido ou muito grande.")
                data = json.loads(self.rfile.read(length))
                api_key = str(data.get("apiKey") or "").strip()
                if not api_key:
                    raise ValueError("Informe sua chave API Groq.")
                request = urllib.request.Request(
                    "https://api.groq.com/openai/v1/models",
                    headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json", "User-Agent": "Mozilla/5.0"},
                    method="GET",
                )
                try:
                    with urllib.request.urlopen(request, timeout=30) as response:
                        payload = json.loads(response.read())
                    models = [
                        str(item["id"]) for item in payload.get("data", [])
                        if isinstance(item, dict) and isinstance(item.get("id"), str)
                    ]
                    self.send_json(200, {"models": models})
                except urllib.error.HTTPError as error:
                    detail = error.read(4000).decode("utf-8", "replace")
                    self.send_json(error.code, {"error": f"Groq respondeu HTTP {error.code}: {detail[:500]}"})
                except urllib.error.URLError as error:
                    self.send_json(502, {"error": f"Não foi possível conectar à Groq: {error.reason}"})
            except ValueError as exc:
                self.send_json(400, {"error": str(exc)})
            return
        if endpoint.path in {"/api/account/signup", "/api/account/login", "/api/account/logout"}:
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= 100_000:
                    raise ValueError("Pedido de conta inválido ou muito grande.")
                data = json.loads(self.rfile.read(length))
                if endpoint.path == "/api/account/signup":
                    self.account_signup(data)
                elif endpoint.path == "/api/account/login":
                    self.account_login(data)
                else:
                    self.account_logout()
            except ValueError as exc:
                self.send_json(400, {"error": str(exc)})
            except Exception as exc:
                self.send_json(500, {"error": f"Falha na conta: {exc}"})
            return
        if endpoint.path in {"/api/admin/setup", "/api/admin/login", "/api/admin/settings", "/api/admin/password", "/api/admin/logout"}:
            try:
                limit = 25_000_000 if endpoint.path.endswith("/settings") else 200_000
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= limit: raise ValueError("Pedido administrativo inválido ou muito grande.")
                data = json.loads(self.rfile.read(length))
                if endpoint.path == "/api/admin/setup": self.admin_setup(data)
                elif endpoint.path == "/api/admin/login": self.admin_login(data)
                elif endpoint.path == "/api/admin/settings": self.admin_save_settings(data)
                elif endpoint.path == "/api/admin/password": self.admin_change_password(data)
                else: self.admin_logout()
            except ValueError as exc: self.send_json(400, {"error": str(exc)})
            except Exception as exc: self.send_json(500, {"error": f"Falha administrativa: {exc}"})
            return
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

    def _read_admin_store(self):
        if not ADMIN_STORE.exists(): return {"password": None, "settings": default_admin_settings()}
        try:
            data = json.loads(ADMIN_STORE.read_text(encoding="utf-8"))
            if not isinstance(data, dict): raise ValueError("Arquivo administrativo inválido.")
            return {"password": data.get("password"), "settings": validate_admin_settings(data.get("settings") or default_admin_settings())}
        except (OSError, json.JSONDecodeError) as exc:
            raise ValueError(f"Não foi possível abrir as configurações administrativas: {exc}") from None

    def _write_admin_store(self, store):
        ADMIN_DIR.mkdir(parents=True, exist_ok=True)
        try: ADMIN_DIR.chmod(0o700)
        except OSError: pass
        temp = ADMIN_STORE.with_suffix(".tmp")
        temp.write_text(json.dumps(store, ensure_ascii=False), encoding="utf-8")
        try: temp.chmod(0o600)
        except OSError: pass
        temp.replace(ADMIN_STORE)
        try: ADMIN_STORE.chmod(0o600)
        except OSError: pass

    def _password_hash(self, password, salt=None):
        salt = salt or secrets.token_bytes(16)
        digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=32)
        return {"salt": salt.hex(), "hash": digest.hex()}

    def _password_matches(self, password, record):
        if not isinstance(record, dict): return False
        try:
            actual = self._password_hash(password, bytes.fromhex(record["salt"]))["hash"]
            return hmac.compare_digest(actual, str(record["hash"]))
        except (KeyError, ValueError, TypeError): return False

    def _issue_admin_token(self):
        now = time.time()
        for token, expiry in list(ADMIN_SESSIONS.items()):
            if expiry < now: ADMIN_SESSIONS.pop(token, None)
        token = secrets.token_urlsafe(32)
        ADMIN_SESSIONS[token] = now + 8 * 60 * 60
        self.send_json(200, {"token": token, "expiresIn": 8 * 60 * 60})

    def _admin_token_valid(self):
        token = str(self.headers.get("X-Admin-Token") or "")
        expiry = ADMIN_SESSIONS.get(token, 0)
        if expiry < time.time():
            ADMIN_SESSIONS.pop(token, None)
            return False
        return bool(token)

    def admin_setup(self, data):
        store = self._read_admin_store()
        if store.get("password"):
            self.send_json(409, {"error": "A senha administrativa já foi configurada. Entre com ela."}); return
        bootstrap = str(data.get("bootstrapCode") or "")
        if not hmac.compare_digest(bootstrap, ADMIN_BOOTSTRAP_CODE):
            self.send_json(403, {"error": "Código de primeira configuração incorreto. Confira o terminal do servidor."}); return
        password = str(data.get("password") or "")
        if len(password) < 12: raise ValueError("Use uma senha administrativa com pelo menos 12 caracteres.")
        if password != str(data.get("confirmPassword") or ""): raise ValueError("As duas senhas não conferem.")
        store["password"] = self._password_hash(password)
        store["settings"] = default_admin_settings()
        self._write_admin_store(store)
        self._issue_admin_token()

    def admin_login(self, data):
        address = self.client_address[0] if self.client_address else "unknown"
        now = time.time()
        failures = [stamp for stamp in ADMIN_LOGIN_FAILURES.get(address, []) if now - stamp < 900]
        if len(failures) >= 6:
            self.send_json(429, {"error": "Muitas tentativas. Aguarde 15 minutos e tente novamente."}); return
        record = self._read_admin_store().get("password")
        if not record:
            self.send_json(409, {"error": "A administração ainda precisa ser configurada."}); return
        password = str(data.get("password") or "")
        if not self._password_matches(password, record):
            failures.append(now); ADMIN_LOGIN_FAILURES[address] = failures
            self.send_json(401, {"error": "Senha administrativa incorreta."}); return
        ADMIN_LOGIN_FAILURES.pop(address, None)
        self._issue_admin_token()

    def admin_save_settings(self, data):
        if not self._admin_token_valid(): self.send_json(401, {"error": "Sessão administrativa encerrada. Entre novamente."}); return
        store = self._read_admin_store()
        store["settings"] = validate_admin_settings(data.get("settings"))
        self._write_admin_store(store)
        self.send_json(200, {"ok": True, "settings": store["settings"]})

    def admin_change_password(self, data):
        if not self._admin_token_valid(): self.send_json(401, {"error": "Sessão administrativa encerrada. Entre novamente."}); return
        store = self._read_admin_store()
        old = str(data.get("oldPassword") or "")
        new = str(data.get("newPassword") or "")
        if not self._password_matches(old, store.get("password")): self.send_json(401, {"error": "A senha atual está incorreta."}); return
        if len(new) < 12: raise ValueError("A nova senha precisa ter pelo menos 12 caracteres.")
        store["password"] = self._password_hash(new)
        self._write_admin_store(store)
        self._issue_admin_token()

    def admin_logout(self):
        token = str(self.headers.get("X-Admin-Token") or "")
        ADMIN_SESSIONS.pop(token, None)
        self.send_json(200, {"ok": True})

    def _read_user_store(self):
        if not USER_STORE.exists():
            return {"users": []}
        try:
            data = json.loads(USER_STORE.read_text(encoding="utf-8"))
            if not isinstance(data, dict) or not isinstance(data.get("users"), list):
                raise ValueError("Arquivo de contas inválido.")
            return data
        except (OSError, json.JSONDecodeError) as exc:
            raise ValueError(f"Não foi possível abrir as contas locais: {exc}") from None

    def _write_user_store(self, store):
        ADMIN_DIR.mkdir(parents=True, exist_ok=True)
        temp = USER_STORE.with_suffix(".tmp")
        temp.write_text(json.dumps(store, ensure_ascii=False), encoding="utf-8")
        try:
            temp.chmod(0o600)
        except OSError:
            pass
        temp.replace(USER_STORE)
        try:
            USER_STORE.chmod(0o600)
        except OSError:
            pass

    def _issue_user_token(self, user):
        now = time.time()
        for token, session in list(USER_SESSIONS.items()):
            if float(session["expiry"]) < now:
                USER_SESSIONS.pop(token, None)
        token = secrets.token_urlsafe(32)
        USER_SESSIONS[token] = {
            "id": user["id"],
            "name": user["name"],
            "email": user["email"],
            "expiry": now + 8 * 60 * 60,
        }
        self.send_json(200, {"token": token, "expiresIn": 8 * 60 * 60, "user": {
            "id": user["id"], "name": user["name"], "email": user["email"]
        }})

    def account_signup(self, data):
        name = str(data.get("name") or "").strip()
        email = str(data.get("email") or "").strip().lower()
        password = str(data.get("password") or "")
        confirm = str(data.get("confirmPassword") or "")
        if len(name) < 2 or len(name) > 80:
            raise ValueError("Informe um nome entre 2 e 80 caracteres.")
        if not re.fullmatch(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", email):
            raise ValueError("Informe um endereço de e-mail válido.")
        if len(password) < 12:
            raise ValueError("Use uma senha com pelo menos 12 caracteres.")
        if password != confirm:
            raise ValueError("As duas senhas não conferem.")
        store = self._read_user_store()
        if any(str(user.get("email", "")).lower() == email for user in store["users"]):
            self.send_json(409, {"error": "Já existe uma conta com este e-mail."})
            return
        user = {
            "id": secrets.token_hex(16),
            "name": name,
            "email": email,
            "password": self._password_hash(password),
            "createdAt": int(time.time()),
        }
        store["users"].append(user)
        self._write_user_store(store)
        self._issue_user_token(user)

    def account_login(self, data):
        address = self.client_address[0] if self.client_address else "unknown"
        now = time.time()
        failures = [stamp for stamp in USER_LOGIN_FAILURES.get(address, []) if now - stamp < 900]
        if len(failures) >= 6:
            self.send_json(429, {"error": "Muitas tentativas. Aguarde 15 minutos e tente novamente."})
            return
        email = str(data.get("email") or "").strip().lower()
        password = str(data.get("password") or "")
        store = self._read_user_store()
        user = next((item for item in store["users"] if str(item.get("email", "")).lower() == email), None)
        if not user or not self._password_matches(password, user.get("password")):
            failures.append(now)
            USER_LOGIN_FAILURES[address] = failures
            self.send_json(401, {"error": "E-mail ou senha incorretos."})
            return
        USER_LOGIN_FAILURES.pop(address, None)
        self._issue_user_token(user)

    def account_logout(self):
        token = str(self.headers.get("X-User-Token") or "")
        USER_SESSIONS.pop(token, None)
        self.send_json(200, {"ok": True})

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
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json", "User-Agent": "Mozilla/5.0"},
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
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._/-]{0,150}", model):
            raise ValueError("Selecione um modelo Groq válido.")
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
        if not ADMIN_STORE.exists():
            print("Código de primeira configuração administrativa (guarde em local seguro): " + ADMIN_BOOTSTRAP_CODE, flush=True)
        url = f"http://{host}:{server.server_port}/"
        print(f"Estúdio de Animação em {url}", flush=True)
        print("Feche esta janela para parar o servidor.", flush=True)
        if open_turma and "--sem-navegador" not in sys.argv:
            threading.Thread(target=webbrowser.open, args=(url,), daemon=True).start()
        server.serve_forever()
