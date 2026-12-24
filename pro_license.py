"""Pro activation with offline serials.

A serial is a small payload plus an Ed25519 signature. The app holds only the
public key, so it can check a serial without internet but nobody can create one
from this source code. Serials are created with tools/make_serial.py, which
needs the private key kept outside the repository.
"""

import base64
import hashlib
import re
from functools import lru_cache
from typing import Optional

PUBLIC_KEY = "adf2f964c8f8edb727d630129b69e845bad7b4669cedf2106ccb8bfadb96fbe4"
PREFIX = "MZK"
SERIAL_VERSION = 1

# --- Ed25519 (RFC 8032, section 6) ---------------------------------------

P = 2**255 - 19
L = 2**252 + 27742317777372353535851937790883648493
D = -121665 * pow(121666, P - 2, P) % P
SQRT_M1 = pow(2, (P - 1) // 4, P)


def _sha512_int(data: bytes) -> int:
    return int.from_bytes(hashlib.sha512(data).digest(), "little")


def _add(p, q):
    a = (p[1] - p[0]) * (q[1] - q[0]) % P
    b = (p[1] + p[0]) * (q[1] + q[0]) % P
    c = 2 * p[3] * q[3] * D % P
    d = 2 * p[2] * q[2] % P
    e, f, g, h = b - a, d - c, d + c, b + a
    return (e * f % P, g * h % P, f * g % P, e * h % P)


def _mul(s: int, p):
    q = (0, 1, 1, 0)
    while s > 0:
        if s & 1:
            q = _add(q, p)
        p = _add(p, p)
        s >>= 1
    return q


def _equal(p, q) -> bool:
    return (p[0] * q[2] - q[0] * p[2]) % P == 0 and (p[1] * q[2] - q[1] * p[2]) % P == 0


def _recover_x(y: int, sign: int) -> Optional[int]:
    if y >= P:
        return None
    x2 = (y * y - 1) * pow(D * y * y + 1, P - 2, P) % P
    if x2 == 0:
        return None if sign else 0
    x = pow(x2, (P + 3) // 8, P)
    if (x * x - x2) % P != 0:
        x = x * SQRT_M1 % P
    if (x * x - x2) % P != 0:
        return None
    return P - x if (x & 1) != sign else x


_GY = 4 * pow(5, P - 2, P) % P
_GX = _recover_x(_GY, 0)
G = (_GX, _GY, 1, _GX * _GY % P)


def _compress(p) -> bytes:
    z = pow(p[2], P - 2, P)
    x, y = p[0] * z % P, p[1] * z % P
    return (y | ((x & 1) << 255)).to_bytes(32, "little")


def _decompress(data: bytes):
    y = int.from_bytes(data, "little")
    sign = y >> 255
    y &= (1 << 255) - 1
    x = _recover_x(y, sign)
    return None if x is None else (x, y, 1, x * y % P)


def verify(public: bytes, message: bytes, signature: bytes) -> bool:
    if len(public) != 32 or len(signature) != 64:
        return False
    a, r = _decompress(public), _decompress(signature[:32])
    s = int.from_bytes(signature[32:], "little")
    if a is None or r is None or s >= L:
        return False
    h = _sha512_int(signature[:32] + public + message) % L
    return _equal(_mul(s, G), _add(r, _mul(h, a)))


def _expand(secret: bytes):
    h = hashlib.sha512(secret).digest()
    a = int.from_bytes(h[:32], "little")
    return (a & ((1 << 254) - 8)) | (1 << 254), h[32:]


def public_from_secret(secret: bytes) -> bytes:
    return _compress(_mul(_expand(secret)[0], G))


def sign(secret: bytes, message: bytes) -> bytes:
    a, prefix = _expand(secret)
    public = _compress(_mul(a, G))
    r = _sha512_int(prefix + message) % L
    r_point = _compress(_mul(r, G))
    s = (r + _sha512_int(r_point + public + message) % L * a) % L
    return r_point + s.to_bytes(32, "little")


# --- Serials ---------------------------------------------------------------

def _message(payload: bytes) -> bytes:
    return b"mazekty-pro:" + payload


def make_serial(secret: bytes, serial_id: int) -> str:
    payload = bytes([SERIAL_VERSION]) + serial_id.to_bytes(4, "big")
    text = base64.b32encode(payload + sign(secret, _message(payload))).decode().rstrip("=")
    return "-".join([PREFIX] + [text[i:i + 8] for i in range(0, len(text), 8)])


@lru_cache(maxsize=32)
def check_serial(serial: Optional[str], public_key: Optional[str] = None) -> Optional[str]:
    """Returns the serial's id (e.g. "3F2A91C0") when it is genuine, else None."""
    text = re.sub(r"[^A-Z0-9]", "", str(serial or "").upper())
    if not text.startswith(PREFIX):
        return None
    text = text[len(PREFIX):]
    try:
        raw = base64.b32decode(text + "=" * (-len(text) % 8))
        public = bytes.fromhex(public_key or PUBLIC_KEY)
    except ValueError:
        return None
    payload, signature = raw[:5], raw[5:]
    if len(payload) != 5 or payload[0] != SERIAL_VERSION:
        return None
    return payload[1:].hex().upper() if verify(public, _message(payload), signature) else None
