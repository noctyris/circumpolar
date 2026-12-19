#!/usr/bin/env python3
"""Micro-service HTTP pour lancer ASTAP à distance (bibliothèque standard)."""

from __future__ import annotations

import hmac
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

MAX_BODY_BYTES = 20 * 1024 * 1024
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
ATTEMPTS = (
    (["-r", "3"], 15),
    (["-r", "8", "-speed", "slow"], 25),
)
LOCK_TIMEOUT_S = 5
SOLVED_RE = re.compile(r"^PLTSOLVD\s*=\s*T\b", re.IGNORECASE | re.MULTILINE)

SOLVER_SECRET = os.environ.get("PLATE_SOLVER_SECRET", "").strip()
ASTAP_PATH = os.environ.get("ASTAP_PATH", "/opt/astap/astap").strip()
HOST = os.environ.get("PLATE_SOLVER_HOST", "127.0.0.1").strip()
try:
    PORT = int(os.environ.get("PLATE_SOLVER_PORT", "8787"))
except ValueError:
    sys.exit("PLATE_SOLVER_PORT invalide.")

solve_lock = threading.Lock()


def parse_solve_params(query: str) -> tuple[float, float, float] | None:
    values = parse_qs(query, keep_blank_values=True)
    try:
        ra = float(values["ra"][0])
        spd = float(values["spd"][0])
        fov = float(values["fov"][0])
    except (KeyError, IndexError, ValueError):
        return None

    if not all(math.isfinite(value) for value in (ra, spd, fov)):
        return None
    if not (0.0 <= ra < 24.0 and 0.0 <= spd <= 180.0 and 0.0 < fov <= 30.0):
        return None

    return ra, spd, fov


def solve_image(png: bytes, params: tuple[float, float, float]) -> str | None:
    ra, spd, fov = params
    directory = tempfile.mkdtemp(prefix="circumpolar-solve-")
    try:
        image_path = os.path.join(directory, "image.png")
        with open(image_path, "wb") as handle:
            handle.write(png)

        base_args = [
            ASTAP_PATH,
            "-f",
            image_path,
            "-ra",
            f"{ra:.6f}",
            "-spd",
            f"{spd:.6f}",
            "-fov",
            f"{fov:.5f}",
            "-solve",
        ]

        for index, (extra, timeout) in enumerate(ATTEMPTS):
            prefix = os.path.join(directory, f"solution-{index}")
            try:
                subprocess.run(
                    base_args + extra + ["-o", prefix],
                    timeout=timeout,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    check=False,
                )
            except subprocess.TimeoutExpired:
                pass

            try:
                with open(prefix + ".ini", "r", encoding="utf-8", errors="replace") as handle:
                    ini = handle.read()
            except OSError:
                continue

            if SOLVED_RE.search(ini):
                return ini

        return None
    finally:
        shutil.rmtree(directory, ignore_errors=True)


class SolverHandler(BaseHTTPRequestHandler):
    server_version = "CircumpolarSolver/1.0"
    timeout = 30

    def _send(self, status: int, body: bytes = b"", content_type: str = "application/json; charset=utf-8") -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if body:
            self.wfile.write(body)

    def _json(self, status: int, payload: dict) -> None:
        self._send(status, json.dumps(payload).encode("utf-8"))

    def _is_authorized(self) -> bool:
        header = self.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            return False
        token = header[len("Bearer ") :].strip()
        return hmac.compare_digest(token.encode("utf-8"), SOLVER_SECRET.encode("utf-8"))

    def do_GET(self) -> None:  # noqa: N802
        if urlsplit(self.path).path == "/health":
            self._json(200, {"ok": True, "astap": os.access(ASTAP_PATH, os.X_OK)})
            return
        self._json(404, {"error": "not found"})

    def do_POST(self) -> None:  # noqa: N802
        parsed = urlsplit(self.path)
        if parsed.path != "/solve":
            self._json(404, {"error": "not found"})
            return
        if not self._is_authorized():
            self._json(401, {"error": "unauthorized"})
            return

        params = parse_solve_params(parsed.query)
        if params is None:
            self._json(400, {"error": "invalid ra/spd/fov"})
            return

        content_type = self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
        if content_type != "image/png":
            self._json(415, {"error": "expected image/png"})
            return

        try:
            length = int(self.headers.get("Content-Length", ""))
        except ValueError:
            length = -1
        if length <= 0:
            self._json(411, {"error": "content-length required"})
            return
        if length > MAX_BODY_BYTES:
            self._json(413, {"error": "image too large"})
            return

        body = self.rfile.read(length)
        if len(body) != length or not body.startswith(PNG_SIGNATURE):
            self._json(400, {"error": "invalid png"})
            return

        if not solve_lock.acquire(timeout=LOCK_TIMEOUT_S):
            self._json(503, {"error": "solver busy"})
            return
        try:
            ini = solve_image(body, params)
        except Exception as error:  # noqa: BLE001
            print(f"solve error: {error}", file=sys.stderr)
            self._json(500, {"error": "solver error"})
            return
        finally:
            solve_lock.release()

        if ini is None:
            self._json(422, {"error": "no solution"})
            return

        self._send(200, ini.encode("utf-8"), "text/plain; charset=utf-8")


def main() -> None:
    if len(SOLVER_SECRET) < 16:
        sys.exit("PLATE_SOLVER_SECRET manquant ou trop court (16 caractères minimum).")
    if not os.access(ASTAP_PATH, os.X_OK):
        sys.exit(f"ASTAP introuvable ou non exécutable : {ASTAP_PATH}")

    server = ThreadingHTTPServer((HOST, PORT), SolverHandler)
    server.daemon_threads = True
    print(f"Solveur ASTAP à l'écoute sur http://{HOST}:{PORT} (ASTAP : {ASTAP_PATH})", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
