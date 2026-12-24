#!/usr/bin/env bash
set -e

DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$DIR"

echo "Building Linux Portable Package..."
TAR_NAME="Mazekty-Linux-Portable.tar.gz"
TEMP_DIR="mazekty_linux_dist"

rm -rf "$TEMP_DIR" "$TAR_NAME"
mkdir -p "$TEMP_DIR"

cp -R server.py downloader.py desktop.py platform_utils.py usb_sync.py mood_sort.py song_names.py duplicates.py android_sync.py clean_names.py listen.py library_files.py pro_license.py setup_env.py create_icon.py static requirements.txt \
      start_linux.sh install_linux.sh mazekty.desktop AppIcon.png AppIcon_1024.png AppIcon.ico README.md LICENSE "$TEMP_DIR/"

tar -czf "$TAR_NAME" "$TEMP_DIR"
rm -rf "$TEMP_DIR"

echo "✓ Linux package built: $TAR_NAME"
