"""Creates Mazekty Pro serials. For the app owner only.

    python tools/make_serial.py "Friend name"     create a serial
    python tools/make_serial.py --list            show the serials created so far
    python tools/make_serial.py --init            create the private key (first time only)

The private key and the list live in ~/.mazekty-license, outside the repository.
Back that folder up and never share it: whoever has the key can create serials,
and without it no new serial will work with the released app.
"""

import json
import os
import secrets
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from pro_license import PUBLIC_KEY, check_serial, make_serial, public_from_secret

HOME = os.environ.get("MAZEKTY_LICENSE_DIR") or os.path.join(os.path.expanduser("~"), ".mazekty-license")
KEY_FILE = os.path.join(HOME, "private.key")
LIST_FILE = os.path.join(HOME, "serials.json")


def load_list():
    if not os.path.isfile(LIST_FILE):
        return []
    with open(LIST_FILE, encoding="utf-8") as f:
        return json.load(f)


def init():
    if os.path.exists(KEY_FILE):
        sys.exit(f"A private key already exists: {KEY_FILE}")
    os.makedirs(HOME, exist_ok=True)
    secret = secrets.token_bytes(32)
    fd = os.open(KEY_FILE, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(secret.hex())
    print(f"Private key saved: {KEY_FILE}")
    print(f"Put this in PUBLIC_KEY in pro_license.py: {public_from_secret(secret).hex()}")


def create(name):
    if not os.path.isfile(KEY_FILE):
        sys.exit(f"No private key at {KEY_FILE}")
    with open(KEY_FILE) as f:
        secret = bytes.fromhex(f.read().strip())
    if public_from_secret(secret).hex() != PUBLIC_KEY:
        sys.exit("This private key does not match PUBLIC_KEY in pro_license.py")
    serial = make_serial(secret, secrets.randbits(32))
    serial_id = check_serial(serial)
    if not serial_id:
        sys.exit("The new serial failed its own check")
    entries = load_list() + [{"id": serial_id, "name": name, "created": time.strftime("%Y-%m-%d"), "serial": serial}]
    with open(LIST_FILE, "w", encoding="utf-8") as f:
        json.dump(entries, f, ensure_ascii=False, indent=2)
    print(serial)


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    args = sys.argv[1:]
    if args == ["--init"]:
        init()
    elif args == ["--list"]:
        for e in load_list():
            print(f'{e["id"]}  {e["created"]}  {e["name"]}\n  {e["serial"]}')
    elif len(args) == 1 and args[0].strip() and not args[0].startswith("-"):
        create(args[0].strip())
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
