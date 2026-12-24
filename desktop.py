import os
import sys
import time
import threading
import socket

# In PyInstaller --windowed mode on Windows, sys.stdout and sys.stderr are None.
# Provide safe sink streams before importing uvicorn/yt-dlp so logging never fails.
if sys.stdout is None:
    sys.stdout = open(os.devnull, "w", encoding="utf-8", errors="replace")
if sys.stderr is None:
    sys.stderr = open(os.devnull, "w", encoding="utf-8", errors="replace")

import uvicorn
import webbrowser

try:
    import webview
except ImportError:
    webview = None

_instance_mutex = None

def ensure_single_instance():
    """Guarantees only one instance of Mazekty Pro runs at any time on Windows."""
    global _instance_mutex
    if sys.platform == "win32":
        try:
            import ctypes
            mutex_name = "Global\\MazektyProSingleInstanceMutex"
            _instance_mutex = ctypes.windll.kernel32.CreateMutexW(None, False, mutex_name)
            last_error = ctypes.windll.kernel32.GetLastError()
            # 183 = ERROR_ALREADY_EXISTS
            if last_error == 183:
                try:
                    hwnd = ctypes.windll.user32.FindWindowW(None, "Mazekty Pro")
                    if hwnd:
                        ctypes.windll.user32.ShowWindow(hwnd, 9)  # SW_RESTORE
                        ctypes.windll.user32.SetForegroundWindow(hwnd)
                except Exception:
                    pass
                sys.exit(0)
        except Exception:
            pass

def find_free_port(default_port=8000):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if s.connect_ex(('127.0.0.1', default_port)) != 0:
            return default_port
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]

def start_server(host, port):
    try:
        from server import app
        uvicorn.run(app, host=host, port=port, log_level="warning")
    except Exception as exc:
        import traceback
        try:
            from platform_utils import get_user_data_dir
            log_path = os.path.join(get_user_data_dir(), "startup_error.log")
            with open(log_path, "w", encoding="utf-8") as f:
                f.write(traceback.format_exc())
        except Exception:
            pass
        raise

def run_smoke_test():
    """Headless self-check used by CI to verify frozen binary imports and FastAPI app."""
    log_dir = os.path.dirname(sys.executable) if getattr(sys, "frozen", False) else os.getcwd()
    log_file = os.path.join(log_dir, "smoke_test.log")
    try:
        import certifi
        ca_path = certifi.where()
        assert os.path.isfile(ca_path), f"certifi CA bundle missing: {ca_path}"
        from server import app
        from downloader import YouTubeDownloader
        import shazamio, speech_recognition  # Only loaded when the microphone is used.
        assert app is not None and YouTubeDownloader is not None
        port = find_free_port(18000)
        t = threading.Thread(target=start_server, args=("127.0.0.1", port), daemon=True)
        t.start()
        import urllib.request
        for _ in range(150):
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/queue/status", timeout=2) as resp:
                    if resp.status == 200:
                        with open(log_file, "w", encoding="utf-8") as f:
                            f.write("SMOKE_TEST_OK\n")
                        os._exit(0)
            except Exception:
                time.sleep(0.1)
        with open(log_file, "w", encoding="utf-8") as f:
            f.write("SMOKE_TEST_TIMEOUT\n")
        os._exit(1)
    except Exception:
        import traceback
        try:
            with open(log_file, "w", encoding="utf-8") as f:
                f.write(traceback.format_exc())
        except Exception:
            pass
        os._exit(1)

def allow_microphone(window, url):
    """Lets the app's own page use the microphone, instead of Windows asking in English on every run."""
    if sys.platform != "win32":
        return
    try:
        from Microsoft.Web.WebView2.Core import CoreWebView2PermissionKind, CoreWebView2PermissionState
        from System import Action

        def asked(sender, args):
            if args.PermissionKind == CoreWebView2PermissionKind.Microphone and str(args.Uri).startswith(url + "/"):
                args.State = CoreWebView2PermissionState.Allow

        def attach():
            window.native.browser.webview.CoreWebView2.PermissionRequested += asked

        window.native.Invoke(Action(attach))
    except Exception as e:  # The window's own question still appears.
        print(f"Microphone permission: {e}")

def main():
    if "--smoke-test" in sys.argv:
        run_smoke_test()
        return

    ensure_single_instance()
    server_host = "0.0.0.0"
    port = find_free_port(8000)

    server_thread = threading.Thread(target=start_server, args=(server_host, port), daemon=True)
    server_thread.start()

    local_host = "127.0.0.1"
    url = f"http://{local_host}:{port}"
    for _ in range(50):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                if s.connect_ex((local_host, port)) == 0:
                    break
        except Exception:
            pass
        time.sleep(0.1)

    if webview:
        try:
            window = webview.create_window(
                title="Mazekty Pro",
                url=url,
                width=1120,
                height=860,
                min_size=(850, 650),
                background_color="#0b1b20",
                text_select=True,
                confirm_close=False
            )
            allowed = []

            def on_loaded():
                if not allowed:
                    allowed.append(True)
                    allow_microphone(window, url)

            window.events.loaded += on_loaded
            webview.start(debug=False)
            sys.exit(0)
        except Exception as e:
            print(f"Native webview fallback to browser: {e}")

    # Fallback to browser window
    webbrowser.open(url)
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        sys.exit(0)

if __name__ == "__main__":
    import multiprocessing
    multiprocessing.freeze_support()
    main()
