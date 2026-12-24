// مزيكتي برو - Mazekty Pro Cross-Platform Controller

let socket = null;
let reconnectTimer = null;
let currentTasks = {}; // item_id -> DOM element
let stats = { total: 0, completed: 0, skipped: 0, failed: 0, in_progress: 0 };
let soundEnabled = true;
let currentLang = 'ar';
let activeView = 'downloader';
let cachedLibraryFiles = [];
let currentlyPlayingFile = '';
let isQueuePaused = false;
let previewDataList = [];

// --- Comprehensive Bilingual Dictionary for 20+ Features ---
const i18n = {
  "en": {
    "license_active": "✓ Active • {id}",
    "license_inactive": "Not activated",
    "btn_enter_serial": "Enter serial",
    "license_dialog_title": "Activate Mazekty Pro",
    "license_dialog_desc": "Paste the whole serial here.",
    "license_needed": "This feature is part of Pro. Paste your serial to open it.",
    "btn_activate": "Activate",
    "license_done": "🎉 Pro is active",
    "btn_more": "More",
    "btn_versions": "Versions",
    "btn_rename": "✏️ Rename",
    "btn_delete": "🗑️ Delete",
    "rename_desc": "Edited versions of this file and your playlists are updated too.",
    "delete_desc": "\"{name}\" will move to the recycle bin and leave your playlists.",
    "delete_done": "Moved to the recycle bin",
    "player_prev": "Previous",
    "player_next": "Next",
    "trim_bad_range": "The end time must be after the start time.",
    "tool_saved": "✓ Saved: {file}",
    "tool_failed": "Something went wrong. Please try again.",
    "merge_pick_two": "Choose two different tracks to merge.",
    "stems_done": "✓ 4 tracks saved: vocals, music, bass and drums",
    "identify_searching": "Searching...",
    "identify_none": "No match found. Try renaming the file to \"Artist - Song\".",
    "tags_saved": "✓ Saved",
    "update_available_title": "New Mazekty Pro Update Available!",
    "btn_update_now": "Update & Install Now 🚀",
    "btn_check_updates": "Check Now",
    "setting_updates_title": "Auto-Update Engine",
    "setting_updates_desc": "Automatically checks and updates from GitHub releases while keeping your settings intact.",
    "setting_cookies_title": "YouTube Cookies (Anti-Bot Bypass)",
    "setting_cookies_desc": "Bypass 'Sign in to confirm you are not a bot' on protected videos via cookies.txt.",
    "btn_import_cookies": "Import cookies.txt",
    "auto_retry_end": "Auto-retry failed downloads at the end of queue",
    "btn_denoise_execute": "Clean & De-Noise Audio",
    "btn_identify_execute": "Find Song Info",
    "btn_merge_execute": "Merge & Generate DJ Mix",
    "btn_retry_failed": "Retry All Failed",
    "btn_retry_now": "Retry Now 🔄",
    "btn_stems_execute": "Extract 4 Stems Now",
    "clipboard_detected": "New Media Link Copied!",
    "clipboard_monitor": "Smart Clipboard Auto-Monitor",
    "crossfade_duration": "Crossfade Duration:",
    "denoise_desc": "Remove mic hiss, air noise and background hum to clarify vocals.",
    "denoise_hint": "💡 Ideal for voice recordings, lectures, podcasts, and noisy files.",
    "denoise_title": "Audio De-Noise & Voice Clarifier",
    "identify_desc": "Searches by the song's name for its artist, album and year. Check the result before saving.",
    "identify_title": "Fetch Song Info",
    "merger_desc": "Merge two tracks with seamless DJ crossfade transition.",
    "merger_title": "Audio Merger & DJ Crossfade",
    "retry_modal_title": "Change Format / Quality & Retry",
    "select_track1_label": "First Track:",
    "select_track2_label": "Second Track:",
    "sleep_timer_desc": "Audio volume will fade out gradually and playback will stop automatically:",
    "sleep_timer_title": "Smart Sleep Timer",
    "stems_desc": "Split any song into 4 independent stems: Vocals, Music, Bass, and Drums.",
    "stems_title": "AI Stems Separator (4 Stems)",
    "supported_platforms": "Supported Platforms:",
    "vis_modal_title": "Live Neon Spectrum Visualizer",
    "lyrics_title": "Karaoke Lyrics",
    "lyrics_loading": "Fetching synced karaoke lyrics...",
    "lyrics_not_found": "No synced lyrics found for this track.",
    "lyrics_synced": "Karaoke Synced ✓",
    "lyrics_plain": "Plain Text Lyrics",
    "btn_save_lrc": "Save .lrc File",
    "lrc_saved": "LRC lyrics saved successfully!",
    "btn_mini_player": "Mini Floating Player",
    "btn_visualizer": "Neon Spectrum Visualizer",
    "btn_sleep_timer": "Sleep Timer",
    "sleep_timer_active": "Sleep timer active: {min}m remaining",
    "sleep_timer_off": "Sleep timer turned off",
    "toast_download_now": "Download Now",
    "toast_ignore": "Dismiss",
    "app_brand": "Mazekty",
    "nav_downloader": "Downloader",
    "nav_search": "Direct Search",
    "nav_library": "Audio Library",
    "nav_videos": "Video Hub",
    "nav_playlists": "Playlists",
    "nav_studio": "Pro Studio",
    "videos_title": "Video Library & Studio",
    "videos_filter_placeholder": "Search downloaded MP4 videos...",
    "empty_videos": "No MP4 videos downloaded yet.",
    "btn_video_extract_audio": "Extract Audio",
    "btn_video_compress": "Compress 720p (Car/Mobile)",
    "video_trim_label": "Trim Video (Seconds):",
    "btn_video_trim": "Trim & Save MP4",
    "btn_sync_car_usb": "Sync to Car USB",
    "playlists_list_title": "Playlists",
    "playlist_create_placeholder": "Playlist name (e.g. Car, Gym)...",
    "btn_create_playlist": "Create",
    "empty_playlists": "Create your first playlist to organize, play, or sync to a Car USB.",
    "select_playlist_prompt": "Select a Playlist",
    "btn_play_all": "Play All",
    "btn_shuffle": "Shuffle",
    "btn_add_to_playlist": "Add to Playlist",
    "empty_playlist_tracks": "Select a playlist or add audio/video files to it.",
    "car_usb_title": "Car USB Flash Drive Sync (Audio + Video + M3U)",
    "car_usb_subtitle": "Auto-detect USB flash drives and copy audio/video library or playlists ready for car stereos.",
    "btn_scan_usb": "Scan USB Drives",
    "car_usb_drive_label": "Detected USB Flash Drive:",
    "car_usb_source_label": "Pick the playlists to sync (each gets its own folder):",
    "car_usb_mirror": "🔁 Remove from the USB what was removed from the playlist",
    "btn_add_to_playlist_short": "➕ Playlist",
    "picker_title": "Add songs and videos from the library",
    "picker_filter_placeholder": "Search...",
    "picker_select_all": "Select all",
    "picker_empty": "Everything in the library is already in this playlist.",
    "usb_pick_source": "Pick at least one playlist to sync.",
    "usb_pick_drive": "Connect a USB flash drive or pick its folder first.",
    "usb_checking": "Checking the drive...",
    "usb_copying": "Copying {done} of {total} • {mb} of {total_mb} MB • {file}",
    "usb_confirm_delete": "This sync will delete {n} file(s) from the USB that are no longer in the playlists:",
    "usb_and_more": "...and {n} more",
    "usb_confirm_continue": "Continue?",
    "usb_no_space": "Not enough space on the USB: {need} MB needed, {free} MB available.",
    "usb_done": "✅ USB is in sync. Copied {copied} ({mb} MB), renamed {moved}, deleted {deleted}, already there {skipped}.",
    "usb_cancelled": "⏹️ Sync stopped. {copied} file(s) were copied; run it again to continue.",
    "usb_failed_files": "⚠️ Could not copy {n}: {names}",
    "usb_missing_files": "⚠️ Not found in the download folder ({n}): {names}",
    "usb_orphans": "ℹ️ Still on the USB from playlists that no longer exist here: {names}",
    "car_usb_all_library": "📚 Entire Library (Audio + Videos)",
    "car_usb_folder_label": "Folder Name on USB:",
    "car_usb_include_audio": "🎵 Include Audio Files",
    "car_usb_include_videos": "🎬 Include Videos (MP4)",
    "car_usb_create_m3u": "📜 Generate Car .m3u Playlist",
    "car_usb_preserve_order": "🔢 Number Files to Keep Order (01 - ...)",
    "btn_sync_to_usb_now": "Start Transfer to Car USB Now",
    "nav_settings": "Settings",
    "links_label": "YouTube Links (Video, Playlist, or Multiple URLs):",
    "btn_paste": "📋 Paste from Clipboard",
    "btn_clear": "Clear",
    "format_label": "Download Format:",
    "quality_label": "Audio Quality (Bitrate):",
    "video_quality_label": "Video Quality (Resolution):",
    "speed_limit_label": "Download Speed Limiter:",
    "speed_unlimited": "🚀 Unlimited (Max Speed)",
    "embed_thumb": "Embed Album Art",
    "embed_meta": "Embed ID3 Metadata",
    "skip_feature": "⚡ Auto Duplicate Skip",
    "btn_analyze": "🔍 Analyze Links / Playlist",
    "btn_schedule": "Schedule Download",
    "btn_download": "Add to Queue & Start Download",
    "preview_title": "URL Analysis & Playlist Tracks",
    "btn_select_all": "Select All",
    "btn_deselect_all": "Deselect All",
    "btn_close": "Close",
    "range_label": "Download track range:",
    "btn_apply_range": "Apply Range",
    "btn_download_selected": "Download Selected Tracks Only",
    "queue_title": "Download Queue & Real-time Monitor",
    "btn_pause_queue": "Pause Queue",
    "btn_resume_queue": "Resume Queue",
    "stat_total": "Total:",
    "stat_active": "Processing:",
    "stat_done": "Completed:",
    "stat_skipped": "Skipped:",
    "stat_fail": "Failed:",
    "btn_clear_completed": "🧹 Clean",
    "empty_tasks": "No downloads in queue. Paste URLs and click 'Add to Queue' to start the magic!",
    "search_banner_title": "In-App Direct YouTube Search",
    "search_banner_desc": "Search any song, artist or album directly without opening a browser or copying links (100% free, zero API keys).",
    "btn_search_now": "Search Now",
    "search_prompt": "Type what you want to hear and click 'Search Now'",
    "library_title": "Downloaded Audio Library",
    "auto_refresh_badge": "Auto Refresh ⚡",
    "btn_export_m3u": "Export M3U",
    "btn_refresh": "🔄 Refresh",
    "btn_open_finder": "📂 Open Folder",
    "btn_browse_folder": "Choose Folder",
    "empty_library": "No audio files in this folder yet.",
    "sort_date_desc": "📅 Newest First",
    "sort_date_asc": "📅 Oldest First",
    "sort_name_asc": "🔤 Alphabetical (A-Z)",
    "sort_size_desc": "💾 Largest Size",
    "trimmer_title": "Audio Trimmer & Ringtone Maker",
    "trimmer_desc": "Trim a specific snippet or export directly as an iPhone ringtone (.m4r).",
    "select_file_label": "Select file to trim:",
    "start_sec_label": "Start Time (Seconds):",
    "end_sec_label": "End Time (Seconds):",
    "make_ringtone_label": "Create iPhone Ringtone (.m4r format)",
    "btn_trim_execute": "Trim & Save Track Now",
    "enhancer_title": "Loudness Normalizer & Deep Bass Boost",
    "enhancer_desc": "Standardize audio levels to studio standards and pump up deep bass frequencies.",
    "loudnorm_label": "Loudness Normalization (EBU R128)",
    "bassboost_label": "Deep Bass Boost (+6dB Punch)",
    "btn_enhance_execute": "Enhance & Save Studio Master",
    "vocal_remover_title": "Vocal Remover & Karaoke Maker",
    "vocal_remover_desc": "Extract vocals and keep backing music & instruments via stereo phase cancellation.",
    "btn_vocal_execute": "Extract Vocals & Generate Karaoke",
    "pitch_shifter_title": "Pitch & BPM / Tempo Shifter",
    "pitch_shifter_desc": "Shift musical key (pitch) and playback speed seamlessly.",
    "pitch_label": "Pitch Shift (Semitones):",
    "speed_label": "Playback Speed (Tempo):",
    "btn_pitch_execute": "Apply Pitch/Speed & Save Master",
    "spatial_title": "8D Spatial Binaural Audio Effect",
    "spatial_desc": "Generate 360-degree rotating audio creating an immersive headphone experience.",
    "btn_spatial_execute": "Convert to 8D Spatial Audio",
    "equalizer_title": "10-Band Graphic Equalizer",
    "equalizer_desc": "Studio-tuned presets for pinpoint frequency mastering.",
    "eq_preset_label": "Select Preset:",
    "btn_eq_execute": "Apply Equalizer & Save",
    "silence_title": "Smart Silence Remover",
    "silence_desc": "Automatically detect and trim dead silence at start and end.",
    "btn_silence_execute": "Clean Silence Now",
    "converter_title": "Batch Audio Converter",
    "converter_desc": "Convert entire folder to target format in parallel.",
    "target_format_label": "Target Format:",
    "btn_convert_execute": "Convert Entire Library Now",
    "art_title": "High-Res Album Art Replacer",
    "art_desc": "Replace track album artwork with any local image file.",
    "select_image_label": "Select Cover Image (JPG/PNG):",
    "btn_art_execute": "Embed Album Art",
    "applemusic_title": "iPhone & Apple Music Playlist Sync",
    "applemusic_desc": "Create custom playlists and sync tracks directly to iPhone via Apple Music, Finder & Wi-Fi.",
    "btn_sync_now": "Sync Track to Playlist",
    "btn_sync_all": "Sync All to Playlist",
    "playlist_name_label": "Playlist Name:",
    "btn_sync_finder": "Sync iPhone (Finder/USB)",
    "btn_mobile_airsync": "Transfer via QR Code & Wi-Fi",
    "btn_mobile_sync": "Sync Mobile (QR)",
    "mobile_sync_modal_title": "Sync & Transfer to iPhone & Mobile",
    "mobile_sync_hint": "Scan QR Code with iPhone camera to stream or download playlist over local Wi-Fi:",
    "mobile_url_label": "Or open this URL directly in Safari:",
    "setting_folder_title": "Persistent Download Folder",
    "setting_folder_desc": "Remembered permanently across app sessions.",
    "setting_theme_mode": "Theme Mode",
    "setting_theme_mode_desc": "Choose interface appearance (Dark Glass, OLED Black, or Light Modern).",
    "setting_accent_title": "Accent Color",
    "setting_accent_desc": "Customize primary buttons and glow accents.",
    "setting_lang_title": "Application Language",
    "setting_lang_desc": "Choose interface display language.",
    "setting_os_title": "Operating System & Environment",
    "setting_os_desc": "Detected platform and local audio engine.",
    "status_connected": "Connected to Server ✓",
    "status_connecting": "Connecting...",
    "status_reconnecting": "Reconnecting...",
    "status_queued": "Queued ⏳",
    "status_downloading": "Downloading... ⚡",
    "status_converting": "Converting... 🎛️",
    "status_completed": "Completed ✓",
    "status_skipped": "Skipped (Already Exists ⏭️)",
    "status_cancelled": "Cancelled ✕",
    "status_failed": "Download Failed ❌",
    "tag_editor_title": "Audio Metadata & ID3 Tag Editor",
    "tag_title_label": "Track Title:",
    "tag_artist_label": "Artist Name:",
    "tag_album_label": "Album:",
    "tag_year_label": "Year:",
    "tag_genre_label": "Genre:",
    "btn_save_tags": "💾 Save to file",
    "btn_cancel": "Cancel",
    "schedule_modal_title": "Schedule Automated Download",
    "schedule_desc": "Specify in how many minutes the download should automatically begin (ideal for overnight downloads):",
    "schedule_delay_label": "Start after (Minutes):",
    "btn_confirm_schedule": "Confirm Schedule ⏰",
    "nav_sync": "Transfer & Sync",
    "sync_hero_title": "Mobile Transfer & Sync Hub (Apple & Android)",
    "sync_hero_desc": "Advanced zero-cloud sync: Instant AirSync wireless streaming via QR Code, custom Apple Music playlist creation, and hardware Finder USB sync.",
    "sync_airsync_title": "Instant Wireless AirSync (QR Code)",
    "sync_airsync_subtitle": "Scan QR code with iPhone camera to launch native Safari player & downloader",
    "sync_apple_music_title": "Apple Music & Playlist Sync",
    "sync_apple_music_subtitle": "Sync tracks directly into Apple Music library and generate custom playlists",
    "sync_finder_title": "Wired USB Mobile Sync (Apple & Android)",
    "sync_finder_subtitle": "Auto-detects iPhone, iPad & Android devices connected via USB-C / Cable",
    "sync_network_adapter": "Network Interface / LAN IP:",
    "btn_download_zip_all": "Download All as ZIP (iPhone Files App)",
    "sync_zip_hint": "Saved to iOS Files app (Downloads) and extracted in 1-tap with zero computer tethering.",
    "sync_guide_title": "iPhone Quick Start Guide 📱:",
    "step1_title": "Connect to Same Wi-Fi:",
    "step1_desc": "Ensure your iPhone and computer are connected to the same local Wi-Fi.",
    "step2_title": "Scan QR Code:",
    "step2_desc": "Open native iOS Camera, point at the code, and tap the yellow link to launch Safari.",
    "step3_title": "Stream or Save:",
    "step3_desc": "Play continuously in background on lock screen, or 1-tap download ZIP to Files app.",
    "sync_playlist_label": "Playlist Name:",
    "quick_tags": "Quick Suggestions:",
    "btn_sync_all_playlist": "Sync All Library & Create Playlist",
    "sync_single_track_label": "Or select an individual track to sync:",
    "select_file_placeholder": "-- Select an audio file --",
    "btn_sync_single": "Sync Track",
    "btn_scan_devices": "Scan Devices",
    "checking_devices": "Scanning for connected Apple & Android devices...",
    "connect_cable_hint": "Connect your phone via USB-C or Lightning cable to sync music directly.",
    "btn_open_finder_sync": "Apple Finder Sync",
    "btn_sync_android_quick": "Sync to Android",
    "btn_goto_sync_tab": "Open Dedicated Sync & Transfer Tab 📱",
    "btn_copy": "Copy",
    "btn_open": "Open",
    "btn_ping": "Ping",
    "qr_loading": "Generating high-speed QR Code...",
    "lang_select_label": "App Language",
    "url_placeholder": "Paste links here... Video, Playlist, or multiple URLs (one per line)...",
    "search_input_placeholder": "Search by song or artist name... (e.g. Adele, Coldplay, Lo-Fi chill)...",
    "library_filter_placeholder": "Filter and search tracks by name...",
    "tab_sync_playlist_placeholder": "e.g. Mazekty Top Hits",
    "range_to": "to",
    "pro_hero_title": "Mazekty Pro Studio",
    "pro_hero_subtitle": "Advanced audio engineering tools running 100% locally on your machine with zero subscriptions.",
    "spatial_hint": "💡 Headphones are highly recommended for the best 360° spatial binaural experience.",
    "opt_format_mp3": "🎵 MP3 (Universal Standard)",
    "opt_format_m4a": "🍎 M4A (Apple AAC High Quality)",
    "opt_format_flac": "💎 FLAC (Lossless Studio Quality)",
    "opt_format_wav": "🎙️ WAV (Raw Studio Master)",
    "opt_format_mp4": "🎬 MP4 (Video - All Qualities)",
    "opt_quality_320": "⚡ 320 kbps (Ultra HD - Highest Quality)",
    "opt_quality_256": "✨ 256 kbps (High Quality)",
    "opt_quality_192": "🎵 192 kbps (Medium Quality)",
    "opt_quality_128": "📦 128 kbps (Standard - Smaller Size)",
    "opt_vquality_best": "🎬 Best Available (Up to 4K / 8K)",
    "opt_vquality_2160": "💎 4K Ultra HD (2160p)",
    "opt_vquality_1440": "✨ 2K QHD (1440p)",
    "opt_vquality_1080": "📺 Full HD (1080p)",
    "opt_vquality_720": "🎥 HD (720p)",
    "opt_vquality_480": "📱 SD (480p)",
    "opt_vquality_360": "⚡ 360p (Data Saver)",
    "opt_vquality_240": "📦 240p (Low)",
    "opt_vquality_144": "🪶 144p (Minimum)",
    "btn_play_audio": "▶️ Play",
    "btn_play_video": "🎬 Watch",
    "btn_meta_tags": "🏷️ Tags",
    "btn_boost_db": "🔊 +6dB",
    "btn_sync_item": "🍎 Sync",
    "opt_speed_unlimited": "🚀 Unlimited (Max Speed)",
    "opt_speed_3mb": "⚡ 3 MB/s (Balanced Fast)",
    "opt_speed_1mb": "🌐 1 MB/s (Quota Saver)",
    "opt_speed_500kb": "🐌 500 KB/s (Low Bandwidth)",
    "opt_eq_bass": "🔊 Bass Boost (Deep Low-End)",
    "opt_eq_vocal": "🎤 Vocal Clarity (Clean Vocals)",
    "opt_eq_rock": "🎸 Rock & Acoustic (Live Energy)",
    "opt_eq_electro": "⚡ Electronic / Dance (Punchy Beats)",
    "opt_eq_podcast": "🎙️ Podcast & Voice (Voice Isolation)",
    "opt_theme_dark": "🌌 Dark Glass (Default)",
    "opt_theme_oled": "🖤 OLED Black (Pure Pitch Black)",
    "opt_theme_light": "☀️ Light Modern",
    "setting_license_title": "Mazekty Pro",
    "setting_license_desc": "Unlocks search, the studio, transfers and scheduled downloads. Works without internet.",
    "modal_step1": "✓ Step 1: Open iPhone Camera and scan QR code.",
    "modal_step2": "✓ Step 2: Safari opens your instant web player.",
    "modal_step3": "✓ Step 3: Tap 'Download All ZIP' to save to iOS Files app, or stream in background!",
    "btn_done": "Done ✓",
    "splash_loading": "Initializing Mazekty Pro audio engine...",
    "splash_ready": "Welcome to Mazekty Pro",
    "loading_view": "Loading...",
    "sound_toggle_title": "Mute / Unmute Sound Effects",
  },
  "ar": {
    "license_active": "✓ مفعّل • {id}",
    "license_inactive": "مش مفعّل",
    "btn_enter_serial": "أدخل السيريال",
    "license_dialog_title": "تفعيل مزيكتي برو",
    "license_dialog_desc": "الصق السيريال كامل هنا.",
    "license_needed": "الميزة دي في نسخة البرو. الصق السيريال عشان تفتحها.",
    "btn_activate": "فعّل",
    "license_done": "🎉 البرو اتفعّل",
    "btn_more": "المزيد",
    "btn_versions": "نسخ معدّلة",
    "btn_rename": "✏️ تغيير الاسم",
    "btn_delete": "🗑️ حذف",
    "rename_desc": "النسخ المعدّلة من الملف وقوائم التشغيل هتتعدّل معاه.",
    "delete_desc": "«{name}» هيروح سلة المحذوفات ويتشال من قوائم التشغيل.",
    "delete_done": "اتنقل لسلة المحذوفات",
    "player_prev": "السابق",
    "player_next": "التالي",
    "trim_bad_range": "وقت النهاية لازم يكون بعد وقت البداية.",
    "tool_saved": "✓ اتحفظ: {file}",
    "tool_failed": "حصلت مشكلة. جرّب تاني.",
    "merge_pick_two": "اختار مقطعين مختلفين للدمج.",
    "stems_done": "✓ اتحفظ 4 مسارات: الغناء والموسيقى والبيس والإيقاع",
    "identify_searching": "بدوّر...",
    "identify_none": "مفيش نتيجة. جرّب تغيّر اسم الملف لـ «الفنان - الأغنية».",
    "tags_saved": "✓ اتحفظ",
    "update_available_title": "يتوفر إصدار جديد من مزيكتي!",
    "btn_update_now": "تحديث وتثبيت الآن 🚀",
    "btn_check_updates": "التحقق الآن",
    "setting_updates_title": "تحديثات التطبيق التلقائية (Auto-Update)",
    "setting_updates_desc": "التحقق التلقائي من تحديثات GitHub وتثبيتها بسلاسة دون فقدان إعداداتك وموسيقاك.",
    "setting_cookies_title": "كوكيز يوتيوب لتجاوز الحظر (YouTube Bot Bypass)",
    "setting_cookies_desc": "تجاوز رسالة 'Sign in to confirm you are not a bot' وتحميل الفيديوهات المحمية عبر ملف cookies.txt.",
    "btn_import_cookies": "استيراد cookies.txt",
    "auto_retry_end": "إعادة محاولة التحميلات الفاشلة تلقائياً في نهاية الطابور",
    "btn_denoise_execute": "تنقية وإزالة الضوضاء",
    "btn_identify_execute": "دوّر على البيانات",
    "btn_merge_execute": "دمج وتوليد ميكس الـ DJ",
    "btn_retry_failed": "إعادة محاولة الفاشل",
    "btn_retry_now": "إعادة المحاولة الآن 🔄",
    "btn_stems_execute": "بدء فصل المسارات الـ 4 فوراً",
    "clipboard_detected": "تم نسخ رابط وسائط جديد!",
    "clipboard_monitor": "المراقبة الذكية للحافظة التلقائية",
    "crossfade_duration": "مدة التداخل (Crossfade):",
    "denoise_desc": "إزالة وشيش الميكروفون وصفير الهواء والضوضاء الخلفية وتوضيح مخارج الحروف.",
    "denoise_hint": "💡 مثالي لتنقية التسجيلات الصوتية، المحاضرات، البودكاست، والملفات ذات الوشيش الخلفي.",
    "denoise_title": "منقي التشويش والضوضاء (Audio De-Noise)",
    "identify_desc": "بيدوّر باسم الأغنية على الفنان والألبوم والسنة. راجع النتيجة قبل ما تحفظها.",
    "identify_title": "جلب بيانات الأغنية",
    "merger_desc": "دمج أغنيتين أو أكثر مع انتقال انسيابي متداخل وتلاشي صوتي لتوليد ميكس مستمر.",
    "merger_title": "دمج التراكات وميكس الانتقال (DJ Crossfade)",
    "retry_modal_title": "تعديل الصيغة والجودة وإعادة المحاولة",
    "select_track1_label": "المقطع الأول:",
    "select_track2_label": "المقطع الثاني:",
    "sleep_timer_desc": "سيتم خفض الصوت تدريجياً وإيقاف المشغل تلقائياً بعد انقضاء الوقت:",
    "sleep_timer_title": "مؤقت النوم الذكي",
    "stems_desc": "فصل أي أغنية إلى 4 مسارات مستقلة: الغناء (Vocals)، الموسيقى (Music)، البيس (Bass)، والإيقاع (Drums).",
    "stems_title": "مفكك التراكات الصوتية (AI Stems Separator)",
    "supported_platforms": "المنصات المدعومة:",
    "vis_modal_title": "محلل الطيف الصوتي النيوني (Live Spectrum)",
    "lyrics_title": "كلمات الأغنية المتزامنة",
    "lyrics_loading": "جاري جلب الكلمات المتزامنة...",
    "lyrics_not_found": "لم يتم العثور على كلمات متزامنة لهذا التراك.",
    "lyrics_synced": "متزامن كاريوكي ✓",
    "lyrics_plain": "كلمات نصية",
    "btn_save_lrc": "حفظ كملف .lrc",
    "lrc_saved": "تم حفظ ملف الكلمات LRC بنجاح!",
    "btn_mini_player": "المشغل المصغر العائم",
    "btn_visualizer": "محلل الطيف الصوتي",
    "btn_sleep_timer": "مؤقت النوم",
    "sleep_timer_active": "مؤقت النوم نشط: متبقي {min} دقيقة",
    "sleep_timer_off": "تم إيقاف مؤقت النوم",
    "toast_download_now": "تحميل الآن",
    "toast_ignore": "تجاهل",
    "app_brand": "مزيكتي",
    "nav_downloader": "التحميل السريع",
    "nav_search": "البحث المباشر",
    "nav_library": "المكتبة الصوتية",
    "nav_videos": "مكتبة الفيديو",
    "nav_playlists": "قوائم التشغيل",
    "nav_studio": "استوديو برو",
    "videos_title": "مكتبة الفيديو والاستوديو المرئي",
    "videos_filter_placeholder": "ابحث في الفيديوهات المحملة...",
    "empty_videos": "لا توجد فيديوهات MP4 محملة حالياً.",
    "btn_video_extract_audio": "استخراج الصوت",
    "btn_video_compress": "ضغط 720p للسيارة/الموبايل",
    "video_trim_label": "قص فيديو (ثواني):",
    "btn_video_trim": "قص وحفظ MP4",
    "btn_sync_car_usb": "نقل لفلاشة السيارة",
    "playlists_list_title": "قوائم التشغيل",
    "playlist_create_placeholder": "اسم القائمة (مثلاً: السيارة، الجيم)...",
    "btn_create_playlist": "إنشاء",
    "empty_playlists": "أنشئ أول قائمة تشغيل لإدارتها وتشغيلها أو نقلها لفلاشة السيارة.",
    "select_playlist_prompt": "اختر قائمة تشغيل",
    "btn_play_all": "تشغيل الكل",
    "btn_shuffle": "عشوائي",
    "btn_add_to_playlist": "إضافة للقائمة",
    "empty_playlist_tracks": "اختر قائمة تشغيل أو أضف مقاطع صوتية وفيديوهات إليها.",
    "car_usb_title": "مزامنة فلاشة السيارة وذاكرة USB (صوت + فيديو + M3U)",
    "car_usb_subtitle": "كشف تلقائي لفلاشات USB ونقل مكتبة الأغاني والفيديوهات أو قوائم التشغيل بصيغ متوافقة مع شاشات ومسجلات السيارات",
    "btn_scan_usb": "فحص الفلاشات",
    "car_usb_drive_label": "فلاشة USB المكتشفة:",
    "car_usb_source_label": "اختر القوائم المطلوب مزامنتها (كل قائمة في مجلد مستقل):",
    "car_usb_mirror": "🔁 حذف ما أُزيل من القائمة من على الفلاشة",
    "btn_add_to_playlist_short": "➕ قائمة",
    "picker_title": "إضافة أغاني وفيديوهات من المكتبة",
    "picker_filter_placeholder": "ابحث...",
    "picker_select_all": "تحديد الكل",
    "picker_empty": "كل ملفات المكتبة موجودة في هذه القائمة بالفعل.",
    "usb_pick_source": "اختر قائمة تشغيل واحدة على الأقل للمزامنة.",
    "usb_pick_drive": "يرجى توصيل فلاشة USB أو اختيار مجلدها أولاً.",
    "usb_checking": "جاري فحص الفلاشة...",
    "usb_copying": "جاري نسخ {done} من {total} • {mb} من {total_mb} MB • {file}",
    "usb_confirm_delete": "المزامنة ستحذف {n} ملف من الفلاشة لأنها لم تعد في القوائم:",
    "usb_and_more": "...و {n} ملف آخر",
    "usb_confirm_continue": "هل تريد المتابعة؟",
    "usb_no_space": "المساحة على الفلاشة لا تكفي: المطلوب {need} MB والمتاح {free} MB.",
    "usb_done": "✅ الفلاشة متزامنة. نُسخ {copied} ({mb} MB)، أُعيدت تسمية {moved}، حُذف {deleted}، موجود من قبل {skipped}.",
    "usb_cancelled": "⏹️ توقفت المزامنة. نُسخ {copied} ملف، وشغّلها مرة أخرى لتكمل.",
    "usb_failed_files": "⚠️ تعذر نسخ {n}: {names}",
    "usb_missing_files": "⚠️ غير موجودة في مجلد التحميل ({n}): {names}",
    "usb_orphans": "ℹ️ ما زالت على الفلاشة من قوائم لم تعد موجودة هنا: {names}",
    "car_usb_all_library": "📚 كل المكتبة (أغاني + فيديوهات)",
    "car_usb_folder_label": "اسم المجلد على الفلاشة:",
    "car_usb_include_audio": "🎵 تضمين ملفات الصوت",
    "car_usb_include_videos": "🎬 تضمين الفيديوهات (MP4)",
    "car_usb_create_m3u": "📜 إنشاء ملف بلاي ليست (.m3u) للسيارة",
    "car_usb_preserve_order": "🔢 ترقيم الملفات للحفاظ على الترتيب (01 - ...)",
    "btn_sync_to_usb_now": "بدء النقل والمزامنة لفلاشة السيارة الآن",
    "nav_settings": "الإعدادات",
    "links_label": "روابط اليوتيوب (فيديو، بلاي ليست، أو عدة روابط):",
    "btn_paste": "📋 لصق من الحافظة",
    "btn_clear": "مسح",
    "format_label": "صيغة التحميل (Format):",
    "quality_label": "جودة الصوت (Bitrate):",
    "video_quality_label": "جودة الفيديو (Resolution):",
    "speed_limit_label": "محدد سرعة التنزيل:",
    "speed_unlimited": "🚀 بلا حدود (أقصى سرعة)",
    "embed_thumb": "دمج صورة الغلاف",
    "embed_meta": "دمج بيانات الميتا والوسوم",
    "skip_feature": "⚡ تخطي المكرر تلقائياً",
    "btn_analyze": "🔍 فحص الروابط / البلاي ليست",
    "btn_schedule": "جدولة التنزيل",
    "btn_download": "إضافة إلى الطابور وبدء التحميل",
    "preview_title": "نتائج فحص الروابط وقوائم التشغيل",
    "btn_select_all": "تحديد الكل",
    "btn_deselect_all": "إلغاء التحديد",
    "btn_close": "إغلاق",
    "range_label": "تحميل نطاق محدد من المقاطع:",
    "btn_apply_range": "تطبيق النطاق",
    "btn_download_selected": "تحميل المقاطع المحددة فقط",
    "queue_title": "طابور التنزيل والمتابعة اللحظية",
    "btn_pause_queue": "إيقاف مؤقت",
    "btn_resume_queue": "استئناف الطابور",
    "stat_total": "الإجمالي:",
    "stat_active": "قيد المعالجة:",
    "stat_done": "اكتمل:",
    "stat_skipped": "تم التخطي:",
    "stat_fail": "فشل:",
    "btn_clear_completed": "🧹 تنظيف",
    "empty_tasks": "لا توجد تنزيلات في الطابور حالياً. الصق الروابط واضغط 'إضافة إلى الطابور' ليبدأ السحر!",
    "search_banner_title": "البحث المباشر من داخل التطبيق",
    "search_banner_desc": "ابحث عن أي أغنية أو فنان أو ألبوم مباشرة بدون الحاجة لفتح المتصفح أو نسخ الروابط (مجاني وبدون أي مفاتيح API).",
    "btn_search_now": "بحث الآن",
    "search_prompt": "اكتب اسم ما تريد الاستماع إليه واضغط 'بحث الآن'",
    "library_title": "المكتبة الصوتية المحملة",
    "auto_refresh_badge": "تحديث تلقائي ⚡",
    "btn_export_m3u": "تصدير M3U",
    "btn_refresh": "🔄 تحديث",
    "btn_open_finder": "📂 فتح المجلد",
    "btn_browse_folder": "اختيار مجلد",
    "empty_library": "لا توجد ملفات في هذا المجلد حتى الآن.",
    "sort_date_desc": "📅 الأحدث إضافة",
    "sort_date_asc": "📅 الأقدم",
    "sort_name_asc": "🔤 أبجدياً (أ-ي)",
    "sort_size_desc": "💾 الأكبر حجماً",
    "trimmer_title": "قاص الصوت وصانع نغمات الآيفون",
    "trimmer_desc": "اقتطع جزءاً محدداً من الأغنية أو حوله إلى نغمة رنين للآيفون (.m4r).",
    "select_file_label": "اختر الملف المراد تقطيعه:",
    "start_sec_label": "البداية (بالثواني):",
    "end_sec_label": "النهاية (بالثواني):",
    "make_ringtone_label": "صنع نغمة رنين للآيفون بصيغة (.m4r)",
    "btn_trim_execute": "قص وحفظ التراك الآن",
    "enhancer_title": "موازنة الصوت وتضخيم البيس (Equalizer)",
    "enhancer_desc": "توحيد درجات الصوت وفق معايير الاستوديو وإبراز ترددات البيس الفخمة.",
    "loudnorm_label": "موازنة مستوى الصوت (Loudness EBU R128)",
    "bassboost_label": "تضخيم ترددات البيس الفخمة (Deep Bass Boost +6dB)",
    "btn_enhance_execute": "تحسين وحفظ نسخة الاستوديو",
    "vocal_remover_title": "عازل الصوت وصانع الكاريوكي",
    "vocal_remover_desc": "عزل صوت المغني والاحتفاظ بالموسيقى والآلات عبر تقنية إلغاء الطور الصوتي.",
    "btn_vocal_execute": "عزل الصوت وتوليد الكاريوكي",
    "pitch_shifter_title": "مغير طبقة الصوت وسرعة الإيقاع (Pitch & BPM)",
    "pitch_shifter_desc": "تغيير طبقة الصوت (Key) وسرعة الأغنية (Tempo) باحترافية.",
    "pitch_label": "طبقة النغمة (Semitones):",
    "speed_label": "سرعة التشغيل (Tempo):",
    "btn_pitch_execute": "تطبيق التعديلات وحفظ الماستر",
    "spatial_title": "مؤثر الصوت المكاني ثلاثي الأبعاد (8D Audio)",
    "spatial_desc": "توليد نغمات تدور 360 درجة حول الرأس بتأثير هيدفون ساحر.",
    "btn_spatial_execute": "تحويل إلى صوت 8D محيطي",
    "equalizer_title": "إكولايزر احترافي 10 قنوات (Graphic EQ)",
    "equalizer_desc": "إعدادات استوديو مسبقة التجهيز لضبط الترددات بدقة متناهية.",
    "eq_preset_label": "اختر الإعداد المسبق (Preset):",
    "btn_eq_execute": "تطبيق الإكولايزر وحفظ التراك",
    "silence_title": "حاذف الصمت الذكي (Smart Silence Remover)",
    "silence_desc": "كشف وقص فترات السكون الميتة في البداية والنهاية تلقائياً.",
    "btn_silence_execute": "تنظيف الصمت فوراً",
    "converter_title": "محول الصيغ الجماعي (Batch Audio Converter)",
    "converter_desc": "تحويل جميع ملفات المجلد إلى صيغة محددة دفعة واحدة.",
    "target_format_label": "اختر الصيغة المستهدفة للتحويل:",
    "btn_convert_execute": "تحويل كافة ملفات المكتبة الآن",
    "art_title": "مغير غلاف الألبوم بدقة عالية (Album Art)",
    "art_desc": "استبدال صورة غلاف الأغنية بأي صورة من جهازك بدقة متناهية.",
    "select_image_label": "اختر صورة الغلاف (JPG/PNG):",
    "btn_art_execute": "تثبيت صورة الغلاف في الملف",
    "applemusic_title": "مزامنة الآيفون وقوائم تشغيل Apple Music",
    "applemusic_desc": "إنشاء قوائم تشغيل مخصصة ونقل الأغاني مباشرة إلى الآيفون عبر Apple Music و Finder والـ Wi-Fi.",
    "btn_sync_now": "إضافة المقطع للبلاي ليست",
    "btn_sync_all": "مزامنة كل الأغاني للقائمة",
    "playlist_name_label": "اسم قائمة التشغيل (Playlist Name):",
    "btn_sync_finder": "مزامنة الآيفون (Finder/USB)",
    "btn_mobile_airsync": "نقل عبر QR Code والواي فاي",
    "btn_mobile_sync": "نقل للموبايل (QR Sync)",
    "mobile_sync_modal_title": "مزامنة ونقل الأغاني للآيفون والموبايل",
    "mobile_sync_hint": "امسح رمز الـ QR بكاميرا الآيفون لنقل وتشغيل البلاي ليست فوراً عبر نفس شبكة الواي فاي:",
    "mobile_url_label": "أو افتح هذا الرابط مباشرة من متصفح سفاري (Safari):",
    "setting_folder_title": "مجلد حفظ التنزيلات الدائم",
    "setting_folder_desc": "يتم تذكر هذا المجلد دائماً ولن يتغير عند إغلاق التطبيق.",
    "setting_theme_mode": "مظهر الواجهة (Theme Mode)",
    "setting_theme_mode_desc": "اختر مظهر الواجهة المفضل (زجاجي داكن، أسود OLED، أو فاتح عصري).",
    "setting_accent_title": "لون الإضاءة الرئيسي (Accent Color)",
    "setting_accent_desc": "خصص لون الأزرار والتوهج داخل التطبيق.",
    "setting_lang_title": "لغة التطبيق (App Language)",
    "setting_lang_desc": "اختر اللغة المفضلة للواجهة.",
    "setting_os_title": "نظام التشغيل والبيئة (Platform)",
    "setting_os_desc": "نظام التشغيل المكتشف ومحرك المعالجة الداخلي.",
    "status_connected": "متصل بالسيرفر ✓",
    "status_connecting": "جاري الاتصال...",
    "status_reconnecting": "جاري إعادة الاتصال...",
    "status_queued": "في الانتظار ⏳",
    "status_downloading": "جاري التحميل... ⚡",
    "status_converting": "تحويل الصوت... 🎛️",
    "status_completed": "تم بنجاح ✓",
    "status_skipped": "تم التخطي (موجود مسبقاً ⏭️)",
    "status_cancelled": "تم الإلغاء ✕",
    "status_failed": "فشل التحميل ❌",
    "tag_editor_title": "محرر وسوم ومعلومات الأغنية (ID3 Tags)",
    "tag_title_label": "عنوان الأغنية (Title):",
    "tag_artist_label": "اسم الفنان (Artist):",
    "tag_album_label": "الألبوم (Album):",
    "tag_year_label": "السنة (Year):",
    "tag_genre_label": "النوع (Genre):",
    "btn_save_tags": "💾 احفظ في الملف",
    "btn_cancel": "إلغاء",
    "schedule_modal_title": "جدولة التنزيل التلقائي",
    "schedule_desc": "حدد بعد كم دقيقة تريد أن يبدأ التطبيق بتحميل الروابط المكتوبة في خانة التنزيل (مفيد للتحميل الليلي وتوفير الباقة):",
    "schedule_delay_label": "البدء بعد (بالدقائق):",
    "btn_confirm_schedule": "تأكيد الجدولة ⏰",
    "nav_sync": "النقل والمزامنة",
    "sync_hero_title": "مركز النقل والمزامنة للهواتف (آيفون وأندرويد)",
    "sync_hero_desc": "نظام مزامنة متطور بدون أي اشتراكات أو أطراف خارجية: بث لاسلكي فوري عبر QR Code وشبكة Wi-Fi، إنشاء وتصدير قوائم التشغيل (Playlists)، والمزامنة السلكية مع Apple Music و Finder.",
    "sync_airsync_title": "المزامنة اللاسلكية الفورية (AirSync QR Code)",
    "sync_airsync_subtitle": "امسح الكود بكاميرا الآيفون لفتح المشغل والمحمل المخصص لـ Safari فوراً",
    "sync_apple_music_title": "مزامنة Apple Music وبلاي ليست مخصصة",
    "sync_apple_music_subtitle": "إضافة الأغاني مباشرة إلى تطبيق الموسيقى مع إنشاء قائمة تشغيل باسمك",
    "sync_finder_title": "المزامنة السلكية عبر كابل USB (أبل وأندرويد)",
    "sync_finder_subtitle": "كشف ومزامنة أجهزة الآيفون والأندرويد المتصلة عبر كابل Type-C",
    "sync_network_adapter": "عنوان الشبكة / Network IP:",
    "btn_download_zip_all": "تحميل كل الأغاني ملف مضغوط (ZIP للآيفون)",
    "sync_zip_hint": "يتم حفظه في مجلد التنزيلات وتطبيقات الآيفون (Files app) وفك ضغطه بنقرة واحدة بدون كمبيوتر.",
    "sync_guide_title": "خطوات الاستخدام على الآيفون 📱:",
    "step1_title": "الاتصال بنفس الشبكة:",
    "step1_desc": "تأكد أن الآيفون والكمبيوتر متصلان بنفس شبكة الـ Wi-Fi المنزلية.",
    "step2_title": "مسح كود الـ QR:",
    "step2_desc": "افتح كاميرا الآيفون الافتراضية ووجّهها إلى الكود أعلاه، ثم اضغط على الرابط الأصفر للفتح في Safari.",
    "step3_title": "التشغيل أو الحفظ:",
    "step3_desc": "استمتع بتشغيل الأغاني في الخلفية مع قفل الشاشة، أو اضغط 'تحميل ZIP' لنقل كل التراكات إلى تطبيق 'الملفات' (Files).",
    "sync_playlist_label": "اسم قائمة التشغيل (Playlist Name):",
    "quick_tags": "اقتراحات سريعة:",
    "btn_sync_all_playlist": "مزامنة كل المكتبة وإنشاء قائمة التشغيل",
    "sync_single_track_label": "أو اختر تراكاً محدداً لمزامنته فقط:",
    "select_file_placeholder": "-- اختر ملفاً صوتياً --",
    "btn_sync_single": "مزامنة التراك",
    "btn_scan_devices": "فحص الأجهزة",
    "checking_devices": "جاري فحص اتصال أجهزة أبل وأندرويد عبر USB...",
    "connect_cable_hint": "قم بتوصيل هاتفك بكابل Type-C أو Lightning لنقل الموسيقى مباشرة.",
    "btn_open_finder_sync": "مزامنة الآيفون (Finder)",
    "btn_sync_android_quick": "نقل للأندرويد",
    "btn_goto_sync_tab": "فتح لوحة النقل والمزامنة المستقلة 📱",
    "btn_copy": "نسخ",
    "btn_open": "فتح",
    "btn_ping": "فحص",
    "qr_loading": "جاري إنشاء كود QR فائق السرعة...",
    "lang_select_label": "اللغة / Language",
    "url_placeholder": "ضع الرابط هنا... فيديو، قائمة تشغيل (Playlist)، أو عدة روابط (كل رابط في سطر)...",
    "search_input_placeholder": "ابحث باسم الأغنية أو الفنان... (مثال: عمرو دياب، Adele، تراك هادئ)...",
    "library_filter_placeholder": "تصفية والبحث في الملفات بالاسم...",
    "tab_sync_playlist_placeholder": "مثال: Mazekty Top Hits",
    "range_to": "إلى",
    "pro_hero_title": "استوديو مزيكتي برو (Mazekty Pro Studio)",
    "pro_hero_subtitle": "أدوات هندسة وتحسين الصوت المتقدمة تعمل 100% محلياً على جهازك وبدون أي اشتراكات.",
    "spatial_hint": "💡 يُفضل الاستماع إلى ملفات الـ 8D باستخدام سماعات الرأس (Headphones) للحصول على أفضل تجربة ثلاثية الأبعاد.",
    "opt_format_mp3": "🎵 MP3 (الصوت القياسي العالمي)",
    "opt_format_m4a": "🍎 M4A (Apple AAC عالي النقاوة)",
    "opt_format_flac": "💎 FLAC (صوت نقي بدون فقد Lossless)",
    "opt_format_wav": "🎙️ WAV (جودة ستوديو خام Studio Master)",
    "opt_format_mp4": "🎬 MP4 (فيديو بجميع الجودات)",
    "opt_quality_320": "⚡ 320 kbps (أعلى جودة صوت - Ultra HD)",
    "opt_quality_256": "✨ 256 kbps (جودة ممتازة - High)",
    "opt_quality_192": "🎵 192 kbps (جودة جيدة - Medium)",
    "opt_quality_128": "📦 128 kbps (حجم أصغر - Standard)",
    "opt_vquality_best": "🎬 أعلى جودة متاحة (حتى 4K / 8K)",
    "opt_vquality_2160": "💎 4K Ultra HD (2160p)",
    "opt_vquality_1440": "✨ 2K QHD (1440p)",
    "opt_vquality_1080": "📺 Full HD (1080p)",
    "opt_vquality_720": "🎥 HD (720p)",
    "opt_vquality_480": "📱 SD (480p)",
    "opt_vquality_360": "⚡ 360p (توفير الباقة)",
    "opt_vquality_240": "📦 240p (جودة خفيفة)",
    "opt_vquality_144": "🪶 144p (أقل حجم)",
    "btn_play_audio": "▶️ تشغيل",
    "btn_play_video": "🎬 مشاهدة",
    "btn_meta_tags": "🏷️ ميتا",
    "btn_boost_db": "🔊 +6dB",
    "btn_sync_item": "🍎 مزامنة",
    "opt_speed_unlimited": "🚀 بلا حدود (أقصى سرعة)",
    "opt_speed_3mb": "⚡ 3 MB/s (سريع وموزون)",
    "opt_speed_1mb": "🌐 1 MB/s (متوسط للباقة)",
    "opt_speed_500kb": "🐌 500 KB/s (توفير الإنترنت)",
    "opt_eq_bass": "🔊 Bass Boost (تضخيم هائل للباس)",
    "opt_eq_vocal": "🎤 Vocal Clarity (صفاء ونقاوة صوت الغناء)",
    "opt_eq_rock": "🎸 Rock & Acoustic (طاقة وقوة الآلات الحية)",
    "opt_eq_electro": "⚡ Electronic / Dance (إيقاعات سريعة وواضحة)",
    "opt_eq_podcast": "🎙️ Podcast & Voice (عزل الضوضاء وإبراز الكلام)",
    "opt_theme_dark": "🌌 Dark Glass (الزجاجي الداكن الافتراضي)",
    "opt_theme_oled": "🖤 OLED Black (أسود نقي لشاشات ريتينا)",
    "opt_theme_light": "☀️ Light Modern (الفاتح العصري)",
    "setting_license_title": "مزيكتي برو",
    "setting_license_desc": "بيفتح البحث والاستوديو والنقل للأجهزة وجدولة التحميل. التفعيل من غير إنترنت.",
    "modal_step1": "✓ الخطوة 1: افتح كاميرا الآيفون وامسح الرمز.",
    "modal_step2": "✓ الخطوة 2: ستفتح صفحة البلاي ليست في Safari.",
    "modal_step3": "✓ الخطوة 3: اضغط 'تحميل الكل ZIP' لتنتقل الأغاني لتطبيق Files بالآيفون، أو شغّل البلاي ليست في الخلفية!",
    "btn_done": "تم الإغلاق ✓",
    "splash_loading": "جاري تهيئة النظام والمحرك الصوتي...",
    "splash_ready": "مرحباً بك في مزيكتي برو",
    "loading_view": "جاري التحميل...",
    "sound_toggle_title": "كتم / تشغيل المؤثرات",
  },
  "es": {
    "update_available_title": "¡Nueva actualización de Mazekty Pro disponible!",
    "btn_update_now": "Actualizar e instalar ahora 🚀",
    "btn_check_updates": "Buscar ahora",
    "setting_updates_title": "Actualizaciones automáticas",
    "setting_updates_desc": "Busca y descarga versiones nuevas desde GitHub sin perder tus ajustes.",
    "setting_cookies_title": "Cookies de YouTube (contra el bloqueo de bots)",
    "setting_cookies_desc": "Usa cookies.txt cuando un vídeo pida iniciar sesión para confirmar que no eres un bot.",
    "btn_import_cookies": "Importar cookies.txt",
    "nav_videos": "Vídeos",
    "nav_playlists": "Listas",
    "videos_title": "Biblioteca y edición de vídeo",
    "videos_filter_placeholder": "Buscar en los vídeos MP4 descargados...",
    "empty_videos": "Aún no hay vídeos MP4 descargados.",
    "btn_video_extract_audio": "Extraer audio",
    "btn_video_compress": "Comprimir a 720p (coche/móvil)",
    "video_trim_label": "Recortar vídeo (segundos):",
    "btn_video_trim": "Recortar y guardar MP4",
    "btn_sync_car_usb": "Pasar al USB del coche",
    "playlists_list_title": "Listas de reproducción",
    "playlist_create_placeholder": "Nombre de la lista (p. ej. Coche, Gimnasio)...",
    "btn_create_playlist": "Crear",
    "empty_playlists": "Crea tu primera lista para organizar, reproducir o pasar música a un USB.",
    "select_playlist_prompt": "Elige una lista",
    "btn_play_all": "Reproducir todo",
    "btn_shuffle": "Aleatorio",
    "btn_add_to_playlist": "Añadir a una lista",
    "empty_playlist_tracks": "Elige una lista o añádele canciones y vídeos.",
    "car_usb_title": "Sincronizar USB del coche (audio + vídeo + M3U)",
    "car_usb_subtitle": "Detecta la memoria USB y copia tu biblioteca o tus listas, listas para la radio del coche.",
    "btn_scan_usb": "Buscar memorias USB",
    "car_usb_drive_label": "Memoria USB detectada:",
    "car_usb_source_label": "Elige las listas que quieres sincronizar (cada una en su carpeta):",
    "car_usb_mirror": "🔁 Quitar del USB lo que se quitó de la lista",
    "btn_add_to_playlist_short": "➕ Lista",
    "picker_title": "Añadir canciones y vídeos de la biblioteca",
    "picker_filter_placeholder": "Buscar...",
    "picker_select_all": "Seleccionar todo",
    "picker_empty": "Todo lo de la biblioteca ya está en esta lista.",
    "usb_pick_source": "Elige al menos una lista para sincronizar.",
    "usb_pick_drive": "Conecta primero una memoria USB o elige su carpeta.",
    "usb_checking": "Comprobando la memoria...",
    "usb_copying": "Copiando {done} de {total} • {mb} de {total_mb} MB • {file}",
    "usb_confirm_delete": "Se borrarán del USB {n} archivo(s) que ya no están en las listas:",
    "usb_and_more": "...y {n} más",
    "usb_confirm_continue": "¿Continuar?",
    "usb_no_space": "No hay espacio en el USB: hacen falta {need} MB y hay {free} MB libres.",
    "usb_done": "✅ USB sincronizado. Copiados {copied} ({mb} MB), renombrados {moved}, borrados {deleted}, ya estaban {skipped}.",
    "usb_cancelled": "⏹️ Sincronización detenida. Se copiaron {copied} archivo(s); repítela para continuar.",
    "usb_failed_files": "⚠️ No se pudieron copiar {n}: {names}",
    "usb_missing_files": "⚠️ No están en la carpeta de descargas ({n}): {names}",
    "usb_orphans": "ℹ️ En el USB quedan listas que ya no existen aquí: {names}",
    "car_usb_all_library": "📚 Toda la biblioteca (audio + vídeos)",
    "car_usb_folder_label": "Nombre de la carpeta en el USB:",
    "car_usb_include_audio": "🎵 Incluir audio",
    "car_usb_include_videos": "🎬 Incluir vídeos (MP4)",
    "car_usb_create_m3u": "📜 Crear lista .m3u para el coche",
    "car_usb_preserve_order": "🔢 Numerar los archivos para mantener el orden (01 - ...)",
    "btn_sync_to_usb_now": "Pasar al USB ahora",
    "video_quality_label": "Calidad de vídeo (resolución):",
    "btn_sync_android_quick": "Pasar a Android",
    "opt_vquality_best": "🎬 La mejor disponible (hasta 4K / 8K)",
    "opt_vquality_2160": "💎 4K Ultra HD (2160p)",
    "opt_vquality_1440": "✨ 2K QHD (1440p)",
    "opt_vquality_1080": "📺 Full HD (1080p)",
    "opt_vquality_720": "🎥 HD (720p)",
    "opt_vquality_480": "📱 SD (480p)",
    "opt_vquality_360": "⚡ 360p (ahorro de datos)",
    "opt_vquality_240": "📦 240p (baja)",
    "opt_vquality_144": "🪶 144p (mínima)",
    "btn_play_audio": "▶️ Reproducir",
    "btn_play_video": "🎬 Ver",
    "btn_meta_tags": "🏷️ Datos",
    "btn_boost_db": "🔊 +6dB",
    "btn_sync_item": "🍎 Sincronizar",
    "license_active": "✓ Activo • {id}",
    "license_inactive": "Sin activar",
    "btn_enter_serial": "Introducir serial",
    "license_dialog_title": "Activar Mazekty Pro",
    "license_dialog_desc": "Pega aquí el serial completo.",
    "license_needed": "Esta función es de Pro. Pega tu serial para abrirla.",
    "btn_activate": "Activar",
    "license_done": "🎉 Pro está activo",
    "btn_more": "Más",
    "btn_versions": "Versiones",
    "btn_rename": "✏️ Renombrar",
    "btn_delete": "🗑️ Eliminar",
    "rename_desc": "También se actualizan sus versiones editadas y tus listas.",
    "delete_desc": "\"{name}\" irá a la papelera y saldrá de tus listas.",
    "delete_done": "Movido a la papelera",
    "player_prev": "Anterior",
    "player_next": "Siguiente",
    "trim_bad_range": "El final debe ser posterior al inicio.",
    "tool_saved": "✓ Guardado: {file}",
    "tool_failed": "Algo salió mal. Inténtalo de nuevo.",
    "merge_pick_two": "Elige dos pistas distintas para unir.",
    "stems_done": "✓ 4 pistas guardadas: voz, música, bajo y batería",
    "identify_searching": "Buscando...",
    "identify_none": "Sin resultados. Prueba a renombrar el archivo como \"Artista - Canción\".",
    "tags_saved": "✓ Guardado",
    "auto_retry_end": "Reintentar descargas fallidas al final de la cola",
    "btn_denoise_execute": "Limpiar y Reducir Ruido",
    "btn_identify_execute": "Buscar datos",
    "btn_merge_execute": "Mezclar y Crear Mix DJ",
    "btn_retry_failed": "Reintentar Fallidos",
    "btn_retry_now": "Reintentar Ahora 🔄",
    "btn_stems_execute": "Extraer 4 Pistas Ahora",
    "clipboard_detected": "¡Enlace de música copiado!",
    "clipboard_monitor": "Monitor Inteligente de Portapapeles",
    "crossfade_duration": "Duración de Transición:",
    "denoise_desc": "Elimina siseos y ruidos de fondo para voces claras.",
    "denoise_hint": "💡 Ideal para grabaciones de voz, podcasts y archivos con ruido.",
    "denoise_title": "Filtro Reductor de Ruido",
    "identify_desc": "Busca por el nombre de la canción el artista, álbum y año. Revisa el resultado antes de guardar.",
    "identify_title": "Obtener datos de la canción",
    "merger_desc": "Une dos canciones con suave transición crossfade.",
    "merger_title": "Mezclador de Audio y Crossfade",
    "retry_modal_title": "Cambiar Formato / Calidad y Reintentar",
    "select_track1_label": "Primera Pista:",
    "select_track2_label": "Segunda Pista:",
    "sleep_timer_desc": "El volumen disminuirá gradualmente hasta pausar:",
    "sleep_timer_title": "Temporizador de Apagado",
    "stems_desc": "Divide cualquier canción en 4 pistas: Voz, Música, Bajo y Batería.",
    "stems_title": "Separador de Pistas AI (4 Stems)",
    "supported_platforms": "Plataformas Compatibles:",
    "vis_modal_title": "Visualizador de Espectro Neón",
    "lyrics_title": "Letras Sincronizadas",
    "lyrics_loading": "Buscando letras sincronizadas...",
    "lyrics_not_found": "No se encontraron letras sincronizadas.",
    "lyrics_synced": "Karaoke Sincronizado ✓",
    "lyrics_plain": "Letra en Texto",
    "btn_save_lrc": "Guardar archivo .lrc",
    "lrc_saved": "¡Archivo LRC guardado con éxito!",
    "btn_mini_player": "Mini Reproductor Flotante",
    "btn_visualizer": "Visualizador de Espectro",
    "btn_sleep_timer": "Temporizador de Sueño",
    "sleep_timer_active": "Temporizador activo: {min}m restantes",
    "sleep_timer_off": "Temporizador desactivado",
    "toast_download_now": "Descargar Ahora",
    "toast_ignore": "Descartar",
    "app_brand": "Mazekty",
    "nav_downloader": "Descargador",
    "nav_search": "Búsqueda Directa",
    "nav_library": "Biblioteca de Audio",
    "nav_studio": "Estudio Pro",
    "nav_sync": "Transferir y Sincronizar",
    "nav_settings": "Configuración",
    "links_label": "Enlaces de YouTube (Video, Lista o Múltiples URLs):",
    "btn_paste": "📋 Pegar",
    "btn_clear": "Limpiar",
    "format_label": "Formato de descarga:",
    "quality_label": "Calidad de audio (Bitrate):",
    "speed_limit_label": "Límite de velocidad:",
    "speed_unlimited": "🚀 Ilimitado (Máxima velocidad)",
    "embed_thumb": "Incrustar portada",
    "embed_meta": "Incrustar metadatos ID3",
    "skip_feature": "⚡ Omitir duplicados",
    "btn_analyze": "🔍 Analizar enlaces",
    "btn_schedule": "Programar descarga",
    "btn_download": "Añadir a la cola y descargar",
    "preview_title": "Análisis de URLs y pistas",
    "btn_select_all": "Seleccionar todo",
    "btn_deselect_all": "Deseleccionar todo",
    "btn_close": "Cerrar",
    "range_label": "Rango de pistas a descargar:",
    "btn_apply_range": "Aplicar rango",
    "btn_download_selected": "Descargar seleccionados",
    "queue_title": "Cola de descarga en tiempo real",
    "btn_pause_queue": "Pausar cola",
    "btn_resume_queue": "Reanudar cola",
    "stat_total": "Total:",
    "stat_active": "En progreso:",
    "stat_done": "Completado:",
    "stat_skipped": "Omitido:",
    "stat_fail": "Fallido:",
    "btn_clear_completed": "🧹 Limpiar",
    "empty_tasks": "No hay descargas en la cola.",
    "search_banner_title": "Búsqueda directa",
    "search_banner_desc": "Busca cualquier canción, artista o álbum sin abrir el navegador.",
    "btn_search_now": "Buscar ahora",
    "search_prompt": "Escribe lo que deseas escuchar y presiona Buscar ahora",
    "library_title": "Biblioteca de audio",
    "auto_refresh_badge": "Actualización automática ⚡",
    "btn_export_m3u": "Exportar M3U",
    "btn_refresh": "🔄 Actualizar",
    "btn_open_finder": "📂 Abrir carpeta",
    "btn_browse_folder": "Examinar",
    "empty_library": "No hay archivos en esta carpeta todavía.",
    "sort_date_desc": "📅 Más reciente",
    "sort_date_asc": "📅 Más antiguo",
    "sort_name_asc": "🔤 Alfabético (A-Z)",
    "sort_size_desc": "💾 Mayor tamaño",
    "trimmer_title": "Cortador de audio y tonos",
    "trimmer_desc": "Recorta fragmentos o expórtalos como tonos de iPhone (.m4r).",
    "select_file_label": "Seleccionar archivo:",
    "start_sec_label": "Inicio (seg):",
    "end_sec_label": "Fin (seg):",
    "make_ringtone_label": "Crear tono de iPhone (.m4r)",
    "btn_trim_execute": "Recortar y guardar",
    "enhancer_title": "Normalizador de volumen y realce de graves",
    "enhancer_desc": "Estandariza volumen EBU R128 y potencia graves +6dB.",
    "loudnorm_label": "Normalización de volumen (EBU R128)",
    "bassboost_label": "Refuerzo de graves (+6dB Punch)",
    "btn_enhance_execute": "Mejorar audio",
    "vocal_remover_title": "Eliminador de voz y Karaoke",
    "vocal_remover_desc": "Aísla música instrumental cancelando voces estéreo.",
    "btn_vocal_execute": "Generar Karaoke",
    "pitch_shifter_title": "Cambiador de tono y tempo (Pitch & BPM)",
    "pitch_shifter_desc": "Modifica tono musical y velocidad sin pérdidas.",
    "pitch_label": "Tono (semitonos):",
    "speed_label": "Velocidad (Tempo):",
    "btn_pitch_execute": "Aplicar cambios",
    "spatial_title": "Audio espacial 8D",
    "spatial_desc": "Audio envolvente 360° para auriculares.",
    "btn_spatial_execute": "Convertir a audio 8D",
    "equalizer_title": "Ecualizador gráfico de 10 bandas",
    "equalizer_desc": "Preajustes de estudio profesionales.",
    "eq_preset_label": "Preajuste:",
    "btn_eq_execute": "Aplicar ecualizador",
    "silence_title": "Eliminador de silencios",
    "silence_desc": "Elimina silencios muertos al inicio y fin.",
    "btn_silence_execute": "Limpiar silencios",
    "converter_title": "Conversor por lotes",
    "converter_desc": "Convierte toda la carpeta al formato elegido.",
    "target_format_label": "Formato de destino:",
    "btn_convert_execute": "Convertir todo",
    "art_title": "Reemplazador de carátulas",
    "art_desc": "Incrusta imágenes de alta resolución en las canciones.",
    "select_image_label": "Elegir portada (JPG/PNG):",
    "btn_art_execute": "Incrustar carátula",
    "applemusic_title": "Sincronización con Apple Music y iPhone",
    "applemusic_desc": "Sincroniza pistas con Apple Music y transfiere vía Wi-Fi o USB.",
    "btn_sync_now": "Sincronizar pista",
    "btn_sync_all": "Sincronizar todo a lista",
    "playlist_name_label": "Nombre de lista de reproducción:",
    "btn_sync_finder": "Sincronizar con Finder",
    "btn_mobile_airsync": "Transferir vía QR",
    "btn_mobile_sync": "Móvil (QR)",
    "mobile_sync_modal_title": "Sincronizar con iPhone y móvil",
    "mobile_sync_hint": "Escanea el código QR con el iPhone para reproducir o descargar:",
    "mobile_url_label": "O abre en Safari:",
    "setting_folder_title": "Carpeta de descargas",
    "setting_folder_desc": "Ubicación persistente de tus archivos.",
    "setting_theme_mode": "Modo de tema",
    "setting_theme_mode_desc": "Aspecto visual de la aplicación.",
    "setting_accent_title": "Color de acento",
    "setting_accent_desc": "Personaliza colores de realce.",
    "setting_lang_title": "Idioma de la aplicación",
    "setting_lang_desc": "Elige tu idioma preferido.",
    "setting_os_title": "Sistema y entorno",
    "setting_os_desc": "Plataforma detectada y motor de procesamiento.",
    "status_connected": "Conectado al servidor ✓",
    "status_connecting": "Conectando...",
    "status_reconnecting": "Reconectando...",
    "status_queued": "En cola ⏳",
    "status_downloading": "Descargando... ⚡",
    "status_converting": "Procesando... 🎛️",
    "status_completed": "Completado ✓",
    "status_skipped": "Omitido ⏭️",
    "status_cancelled": "Cancelado ✕",
    "status_failed": "Error ❌",
    "tag_editor_title": "Editor de etiquetas ID3",
    "tag_title_label": "Título:",
    "tag_artist_label": "Artista:",
    "tag_album_label": "Álbum:",
    "tag_year_label": "Año:",
    "tag_genre_label": "Género:",
    "btn_save_tags": "💾 Guardar en el archivo",
    "btn_cancel": "Cancelar",
    "schedule_modal_title": "Programar descarga",
    "schedule_desc": "Minutos hasta iniciar la descarga automáticamente:",
    "schedule_delay_label": "Iniciar en (minutos):",
    "btn_confirm_schedule": "Confirmar ⏰",
    "sync_hero_title": "Centro de transferencia y sincronización (iOS y Android)",
    "sync_hero_desc": "Transmisión inalámbrica AirSync por QR, listas de Apple Music y sincronización USB por Finder.",
    "sync_airsync_title": "AirSync Inalámbrico Instantáneo (QR)",
    "sync_airsync_subtitle": "Escanea con la cámara del iPhone para abrir el reproductor en Safari",
    "sync_apple_music_title": "Sincronización con Apple Music",
    "sync_apple_music_subtitle": "Añade pistas directamente y genera listas de reproducción",
    "sync_finder_title": "Sincronización por cable USB (macOS Finder)",
    "sync_finder_subtitle": "Detecta y sincroniza dispositivos iPhone y iPad",
    "sync_network_adapter": "Interfaz de red / IP:",
    "btn_download_zip_all": "Descargar todo como ZIP (App Archivos de iPhone)",
    "sync_zip_hint": "Se guarda en la app Archivos de iOS y se descomprime en 1 toque.",
    "sync_guide_title": "Guía rápida para iPhone 📱:",
    "step1_title": "Mismo Wi-Fi:",
    "step1_desc": "Conecta el iPhone y la computadora a la misma red Wi-Fi.",
    "step2_title": "Escanear QR:",
    "step2_desc": "Abre la cámara de iOS y toca el enlace amarillo para abrir Safari.",
    "step3_title": "Reproducir o guardar:",
    "step3_desc": "Reproduce en segundo plano con pantalla bloqueada o descarga el ZIP.",
    "sync_playlist_label": "Nombre de la lista:",
    "quick_tags": "Sugerencias:",
    "btn_sync_all_playlist": "Sincronizar biblioteca y crear lista",
    "sync_single_track_label": "O sincroniza una pista individual:",
    "select_file_placeholder": "-- Seleccionar archivo --",
    "btn_sync_single": "Sincronizar pista",
    "btn_scan_devices": "Escanear dispositivos",
    "checking_devices": "Buscando dispositivos Apple vía USB...",
    "connect_cable_hint": "Conecta el iPhone mediante cable Lightning o Type-C.",
    "btn_open_finder_sync": "Abrir sincronización de iPhone en Finder",
    "btn_goto_sync_tab": "Abrir pestaña de Transferir y Sincronizar 📱",
    "btn_copy": "Copiar",
    "btn_open": "Abrir",
    "btn_ping": "Probar",
    "qr_loading": "Generando código QR...",
    "lang_select_label": "Idioma / Language",
    "url_placeholder": "Pega los enlaces aquí... Video, lista de reproducción o varias URLs (una por línea)...",
    "search_input_placeholder": "Buscar por canción o artista... (ej. Adele, Coldplay)...",
    "library_filter_placeholder": "Filtrar pistas por nombre...",
    "tab_sync_playlist_placeholder": "ej. Mazekty Top Hits",
    "range_to": "a",
    "pro_hero_title": "Estudio Mazekty Pro",
    "pro_hero_subtitle": "Herramientas de ingeniería de audio avanzadas que se ejecutan 100% en local sin suscripciones.",
    "spatial_hint": "💡 Se recomiendan auriculares para una experiencia espacial 360° inmersiva.",
    "opt_format_mp3": "🎵 MP3 (Estándar universal)",
    "opt_format_m4a": "🍎 M4A (Apple AAC alta calidad)",
    "opt_format_flac": "💎 FLAC (Calidad de estudio Lossless)",
    "opt_format_wav": "🎙️ WAV (Master de estudio sin comprimir)",
    "opt_format_mp4": "🎬 MP4 (Video y audio HD)",
    "opt_quality_320": "⚡ 320 kbps (Calidad máxima - Ultra HD)",
    "opt_quality_256": "✨ 256 kbps (Calidad alta)",
    "opt_quality_192": "🎵 192 kbps (Calidad media)",
    "opt_quality_128": "📦 128 kbps (Estándar - Menor tamaño)",
    "opt_speed_unlimited": "🚀 Ilimitado (Máxima velocidad)",
    "opt_speed_3mb": "⚡ 3 MB/s (Rápido y equilibrado)",
    "opt_speed_1mb": "🌐 1 MB/s (Ahorro de datos)",
    "opt_speed_500kb": "🐌 500 KB/s (Bajo consumo)",
    "opt_eq_bass": "🔊 Bass Boost (Refuerzo de graves)",
    "opt_eq_vocal": "🎤 Vocal Clarity (Claridad de voz)",
    "opt_eq_rock": "🎸 Rock & Acoustic (Energía en vivo)",
    "opt_eq_electro": "⚡ Electronic / Dance (Ritmos potentes)",
    "opt_eq_podcast": "🎙️ Podcast & Voice (Aislamiento de voz)",
    "opt_theme_dark": "🌌 Dark Glass (Predeterminado)",
    "opt_theme_oled": "🖤 OLED Black (Negro puro)",
    "opt_theme_light": "☀️ Light Modern (Claro moderno)",
    "setting_license_title": "Mazekty Pro",
    "setting_license_desc": "Desbloquea la búsqueda, el estudio, las transferencias y las descargas programadas. Funciona sin internet.",
    "modal_step1": "✓ Paso 1: Abre la cámara del iPhone y escanea el código QR.",
    "modal_step2": "✓ Paso 2: Safari abrirá el reproductor web al instante.",
    "modal_step3": "✓ Paso 3: Toca 'Descargar todo en ZIP' para guardar en Archivos, o reproduce en segundo plano.",
    "btn_done": "Hecho ✓",
    "splash_loading": "Iniciando motor de audio Mazekty Pro...",
    "splash_ready": "Bienvenido a Mazekty Pro",
    "loading_view": "Cargando...",
    "sound_toggle_title": "Silenciar / Activar sonido",
  },
  "fr": {
    "update_available_title": "Nouvelle mise à jour de Mazekty Pro disponible !",
    "btn_update_now": "Mettre à jour maintenant 🚀",
    "btn_check_updates": "Vérifier",
    "setting_updates_title": "Mises à jour automatiques",
    "setting_updates_desc": "Recherche et installe les nouvelles versions depuis GitHub en gardant vos réglages.",
    "setting_cookies_title": "Cookies YouTube (contre le blocage anti-robot)",
    "setting_cookies_desc": "Utilisez cookies.txt quand une vidéo demande de confirmer que vous n'êtes pas un robot.",
    "btn_import_cookies": "Importer cookies.txt",
    "nav_videos": "Vidéos",
    "nav_playlists": "Playlists",
    "videos_title": "Vidéothèque et montage",
    "videos_filter_placeholder": "Rechercher dans les vidéos MP4 téléchargées...",
    "empty_videos": "Aucune vidéo MP4 téléchargée pour l'instant.",
    "btn_video_extract_audio": "Extraire l'audio",
    "btn_video_compress": "Compresser en 720p (voiture/mobile)",
    "video_trim_label": "Couper la vidéo (secondes) :",
    "btn_video_trim": "Couper et enregistrer en MP4",
    "btn_sync_car_usb": "Copier sur la clé USB voiture",
    "playlists_list_title": "Playlists",
    "playlist_create_placeholder": "Nom de la playlist (ex. Voiture, Sport)...",
    "btn_create_playlist": "Créer",
    "empty_playlists": "Créez votre première playlist pour organiser, écouter ou copier sur une clé USB.",
    "select_playlist_prompt": "Choisissez une playlist",
    "btn_play_all": "Tout lire",
    "btn_shuffle": "Aléatoire",
    "btn_add_to_playlist": "Ajouter à une playlist",
    "empty_playlist_tracks": "Choisissez une playlist ou ajoutez-y des titres et des vidéos.",
    "car_usb_title": "Synchroniser la clé USB voiture (audio + vidéo + M3U)",
    "car_usb_subtitle": "Détecte la clé USB et copie votre bibliothèque ou vos playlists pour l'autoradio.",
    "btn_scan_usb": "Rechercher les clés USB",
    "car_usb_drive_label": "Clé USB détectée :",
    "car_usb_source_label": "Choisissez les playlists à synchroniser (un dossier chacune) :",
    "car_usb_mirror": "🔁 Retirer de la clé ce qui a été retiré de la playlist",
    "btn_add_to_playlist_short": "➕ Playlist",
    "picker_title": "Ajouter des titres et vidéos de la bibliothèque",
    "picker_filter_placeholder": "Rechercher...",
    "picker_select_all": "Tout sélectionner",
    "picker_empty": "Toute la bibliothèque est déjà dans cette playlist.",
    "usb_pick_source": "Choisissez au moins une playlist à synchroniser.",
    "usb_pick_drive": "Branchez d'abord une clé USB ou choisissez son dossier.",
    "usb_checking": "Vérification de la clé...",
    "usb_copying": "Copie {done} sur {total} • {mb} sur {total_mb} Mo • {file}",
    "usb_confirm_delete": "Cette synchronisation supprimera de la clé {n} fichier(s) absent(s) des playlists :",
    "usb_and_more": "...et {n} de plus",
    "usb_confirm_continue": "Continuer ?",
    "usb_no_space": "Espace insuffisant sur la clé : {need} Mo nécessaires, {free} Mo libres.",
    "usb_done": "✅ Clé synchronisée. Copiés {copied} ({mb} Mo), renommés {moved}, supprimés {deleted}, déjà présents {skipped}.",
    "usb_cancelled": "⏹️ Synchronisation arrêtée. {copied} fichier(s) copié(s) ; relancez-la pour continuer.",
    "usb_failed_files": "⚠️ Impossible de copier {n} : {names}",
    "usb_missing_files": "⚠️ Introuvables dans le dossier de téléchargement ({n}) : {names}",
    "usb_orphans": "ℹ️ Encore sur la clé, playlists qui n'existent plus ici : {names}",
    "car_usb_all_library": "📚 Toute la bibliothèque (audio + vidéos)",
    "car_usb_folder_label": "Nom du dossier sur la clé :",
    "car_usb_include_audio": "🎵 Inclure l'audio",
    "car_usb_include_videos": "🎬 Inclure les vidéos (MP4)",
    "car_usb_create_m3u": "📜 Créer une playlist .m3u pour la voiture",
    "car_usb_preserve_order": "🔢 Numéroter les fichiers pour garder l'ordre (01 - ...)",
    "btn_sync_to_usb_now": "Copier sur la clé maintenant",
    "video_quality_label": "Qualité vidéo (résolution) :",
    "btn_sync_android_quick": "Copier sur Android",
    "opt_vquality_best": "🎬 Meilleure disponible (jusqu'à 4K / 8K)",
    "opt_vquality_2160": "💎 4K Ultra HD (2160p)",
    "opt_vquality_1440": "✨ 2K QHD (1440p)",
    "opt_vquality_1080": "📺 Full HD (1080p)",
    "opt_vquality_720": "🎥 HD (720p)",
    "opt_vquality_480": "📱 SD (480p)",
    "opt_vquality_360": "⚡ 360p (économie de données)",
    "opt_vquality_240": "📦 240p (basse)",
    "opt_vquality_144": "🪶 144p (minimale)",
    "btn_play_audio": "▶️ Lire",
    "btn_play_video": "🎬 Regarder",
    "btn_meta_tags": "🏷️ Infos",
    "btn_boost_db": "🔊 +6dB",
    "btn_sync_item": "🍎 Synchroniser",
    "license_active": "✓ Actif • {id}",
    "license_inactive": "Non activé",
    "btn_enter_serial": "Saisir le numéro de série",
    "license_dialog_title": "Activer Mazekty Pro",
    "license_dialog_desc": "Collez ici le numéro de série complet.",
    "license_needed": "Cette fonction fait partie de Pro. Collez votre numéro de série pour l'ouvrir.",
    "btn_activate": "Activer",
    "license_done": "🎉 Pro est actif",
    "btn_more": "Plus",
    "btn_versions": "Versions",
    "btn_rename": "✏️ Renommer",
    "btn_delete": "🗑️ Supprimer",
    "rename_desc": "Ses versions modifiées et vos playlists sont aussi mises à jour.",
    "delete_desc": "« {name} » ira à la corbeille et sera retiré de vos playlists.",
    "delete_done": "Déplacé dans la corbeille",
    "player_prev": "Précédent",
    "player_next": "Suivant",
    "trim_bad_range": "La fin doit être après le début.",
    "tool_saved": "✓ Enregistré : {file}",
    "tool_failed": "Une erreur est survenue. Réessayez.",
    "merge_pick_two": "Choisissez deux titres différents à fusionner.",
    "stems_done": "✓ 4 pistes enregistrées : voix, musique, basse et batterie",
    "identify_searching": "Recherche...",
    "identify_none": "Aucun résultat. Essayez de renommer le fichier « Artiste - Titre ».",
    "tags_saved": "✓ Enregistré",
    "auto_retry_end": "Réessayer les échecs à la fin de la file d'attente",
    "btn_denoise_execute": "Nettoyer et Débruiter",
    "btn_identify_execute": "Chercher les infos",
    "btn_merge_execute": "Fusionner et Mixer (DJ)",
    "btn_retry_failed": "Réessayer Tous les Échecs",
    "btn_retry_now": "Réessayer Maintenant 🔄",
    "btn_stems_execute": "Extraire les 4 Pistes",
    "clipboard_detected": "Lien musical copié détecté !",
    "clipboard_monitor": "Surveillance Intelligente du Presse-papiers",
    "crossfade_duration": "Durée du Fondu Enchaîné :",
    "denoise_desc": "Supprime les souffles et bruits de fond pour des voix nettes.",
    "denoise_hint": "💡 Idéal pour voix, cours, podcasts et fichiers bruités.",
    "denoise_title": "Suppresseur de Bruit Audio",
    "identify_desc": "Cherche l'artiste, l'album et l'année d'après le nom du titre. Vérifiez avant d'enregistrer.",
    "identify_title": "Récupérer les infos du titre",
    "merger_desc": "Fusionne deux pistes audio avec fondu enchaîné harmonieux.",
    "merger_title": "Fusion Audio et Fondu Enchaîné",
    "retry_modal_title": "Modifier Format / Qualité et Réessayer",
    "select_track1_label": "Première Piste :",
    "select_track2_label": "Deuxième Piste :",
    "sleep_timer_desc": "Le volume diminuera graduellement avant l'arrêt complet :",
    "sleep_timer_title": "Minuteur de Sommeil",
    "stems_desc": "Sépare en 4 pistes indépendantes : Voix, Musique, Basse, Batterie.",
    "stems_title": "Séparateur de Pistes IA (4 Stems)",
    "supported_platforms": "Plateformes Compatibles :",
    "vis_modal_title": "Visualiseur de Spectre Néon",
    "lyrics_title": "Paroles Synchronisées",
    "lyrics_loading": "Recherche des paroles karaoké...",
    "lyrics_not_found": "Aucune parole synchronisée trouvée.",
    "lyrics_synced": "Karaoké Synchronisé ✓",
    "lyrics_plain": "Paroles Brutes",
    "btn_save_lrc": "Enregistrer Fichier .lrc",
    "lrc_saved": "Fichier LRC enregistré avec succès !",
    "btn_mini_player": "Mini Lecteur Flottant",
    "btn_visualizer": "Visualiseur de Spectre",
    "btn_sleep_timer": "Minuteur de Veille",
    "sleep_timer_active": "Minuteur actif : {min}m restantes",
    "sleep_timer_off": "Minuteur de veille désactivé",
    "toast_download_now": "Télécharger Maintenant",
    "toast_ignore": "Ignorer",
    "app_brand": "Mazekty",
    "nav_downloader": "Téléchargeur",
    "nav_search": "Recherche Directe",
    "nav_library": "Bibliothèque Audio",
    "nav_studio": "Studio Pro",
    "nav_sync": "Transfert & Synchro",
    "nav_settings": "Paramètres",
    "links_label": "Liens YouTube (Vidéo, Playlist ou URLs multiples) :",
    "btn_paste": "📋 Coller",
    "btn_clear": "Effacer",
    "format_label": "Format de téléchargement :",
    "quality_label": "Qualité audio (Débit) :",
    "speed_limit_label": "Limite de vitesse :",
    "speed_unlimited": "🚀 Illimité (Vitesse maximale)",
    "embed_thumb": "Intégrer la pochette",
    "embed_meta": "Intégrer métadonnées ID3",
    "skip_feature": "⚡ Ignorer les doublons",
    "btn_analyze": "🔍 Analyser les liens",
    "btn_schedule": "Planifier",
    "btn_download": "Ajouter à la file et télécharger",
    "preview_title": "Analyse des liens et pistes",
    "btn_select_all": "Tout sélectionner",
    "btn_deselect_all": "Tout désélectionner",
    "btn_close": "Fermer",
    "range_label": "Plage de pistes à télécharger :",
    "btn_apply_range": "Appliquer",
    "btn_download_selected": "Télécharger la sélection",
    "queue_title": "File d'attente en temps réel",
    "btn_pause_queue": "Pause",
    "btn_resume_queue": "Reprendre",
    "stat_total": "Total :",
    "stat_active": "En cours :",
    "stat_done": "Terminé :",
    "stat_skipped": "Ignoré :",
    "stat_fail": "Échec :",
    "btn_clear_completed": "🧹 Nettoyer",
    "empty_tasks": "Aucun téléchargement en file d'attente.",
    "search_banner_title": "Recherche directe intégrée",
    "search_banner_desc": "Recherchez n'importe quel morceau, artiste ou album directement.",
    "btn_search_now": "Rechercher",
    "search_prompt": "Entrez votre recherche et cliquez sur Rechercher",
    "library_title": "Bibliothèque musicale",
    "auto_refresh_badge": "Actualisation auto ⚡",
    "btn_export_m3u": "Exporter M3U",
    "btn_refresh": "🔄 Actualiser",
    "btn_open_finder": "📂 Ouvrir le dossier",
    "btn_browse_folder": "Parcourir",
    "empty_library": "Aucun fichier dans ce dossier pour le moment.",
    "sort_date_desc": "📅 Plus récent",
    "sort_date_asc": "📅 Plus ancien",
    "sort_name_asc": "🔤 Alphabétique (A-Z)",
    "sort_size_desc": "💾 Plus volumineux",
    "trimmer_title": "Découpeur audio & sonneries",
    "trimmer_desc": "Découpez un extrait ou créez une sonnerie iPhone (.m4r).",
    "select_file_label": "Sélectionner un fichier :",
    "start_sec_label": "Début (s) :",
    "end_sec_label": "Fin (s) :",
    "make_ringtone_label": "Créer sonnerie iPhone (.m4r)",
    "btn_trim_execute": "Découper et enregistrer",
    "enhancer_title": "Normaliseur sonore & Bass Boost",
    "enhancer_desc": "Standardisation EBU R128 et amplification des basses.",
    "loudnorm_label": "Normalisation sonore (EBU R128)",
    "bassboost_label": "Boost des basses (+6dB Punch)",
    "btn_enhance_execute": "Améliorer le son",
    "vocal_remover_title": "Suppresseur de voix & Karaoké",
    "vocal_remover_desc": "Isolez les instruments par annulation de phase stéréo.",
    "btn_vocal_execute": "Générer Karaoké",
    "pitch_shifter_title": "Modificateur de tonalité & tempo",
    "pitch_shifter_desc": "Modifiez la tonalité et la vitesse sans altération.",
    "pitch_label": "Tonalité (demi-tons) :",
    "speed_label": "Vitesse (Tempo) :",
    "btn_pitch_execute": "Appliquer les réglages",
    "spatial_title": "Audio spatial 8D",
    "spatial_desc": "Son surround 360° immersif pour casque.",
    "btn_spatial_execute": "Convertir en 8D",
    "equalizer_title": "Égaliseur graphique 10 bandes",
    "equalizer_desc": "Préréglages de mastering studio professionnels.",
    "eq_preset_label": "Préréglage :",
    "btn_eq_execute": "Appliquer l'égaliseur",
    "silence_title": "Suppresseur de silence",
    "silence_desc": "Détecte et coupe automatiquement les silences.",
    "btn_silence_execute": "Nettoyer les silences",
    "converter_title": "Convertisseur par lots",
    "converter_desc": "Convertit l'ensemble du dossier vers le format choisi.",
    "target_format_label": "Format cible :",
    "btn_convert_execute": "Convertir tout",
    "art_title": "Remplacement de pochette",
    "art_desc": "Intégrez des pochettes d'album haute résolution.",
    "select_image_label": "Choisir l'image (JPG/PNG) :",
    "btn_art_execute": "Intégrer la pochette",
    "applemusic_title": "Synchronisation Apple Music & iPhone",
    "applemusic_desc": "Créez des playlists et synchronisez vers iPhone via Wi-Fi ou USB.",
    "btn_sync_now": "Synchroniser la piste",
    "btn_sync_all": "Synchroniser tout à la playlist",
    "playlist_name_label": "Nom de la playlist :",
    "btn_sync_finder": "Synchroniser avec Finder",
    "btn_mobile_airsync": "Transférer via QR",
    "btn_mobile_sync": "Mobile (QR)",
    "mobile_sync_modal_title": "Synchroniser avec iPhone & mobile",
    "mobile_sync_hint": "Scannez le QR code avec l'iPhone pour écouter ou télécharger :",
    "mobile_url_label": "Ou ouvrez dans Safari :",
    "setting_folder_title": "Dossier de téléchargement",
    "setting_folder_desc": "Emplacement mémorisé de vos fichiers.",
    "setting_theme_mode": "Thème visuel",
    "setting_theme_mode_desc": "Apparence de l'interface utilisateur.",
    "setting_accent_title": "Couleur d'accent",
    "setting_accent_desc": "Personnalisez la couleur des touches et reflets.",
    "setting_lang_title": "Langue de l'application",
    "setting_lang_desc": "Choisissez votre langue d'affichage.",
    "setting_os_title": "Système & environnement",
    "setting_os_desc": "Système d'exploitation et moteur audio local.",
    "status_connected": "Connecté au serveur ✓",
    "status_connecting": "Connexion en cours...",
    "status_reconnecting": "Reconnexion...",
    "status_queued": "En attente ⏳",
    "status_downloading": "Téléchargement... ⚡",
    "status_converting": "Conversion... 🎛️",
    "status_completed": "Terminé ✓",
    "status_skipped": "Ignoré ⏭️",
    "status_cancelled": "Annulé ✕",
    "status_failed": "Échec ❌",
    "tag_editor_title": "Éditeur de balises ID3",
    "tag_title_label": "Titre :",
    "tag_artist_label": "Artiste :",
    "tag_album_label": "Album :",
    "tag_year_label": "Année :",
    "tag_genre_label": "Genre :",
    "btn_save_tags": "💾 Enregistrer dans le fichier",
    "btn_cancel": "Annuler",
    "schedule_modal_title": "Programmer le téléchargement",
    "schedule_desc": "Délai en minutes avant le démarrage automatique :",
    "schedule_delay_label": "Démarrer après (minutes) :",
    "btn_confirm_schedule": "Confirmer ⏰",
    "sync_hero_title": "Centre de transfert et synchronisation (iOS et Android)",
    "sync_hero_desc": "AirSync sans fil par QR code, création de playlists Apple Music et synchronisation Finder USB.",
    "sync_airsync_title": "AirSync sans fil instantané (QR Code)",
    "sync_airsync_subtitle": "Scannez avec l'appareil photo de l'iPhone pour lancer le lecteur Safari",
    "sync_apple_music_title": "Synchronisation Apple Music & Playlists",
    "sync_apple_music_subtitle": "Ajoutez directement les morceaux et créez des playlists",
    "sync_finder_title": "Synchronisation câble USB (macOS Finder)",
    "sync_finder_subtitle": "Détecte et synchronise vos appareils iPhone et iPad",
    "sync_network_adapter": "Interface réseau / IP :",
    "btn_download_zip_all": "Tout télécharger en ZIP (App Fichiers iPhone)",
    "sync_zip_hint": "Enregistré dans l'app Fichiers d'iOS et décompressé en 1 geste.",
    "sync_guide_title": "Guide rapide pour iPhone 📱 :",
    "step1_title": "Même réseau Wi-Fi :",
    "step1_desc": "Connectez votre iPhone et votre Mac au même réseau Wi-Fi.",
    "step2_title": "Scanner le QR Code :",
    "step2_desc": "Ouvrez l'appareil photo iOS et touchez le lien jaune pour Safari.",
    "step3_title": "Écouter ou enregistrer :",
    "step3_desc": "Lecture continue écran verrouillé ou téléchargement ZIP complet.",
    "sync_playlist_label": "Nom de la playlist :",
    "quick_tags": "Suggestions rapides :",
    "btn_sync_all_playlist": "Synchroniser toute la bibliothèque",
    "sync_single_track_label": "Ou synchroniser un morceau précis :",
    "select_file_placeholder": "-- Sélectionner un fichier --",
    "btn_sync_single": "Synchroniser le morceau",
    "btn_scan_devices": "Rechercher appareils",
    "checking_devices": "Recherche d'appareils Apple connectés...",
    "connect_cable_hint": "Connectez votre iPhone avec un câble Lightning ou Type-C.",
    "btn_open_finder_sync": "Ouvrir la synchronisation dans Finder",
    "btn_goto_sync_tab": "Ouvrir l'onglet Transfert & Synchro 📱",
    "btn_copy": "Copier",
    "btn_open": "Ouvrir",
    "btn_ping": "Tester",
    "qr_loading": "Génération du QR Code...",
    "lang_select_label": "Langue / Language",
    "url_placeholder": "Collez les liens ici... Vidéo, playlist ou plusieurs URLs (une par ligne)...",
    "search_input_placeholder": "Rechercher par titre ou artiste... (ex: Adele, Coldplay)...",
    "library_filter_placeholder": "Filtrer les pistes par nom...",
    "tab_sync_playlist_placeholder": "ex: Mazekty Top Hits",
    "range_to": "à",
    "pro_hero_title": "Studio Mazekty Pro",
    "pro_hero_subtitle": "Outils audio avancés fonctionnant 100% localement sans abonnement.",
    "spatial_hint": "💡 Casque recommandé pour une expérience spatiale 360° optimale.",
    "opt_format_mp3": "🎵 MP3 (Standard universel)",
    "opt_format_m4a": "🍎 M4A (Apple AAC haute fidélité)",
    "opt_format_flac": "💎 FLAC (Qualité studio sans perte)",
    "opt_format_wav": "🎙️ WAV (Master studio brut)",
    "opt_format_mp4": "🎬 MP4 (Vidéo & Audio HD)",
    "opt_quality_320": "⚡ 320 kbps (Ultra HD - Qualité maximale)",
    "opt_quality_256": "✨ 256 kbps (Haute qualité)",
    "opt_quality_192": "🎵 192 kbps (Qualité moyenne)",
    "opt_quality_128": "📦 128 kbps (Standard - Fichier réduit)",
    "opt_speed_unlimited": "🚀 Illimité (Vitesse maximale)",
    "opt_speed_3mb": "⚡ 3 Mo/s (Rapide et équilibré)",
    "opt_speed_1mb": "🌐 1 Mo/s (Économie de données)",
    "opt_speed_500kb": "🐌 500 Ko/s (Basse consommation)",
    "opt_eq_bass": "🔊 Bass Boost (Basses profondes)",
    "opt_eq_vocal": "🎤 Vocal Clarity (Voix cristallines)",
    "opt_eq_rock": "🎸 Rock & Acoustic (Énergie scénique)",
    "opt_eq_electro": "⚡ Electronic / Dance (Rythmes percutants)",
    "opt_eq_podcast": "🎙️ Podcast & Voice (Isolation vocale)",
    "opt_theme_dark": "🌌 Dark Glass (Par défaut)",
    "opt_theme_oled": "🖤 OLED Black (Noir profond)",
    "opt_theme_light": "☀️ Light Modern (Clair moderne)",
    "setting_license_title": "Mazekty Pro",
    "setting_license_desc": "Débloque la recherche, le studio, les transferts et les téléchargements programmés. Fonctionne sans internet.",
    "modal_step1": "✓ Étape 1: Ouvrez l'appareil photo iPhone et scannez le QR code.",
    "modal_step2": "✓ Étape 2: Safari ouvre immédiatement votre lecteur web.",
    "modal_step3": "✓ Étape 3: Touchez 'Télécharger tout en ZIP' pour l'app Fichiers ou écoutez en arrière-plan!",
    "btn_done": "Terminé ✓",
    "splash_loading": "Initialisation du moteur Mazekty Pro...",
    "splash_ready": "Bienvenue sur Mazekty Pro",
    "loading_view": "Chargement...",
    "sound_toggle_title": "Activer / Couper le son",
  },
  "de": {
    "update_available_title": "Neues Mazekty Pro Update verfügbar!",
    "btn_update_now": "Jetzt aktualisieren 🚀",
    "btn_check_updates": "Jetzt prüfen",
    "setting_updates_title": "Automatische Updates",
    "setting_updates_desc": "Sucht neue Versionen auf GitHub und behält deine Einstellungen.",
    "setting_cookies_title": "YouTube-Cookies (gegen die Bot-Sperre)",
    "setting_cookies_desc": "Nutze cookies.txt, wenn ein Video eine Anmeldung zur Bot-Prüfung verlangt.",
    "btn_import_cookies": "cookies.txt importieren",
    "nav_videos": "Videos",
    "nav_playlists": "Playlists",
    "videos_title": "Videobibliothek und Bearbeitung",
    "videos_filter_placeholder": "Heruntergeladene MP4-Videos durchsuchen...",
    "empty_videos": "Noch keine MP4-Videos heruntergeladen.",
    "btn_video_extract_audio": "Audio extrahieren",
    "btn_video_compress": "Auf 720p verkleinern (Auto/Handy)",
    "video_trim_label": "Video zuschneiden (Sekunden):",
    "btn_video_trim": "Zuschneiden und MP4 speichern",
    "btn_sync_car_usb": "Auf den Auto-USB-Stick",
    "playlists_list_title": "Playlists",
    "playlist_create_placeholder": "Name der Playlist (z. B. Auto, Sport)...",
    "btn_create_playlist": "Erstellen",
    "empty_playlists": "Erstelle deine erste Playlist zum Ordnen, Abspielen oder Kopieren auf USB.",
    "select_playlist_prompt": "Playlist auswählen",
    "btn_play_all": "Alle abspielen",
    "btn_shuffle": "Zufällig",
    "btn_add_to_playlist": "Zur Playlist hinzufügen",
    "empty_playlist_tracks": "Wähle eine Playlist oder füge Songs und Videos hinzu.",
    "car_usb_title": "Auto-USB-Stick synchronisieren (Audio + Video + M3U)",
    "car_usb_subtitle": "Erkennt den USB-Stick und kopiert Bibliothek oder Playlists passend fürs Autoradio.",
    "btn_scan_usb": "USB-Sticks suchen",
    "car_usb_drive_label": "Erkannter USB-Stick:",
    "car_usb_source_label": "Playlists zum Synchronisieren wählen (jede bekommt einen Ordner):",
    "car_usb_mirror": "🔁 Vom Stick löschen, was aus der Playlist entfernt wurde",
    "btn_add_to_playlist_short": "➕ Playlist",
    "picker_title": "Songs und Videos aus der Bibliothek hinzufügen",
    "picker_filter_placeholder": "Suchen...",
    "picker_select_all": "Alle auswählen",
    "picker_empty": "Alles aus der Bibliothek ist schon in dieser Playlist.",
    "usb_pick_source": "Wähle mindestens eine Playlist aus.",
    "usb_pick_drive": "Schließe zuerst einen USB-Stick an oder wähle seinen Ordner.",
    "usb_checking": "Stick wird geprüft...",
    "usb_copying": "Kopiere {done} von {total} • {mb} von {total_mb} MB • {file}",
    "usb_confirm_delete": "Diese Synchronisierung löscht {n} Datei(en) vom Stick, die nicht mehr in den Playlists sind:",
    "usb_and_more": "...und {n} weitere",
    "usb_confirm_continue": "Fortfahren?",
    "usb_no_space": "Zu wenig Platz auf dem Stick: {need} MB nötig, {free} MB frei.",
    "usb_done": "✅ Stick synchronisiert. Kopiert {copied} ({mb} MB), umbenannt {moved}, gelöscht {deleted}, schon da {skipped}.",
    "usb_cancelled": "⏹️ Synchronisierung gestoppt. {copied} Datei(en) kopiert; zum Fortsetzen erneut starten.",
    "usb_failed_files": "⚠️ {n} nicht kopiert: {names}",
    "usb_missing_files": "⚠️ Nicht im Download-Ordner ({n}): {names}",
    "usb_orphans": "ℹ️ Noch auf dem Stick, aber hier gelöschte Playlists: {names}",
    "car_usb_all_library": "📚 Ganze Bibliothek (Audio + Videos)",
    "car_usb_folder_label": "Ordnername auf dem Stick:",
    "car_usb_include_audio": "🎵 Audiodateien einschließen",
    "car_usb_include_videos": "🎬 Videos einschließen (MP4)",
    "car_usb_create_m3u": "📜 .m3u-Playlist fürs Auto erstellen",
    "car_usb_preserve_order": "🔢 Dateien nummerieren, um die Reihenfolge zu halten (01 - ...)",
    "btn_sync_to_usb_now": "Jetzt auf den Stick übertragen",
    "video_quality_label": "Videoqualität (Auflösung):",
    "btn_sync_android_quick": "Auf Android übertragen",
    "opt_vquality_best": "🎬 Beste verfügbare (bis 4K / 8K)",
    "opt_vquality_2160": "💎 4K Ultra HD (2160p)",
    "opt_vquality_1440": "✨ 2K QHD (1440p)",
    "opt_vquality_1080": "📺 Full HD (1080p)",
    "opt_vquality_720": "🎥 HD (720p)",
    "opt_vquality_480": "📱 SD (480p)",
    "opt_vquality_360": "⚡ 360p (Daten sparen)",
    "opt_vquality_240": "📦 240p (niedrig)",
    "opt_vquality_144": "🪶 144p (Minimum)",
    "btn_play_audio": "▶️ Abspielen",
    "btn_play_video": "🎬 Ansehen",
    "btn_meta_tags": "🏷️ Tags",
    "btn_boost_db": "🔊 +6dB",
    "btn_sync_item": "🍎 Synchronisieren",
    "license_active": "✓ Aktiv • {id}",
    "license_inactive": "Nicht aktiviert",
    "btn_enter_serial": "Seriennummer eingeben",
    "license_dialog_title": "Mazekty Pro aktivieren",
    "license_dialog_desc": "Füge hier die ganze Seriennummer ein.",
    "license_needed": "Diese Funktion gehört zu Pro. Füge deine Seriennummer ein, um sie zu öffnen.",
    "btn_activate": "Aktivieren",
    "license_done": "🎉 Pro ist aktiv",
    "btn_more": "Mehr",
    "btn_versions": "Versionen",
    "btn_rename": "✏️ Umbenennen",
    "btn_delete": "🗑️ Löschen",
    "rename_desc": "Bearbeitete Versionen und deine Playlists werden mit angepasst.",
    "delete_desc": "„{name}“ kommt in den Papierkorb und wird aus deinen Playlists entfernt.",
    "delete_done": "In den Papierkorb verschoben",
    "player_prev": "Zurück",
    "player_next": "Weiter",
    "trim_bad_range": "Das Ende muss nach dem Anfang liegen.",
    "tool_saved": "✓ Gespeichert: {file}",
    "tool_failed": "Etwas ist schiefgelaufen. Bitte erneut versuchen.",
    "merge_pick_two": "Wähle zwei verschiedene Titel.",
    "stems_done": "✓ 4 Spuren gespeichert: Gesang, Musik, Bass und Schlagzeug",
    "identify_searching": "Suche läuft...",
    "identify_none": "Kein Treffer. Benenne die Datei in „Künstler - Song“ um.",
    "tags_saved": "✓ Gespeichert",
    "auto_retry_end": "Fehlgeschlagene Downloads am Ende der Warteschlange wiederholen",
    "btn_denoise_execute": "Audio Entrauschen",
    "btn_identify_execute": "Infos suchen",
    "btn_merge_execute": "Zusammenfügen & DJ-Mix",
    "btn_retry_failed": "Fehlgeschlagene Wiederholen",
    "btn_retry_now": "Jetzt Wiederholen 🔄",
    "btn_stems_execute": "4 Spuren Extrahieren",
    "clipboard_detected": "Musik-Link in Zwischenablage erkannt!",
    "clipboard_monitor": "Intelligente Zwischenablage-Überwachung",
    "crossfade_duration": "Überblendungsdauer:",
    "denoise_desc": "Entfernt Hintergrundrauschen und Zischen für klare Stimmen.",
    "denoise_hint": "💡 Ideal für Sprachaufnahmen, Podcasts und verrauschte Dateien.",
    "denoise_title": "Audio-Entrauschung & Stimmfilter",
    "identify_desc": "Sucht über den Songnamen nach Künstler, Album und Jahr. Prüfe das Ergebnis vor dem Speichern.",
    "identify_title": "Song-Infos abrufen",
    "merger_desc": "Verbindet zwei Tracks mit fließender Überblendung.",
    "merger_title": "Audio-Zusammenführung & DJ-Crossfade",
    "retry_modal_title": "Format / Qualität Ändern & Wiederholen",
    "select_track1_label": "Erster Track:",
    "select_track2_label": "Zweiter Track:",
    "sleep_timer_desc": "Lautstärke wird allmählich ausgeblendet bis zum Stopp:",
    "sleep_timer_title": "Intelligenter Schlummermodus",
    "stems_desc": "Trennt Songs in 4 Spuren: Gesang, Musik, Bass und Schlagzeug.",
    "stems_title": "KI-Spurentrennung (4 Stems)",
    "supported_platforms": "Unterstützte Plattformen:",
    "vis_modal_title": "Live-Neon-Spektrumanalysator",
    "lyrics_title": "Synchrone Songtexte",
    "lyrics_loading": "Synchronisierte Songtexte werden geladen...",
    "lyrics_not_found": "Keine synchronisierten Texte gefunden.",
    "lyrics_synced": "Karaoke Synchronisiert ✓",
    "lyrics_plain": "Einfacher Text",
    "btn_save_lrc": ".lrc-Datei Speichern",
    "lrc_saved": "LRC-Datei erfolgreich gespeichert!",
    "btn_mini_player": "Schwebender Mini-Player",
    "btn_visualizer": "Spektrum-Visualisierer",
    "btn_sleep_timer": "Schlummerfunktion",
    "sleep_timer_active": "Schlummerfunktion aktiv: {min}m verbleibend",
    "sleep_timer_off": "Schlummerfunktion deaktiviert",
    "toast_download_now": "Jetzt Herunterladen",
    "toast_ignore": "Schließen",
    "app_brand": "Mazekty",
    "nav_downloader": "Downloader",
    "nav_search": "Direktsuche",
    "nav_library": "Audio-Bibliothek",
    "nav_studio": "Pro Studio",
    "nav_sync": "Übertragung & Sync",
    "nav_settings": "Einstellungen",
    "links_label": "YouTube-Links (Video, Playlist oder mehrere URLs):",
    "btn_paste": "📋 Einfügen",
    "btn_clear": "Löschen",
    "format_label": "Download-Format:",
    "quality_label": "Audioqualität (Bitrate):",
    "speed_limit_label": "Geschwindigkeitslimit:",
    "speed_unlimited": "🚀 Unbegrenzt (Maximale Geschwindigkeit)",
    "embed_thumb": "Cover einbetten",
    "embed_meta": "ID3-Tags einbetten",
    "skip_feature": "⚡ Duplikate überspringen",
    "btn_analyze": "🔍 Links analysieren",
    "btn_schedule": "Download planen",
    "btn_download": "Zur Warteschlange hinzufügen",
    "preview_title": "URL-Analyse & Playlist-Titel",
    "btn_select_all": "Alle auswählen",
    "btn_deselect_all": "Alle abwählen",
    "btn_close": "Schließen",
    "range_label": "Titelbereich festlegen:",
    "btn_apply_range": "Bereich anwenden",
    "btn_download_selected": "Auswahl herunterladen",
    "queue_title": "Echtzeit-Warteschlange",
    "btn_pause_queue": "Pause",
    "btn_resume_queue": "Fortsetzen",
    "stat_total": "Gesamt:",
    "stat_active": "Aktiv:",
    "stat_done": "Fertig:",
    "stat_skipped": "Übersprungen:",
    "stat_fail": "Fehlgeschlagen:",
    "btn_clear_completed": "🧹 Bereinigen",
    "empty_tasks": "Keine Downloads in der Warteschlange.",
    "search_banner_title": "Integrierte Direktsuche",
    "search_banner_desc": "Suche nach Titeln, Künstlern oder Alben ohne Browser.",
    "btn_search_now": "Jetzt suchen",
    "search_prompt": "Suchbegriff eingeben und auf 'Jetzt suchen' klicken",
    "library_title": "Geladene Musikbibliothek",
    "auto_refresh_badge": "Automatische Aktualisierung ⚡",
    "btn_export_m3u": "M3U exportieren",
    "btn_refresh": "🔄 Aktualisieren",
    "btn_open_finder": "📂 Ordner öffnen",
    "btn_browse_folder": "Durchsuchen",
    "empty_library": "Noch keine Dateien in diesem Ordner.",
    "sort_date_desc": "📅 Neueste zuerst",
    "sort_date_asc": "📅 Älteste zuerst",
    "sort_name_asc": "🔤 Alphabetisch (A-Z)",
    "sort_size_desc": "💾 Dateigröße",
    "trimmer_title": "Audio-Cutter & Klingelton-Ersteller",
    "trimmer_desc": "Titel schneiden oder als iPhone-Klingelton (.m4r) exportieren.",
    "select_file_label": "Datei auswählen:",
    "start_sec_label": "Start (Sek):",
    "end_sec_label": "Ende (Sek):",
    "make_ringtone_label": "iPhone-Klingelton (.m4r) erstellen",
    "btn_trim_execute": "Zuschneiden & speichern",
    "enhancer_title": "Lautstärke-Normalisierung & Bass Boost",
    "enhancer_desc": "EBU R128 Studio-Pegel und kraftvolle Tiefbässe.",
    "loudnorm_label": "Lautstärke-Normalisierung (EBU R128)",
    "bassboost_label": "Tiefer Bass-Boost (+6dB Punch)",
    "btn_enhance_execute": "Audio optimieren",
    "vocal_remover_title": "Vocal Remover & Karaoke-Macher",
    "vocal_remover_desc": "Gesang isolieren und Instrumentalmusik erhalten.",
    "btn_vocal_execute": "Karaoke generieren",
    "pitch_shifter_title": "Tonhöhe & Tempo anpassen (Pitch & BPM)",
    "pitch_shifter_desc": "Tonart und Wiedergabegeschwindigkeit nahtlos verändern.",
    "pitch_label": "Tonhöhe (Halbtöne):",
    "speed_label": "Geschwindigkeit (Tempo):",
    "btn_pitch_execute": "Änderungen anwenden",
    "spatial_title": "8D Raumklang-Effekt",
    "spatial_desc": "360-Grad rotierender Raumklang für Kopfhörer.",
    "btn_spatial_execute": "In 8D-Audio umwandeln",
    "equalizer_title": "10-Band Grafischer Equalizer",
    "equalizer_desc": "Präzise Studio-Voreinstellungen.",
    "eq_preset_label": "Voreinstellung:",
    "btn_eq_execute": "Equalizer anwenden",
    "silence_title": "Stille-Entferner",
    "silence_desc": "Tote Stille am Anfang und Ende automatisch entfernen.",
    "btn_silence_execute": "Stille entfernen",
    "converter_title": "Batch-Audio-Konverter",
    "converter_desc": "Gesamten Ordner parallel konvertieren.",
    "target_format_label": "Zielformat:",
    "btn_convert_execute": "Alle konvertieren",
    "art_title": "Cover-Austausch in hoher Auflösung",
    "art_desc": "Beliebiges Bild dauerhaft als Albumcover einbetten.",
    "select_image_label": "Cover-Bild wählen (JPG/PNG):",
    "btn_art_execute": "Cover einbetten",
    "applemusic_title": "Apple Music & iPhone-Synchronisierung",
    "applemusic_desc": "Playlists erstellen und direkt auf das iPhone übertragen.",
    "btn_sync_now": "Titel synchronisieren",
    "btn_sync_all": "Alle zur Playlist synchronisieren",
    "playlist_name_label": "Playlist-Name:",
    "btn_sync_finder": "Finder-Sync starten",
    "btn_mobile_airsync": "Über QR-Code übertragen",
    "btn_mobile_sync": "Mobil (QR)",
    "mobile_sync_modal_title": "Auf iPhone & Mobilgeräte synchronisieren",
    "mobile_sync_hint": "QR-Code scannen, um Titel im lokalen WLAN zu streamen oder laden:",
    "mobile_url_label": "Oder im Browser öffnen:",
    "setting_folder_title": "Download-Ordner",
    "setting_folder_desc": "Dauerhafter Speicherort für geladene Titel.",
    "setting_theme_mode": "Erscheinungsbild",
    "setting_theme_mode_desc": "Wähle das Oberflächendesign.",
    "setting_accent_title": "Akzentfarbe",
    "setting_accent_desc": "Passe Hauptfarben und Leuchteffekte an.",
    "setting_lang_title": "Sprache",
    "setting_lang_desc": "Wähle deine bevorzugte Sprache.",
    "setting_os_title": "Betriebssystem & Engine",
    "setting_os_desc": "Erkanntes Betriebssystem und lokale Audio-Engine.",
    "status_connected": "Mit Server verbunden ✓",
    "status_connecting": "Verbindungsaufbau...",
    "status_reconnecting": "Neu verbinden...",
    "status_queued": "In Warteschlange ⏳",
    "status_downloading": "Lade herunter... ⚡",
    "status_converting": "Konvertierung... 🎛️",
    "status_completed": "Abgeschlossen ✓",
    "status_skipped": "Übersprungen ⏭️",
    "status_cancelled": "Abgebrochen ✕",
    "status_failed": "Fehlgeschlagen ❌",
    "tag_editor_title": "ID3-Metadaten-Editor",
    "tag_title_label": "Titel:",
    "tag_artist_label": "Künstler:",
    "tag_album_label": "Album:",
    "tag_year_label": "Jahr:",
    "tag_genre_label": "Genre:",
    "btn_save_tags": "💾 In Datei speichern",
    "btn_cancel": "Abbrechen",
    "schedule_modal_title": "Download planen",
    "schedule_desc": "Zeit in Minuten bis zum automatischen Start:",
    "schedule_delay_label": "Start nach (Minuten):",
    "btn_confirm_schedule": "Bestätigen ⏰",
    "sync_hero_title": "Mobiles Übertragungs- & Sync-Center (iOS & Android)",
    "sync_hero_desc": "Drahtloses AirSync via QR-Code, Apple Music Playlists und Finder USB-Sync.",
    "sync_airsync_title": "Drahtloses AirSync (QR-Code)",
    "sync_airsync_subtitle": "Mit iPhone-Kamera scannen für Safari-Player & Downloader",
    "sync_apple_music_title": "Apple Music & Playlists",
    "sync_apple_music_subtitle": "Titel direkt importieren und Playlists erstellen",
    "sync_finder_title": "Hardware USB-Kabel Sync (Finder)",
    "sync_finder_subtitle": "Erkennt und synchronisiert verbundene iPhones & iPads",
    "sync_network_adapter": "Netzwerkschnittstelle / IP:",
    "btn_download_zip_all": "Alles als ZIP laden (iPhone Dateien-App)",
    "sync_zip_hint": "Direkt in der iOS Dateien-App speichern und mit 1 Klick entpacken.",
    "sync_guide_title": "Schnellstart für iPhone 📱:",
    "step1_title": "Gleiches WLAN:",
    "step1_desc": "Verbinde iPhone und Computer mit demselben WLAN-Netzwerk.",
    "step2_title": "QR-Code scannen:",
    "step2_desc": "Öffne die iPhone-Kamera und tippe auf den gelben Link für Safari.",
    "step3_title": "Abspielen oder sichern:",
    "step3_desc": "Kontinuierliche Hintergrundwiedergabe oder ZIP-Download.",
    "sync_playlist_label": "Playlist-Name:",
    "quick_tags": "Schnellvorschläge:",
    "btn_sync_all_playlist": "Gesamte Bibliothek synchronisieren",
    "sync_single_track_label": "Einzelnen Titel synchronisieren:",
    "select_file_placeholder": "-- Datei wählen --",
    "btn_sync_single": "Titel synchronisieren",
    "btn_scan_devices": "Geräte scannen",
    "checking_devices": "Suche nach Apple-Geräten über USB...",
    "connect_cable_hint": "Verbinde das iPhone mit einem Lightning- oder Type-C-Kabel.",
    "btn_open_finder_sync": "iPhone-Sync im Finder öffnen",
    "btn_goto_sync_tab": "Übertragung & Sync Tab öffnen 📱",
    "btn_copy": "Kopieren",
    "btn_open": "Öffnen",
    "btn_ping": "Testen",
    "qr_loading": "QR-Code wird generiert...",
    "lang_select_label": "Sprache / Language",
    "url_placeholder": "Links hier einfügen... Video, Playlist oder mehrere URLs (eine pro Zeile)...",
    "search_input_placeholder": "Nach Song oder Künstler suchen... (z. B. Adele, Coldplay)...",
    "library_filter_placeholder": "Titel nach Namen filtern...",
    "tab_sync_playlist_placeholder": "z.B. Mazekty Top Hits",
    "range_to": "bis",
    "pro_hero_title": "Mazekty Pro Studio",
    "pro_hero_subtitle": "Erweiterte Audiowerkzeuge, die zu 100 % lokal ohne Abonnements laufen.",
    "spatial_hint": "💡 Für das beste räumliche 360°-Audioerlebnis werden Kopfhörer empfohlen.",
    "opt_format_mp3": "🎵 MP3 (Universeller Standard)",
    "opt_format_m4a": "🍎 M4A (Apple AAC Hohe Qualität)",
    "opt_format_flac": "💎 FLAC (Verlustfreie Studioqualität)",
    "opt_format_wav": "🎙️ WAV (Unkomprimierter Studio-Master)",
    "opt_format_mp4": "🎬 MP4 (HD-Video & Audio)",
    "opt_quality_320": "⚡ 320 kbps (Ultra HD - Höchste Qualität)",
    "opt_quality_256": "✨ 256 kbps (Hohe Qualität)",
    "opt_quality_192": "🎵 192 kbps (Mittlere Qualität)",
    "opt_quality_128": "📦 128 kbps (Standard - Kleinere Datei)",
    "opt_speed_unlimited": "🚀 Unbegrenzt (Maximale Geschwindigkeit)",
    "opt_speed_3mb": "⚡ 3 MB/s (Schnell & Ausgewogen)",
    "opt_speed_1mb": "🌐 1 MB/s (Datensparend)",
    "opt_speed_500kb": "🐌 500 KB/s (Geringe Bandbreite)",
    "opt_eq_bass": "🔊 Bass Boost (Tiefer Bass)",
    "opt_eq_vocal": "🎤 Vocal Clarity (Klare Stimmen)",
    "opt_eq_rock": "🎸 Rock & Acoustic (Live-Dynamik)",
    "opt_eq_electro": "⚡ Electronic / Dance (Kraftvolle Beats)",
    "opt_eq_podcast": "🎙️ Podcast & Voice (Sprachisolierung)",
    "opt_theme_dark": "🌌 Dark Glass (Standard)",
    "opt_theme_oled": "🖤 OLED Black (Reines Schwarz)",
    "opt_theme_light": "☀️ Light Modern (Hell & Modern)",
    "setting_license_title": "Mazekty Pro",
    "setting_license_desc": "Schaltet Suche, Studio, Übertragung und geplante Downloads frei. Funktioniert ohne Internet.",
    "modal_step1": "✓ Schritt 1: iPhone-Kamera öffnen und QR-Code scannen.",
    "modal_step2": "✓ Schritt 2: Safari öffnet sofort Ihren Web-Player.",
    "modal_step3": "✓ Schritt 3: 'Alle als ZIP herunterladen' tippen für Dateien-App oder im Hintergrund hören!",
    "btn_done": "Fertig ✓",
    "splash_loading": "Mazekty Pro Audio-Engine wird initialisiert...",
    "splash_ready": "Willkommen bei Mazekty Pro",
    "loading_view": "Wird geladen...",
    "sound_toggle_title": "Soundeffekte ein/aus",
  },
  "tr": {
    "update_available_title": "Yeni Mazekty Pro güncellemesi var!",
    "btn_update_now": "Şimdi güncelle ve kur 🚀",
    "btn_check_updates": "Şimdi denetle",
    "setting_updates_title": "Otomatik güncellemeler",
    "setting_updates_desc": "GitHub'daki yeni sürümleri denetler ve ayarlarınızı korur.",
    "setting_cookies_title": "YouTube çerezleri (bot engeline karşı)",
    "setting_cookies_desc": "Bir video bot olmadığınızı doğrulamanızı isterse cookies.txt kullanın.",
    "btn_import_cookies": "cookies.txt içe aktar",
    "nav_videos": "Videolar",
    "nav_playlists": "Çalma listeleri",
    "videos_title": "Video kitaplığı ve düzenleme",
    "videos_filter_placeholder": "İndirilen MP4 videolarda ara...",
    "empty_videos": "Henüz indirilmiş MP4 video yok.",
    "btn_video_extract_audio": "Sesi çıkar",
    "btn_video_compress": "720p'ye sıkıştır (araç/mobil)",
    "video_trim_label": "Videoyu kırp (saniye):",
    "btn_video_trim": "Kırp ve MP4 kaydet",
    "btn_sync_car_usb": "Araç USB'sine aktar",
    "playlists_list_title": "Çalma listeleri",
    "playlist_create_placeholder": "Liste adı (örn. Araba, Spor)...",
    "btn_create_playlist": "Oluştur",
    "empty_playlists": "Düzenlemek, çalmak veya USB'ye aktarmak için ilk listenizi oluşturun.",
    "select_playlist_prompt": "Bir liste seçin",
    "btn_play_all": "Tümünü çal",
    "btn_shuffle": "Karıştır",
    "btn_add_to_playlist": "Listeye ekle",
    "empty_playlist_tracks": "Bir liste seçin veya şarkı ve video ekleyin.",
    "car_usb_title": "Araç USB eşitleme (ses + video + M3U)",
    "car_usb_subtitle": "USB belleği algılar, kitaplığı veya listeleri araç teybine hazır kopyalar.",
    "btn_scan_usb": "USB bellekleri tara",
    "car_usb_drive_label": "Algılanan USB bellek:",
    "car_usb_source_label": "Eşitlenecek listeleri seçin (her biri kendi klasöründe):",
    "car_usb_mirror": "🔁 Listeden çıkarılanları USB'den de kaldır",
    "btn_add_to_playlist_short": "➕ Liste",
    "picker_title": "Kitaplıktan şarkı ve video ekle",
    "picker_filter_placeholder": "Ara...",
    "picker_select_all": "Tümünü seç",
    "picker_empty": "Kitaplıktaki her şey zaten bu listede.",
    "usb_pick_source": "Eşitlemek için en az bir liste seçin.",
    "usb_pick_drive": "Önce bir USB bellek takın veya klasörünü seçin.",
    "usb_checking": "Bellek denetleniyor...",
    "usb_copying": "Kopyalanıyor {done}/{total} • {mb}/{total_mb} MB • {file}",
    "usb_confirm_delete": "Bu eşitleme, artık listelerde olmayan {n} dosyayı USB'den silecek:",
    "usb_and_more": "...ve {n} tane daha",
    "usb_confirm_continue": "Devam edilsin mi?",
    "usb_no_space": "USB'de yer yok: {need} MB gerekli, {free} MB boş.",
    "usb_done": "✅ USB eşitlendi. Kopyalanan {copied} ({mb} MB), adı değişen {moved}, silinen {deleted}, zaten olan {skipped}.",
    "usb_cancelled": "⏹️ Eşitleme durduruldu. {copied} dosya kopyalandı; devam etmek için yeniden başlatın.",
    "usb_failed_files": "⚠️ {n} dosya kopyalanamadı: {names}",
    "usb_missing_files": "⚠️ İndirme klasöründe bulunamadı ({n}): {names}",
    "usb_orphans": "ℹ️ USB'de kalan, burada artık olmayan listeler: {names}",
    "car_usb_all_library": "📚 Tüm kitaplık (ses + video)",
    "car_usb_folder_label": "USB'deki klasör adı:",
    "car_usb_include_audio": "🎵 Ses dosyalarını ekle",
    "car_usb_include_videos": "🎬 Videoları ekle (MP4)",
    "car_usb_create_m3u": "📜 Araç için .m3u listesi oluştur",
    "car_usb_preserve_order": "🔢 Sırayı korumak için dosyaları numarala (01 - ...)",
    "btn_sync_to_usb_now": "Şimdi USB'ye aktar",
    "video_quality_label": "Video kalitesi (çözünürlük):",
    "btn_sync_android_quick": "Android'e aktar",
    "opt_vquality_best": "🎬 En iyi (4K / 8K'ya kadar)",
    "opt_vquality_2160": "💎 4K Ultra HD (2160p)",
    "opt_vquality_1440": "✨ 2K QHD (1440p)",
    "opt_vquality_1080": "📺 Full HD (1080p)",
    "opt_vquality_720": "🎥 HD (720p)",
    "opt_vquality_480": "📱 SD (480p)",
    "opt_vquality_360": "⚡ 360p (veri tasarrufu)",
    "opt_vquality_240": "📦 240p (düşük)",
    "opt_vquality_144": "🪶 144p (en düşük)",
    "btn_play_audio": "▶️ Çal",
    "btn_play_video": "🎬 İzle",
    "btn_meta_tags": "🏷️ Etiketler",
    "btn_boost_db": "🔊 +6dB",
    "btn_sync_item": "🍎 Eşitle",
    "license_active": "✓ Etkin • {id}",
    "license_inactive": "Etkin değil",
    "btn_enter_serial": "Seri numarası gir",
    "license_dialog_title": "Mazekty Pro'yu etkinleştir",
    "license_dialog_desc": "Seri numarasının tamamını buraya yapıştırın.",
    "license_needed": "Bu özellik Pro'ya dahil. Açmak için seri numaranızı yapıştırın.",
    "btn_activate": "Etkinleştir",
    "license_done": "🎉 Pro etkin",
    "btn_more": "Daha fazla",
    "btn_versions": "Sürümler",
    "btn_rename": "✏️ Adını değiştir",
    "btn_delete": "🗑️ Sil",
    "rename_desc": "Düzenlenmiş sürümleri ve listeleriniz de güncellenir.",
    "delete_desc": "\"{name}\" geri dönüşüm kutusuna taşınacak ve listelerinizden çıkarılacak.",
    "delete_done": "Geri dönüşüm kutusuna taşındı",
    "player_prev": "Önceki",
    "player_next": "Sonraki",
    "trim_bad_range": "Bitiş, başlangıçtan sonra olmalı.",
    "tool_saved": "✓ Kaydedildi: {file}",
    "tool_failed": "Bir sorun oluştu. Yeniden deneyin.",
    "merge_pick_two": "Birleştirmek için iki farklı parça seçin.",
    "stems_done": "✓ 4 parça kaydedildi: vokal, müzik, bas ve davul",
    "identify_searching": "Aranıyor...",
    "identify_none": "Sonuç yok. Dosyayı \"Sanatçı - Şarkı\" olarak adlandırmayı deneyin.",
    "tags_saved": "✓ Kaydedildi",
    "auto_retry_end": "Kuyruk sonunda başarısız indirmeleri otomatik tekrar dene",
    "btn_denoise_execute": "Gürültüyü Temizle",
    "btn_identify_execute": "Bilgileri bul",
    "btn_merge_execute": "Birleştir ve DJ Miksi Oluştur",
    "btn_retry_failed": "Başarısızları Tekrar Dene",
    "btn_retry_now": "Şimdi Tekrar Dene 🔄",
    "btn_stems_execute": "4 Parçayı Ayrıştır",
    "clipboard_detected": "Yeni Müzik Bağlantısı Kopyalandı!",
    "clipboard_monitor": "Akıllı Pano Otomatik İzleme",
    "crossfade_duration": "Çapraz Geçiş Süresi:",
    "denoise_desc": "Mikrofon cızırtısını ve arka plan gürültüsünü temizler.",
    "denoise_hint": "💡 Ses kayıtları, podcastler ve gürültülü dosyalar için idealdir.",
    "denoise_title": "Ses Gürültü Giderici (De-Noise)",
    "identify_desc": "Şarkının adına göre sanatçı, albüm ve yılı arar. Kaydetmeden önce sonucu kontrol edin.",
    "identify_title": "Şarkı bilgilerini getir",
    "merger_desc": "İki parçayı akıcı DJ geçişi ile birbirine bağlar.",
    "merger_title": "Ses Birleştirici ve DJ Crossfade",
    "retry_modal_title": "Formatı / Kaliteyi Değiştir ve Tekrar Dene",
    "select_track1_label": "Birinci Parça:",
    "select_track2_label": "İkinci Parça:",
    "sleep_timer_desc": "Ses kademeli olarak kısılacak ve oynatıcı duracaktır:",
    "sleep_timer_title": "Akıllı Uyku Zamanlayıcı",
    "stems_desc": "Şarkıyı 4 bağımsız kanala ayırır: Vokal, Müzik, Bas ve Davul.",
    "stems_title": "Yapay Zeka Kanal Ayrıştırıcı (4 Stems)",
    "supported_platforms": "Desteklenen Platformlar:",
    "vis_modal_title": "Canlı Neon Spektrum Görselleştirici",
    "lyrics_title": "Senkronize Şarkı Sözleri",
    "lyrics_loading": "Senkronize sözler yükleniyor...",
    "lyrics_not_found": "Bu parça için senkronize söz bulunamadı.",
    "lyrics_synced": "Karaoke Senkronize ✓",
    "lyrics_plain": "Düz Metin Sözler",
    "btn_save_lrc": ".lrc Dosyasını Kaydet",
    "lrc_saved": "LRC dosyası başarıyla kaydedildi!",
    "btn_mini_player": "Mini Kayan Oynatıcı",
    "btn_visualizer": "Spektrum Görselleştirici",
    "btn_sleep_timer": "Uyku Zamanlayıcı",
    "sleep_timer_active": "Uyku zamanlayıcı aktif: {min}dk kaldı",
    "sleep_timer_off": "Uyku zamanlayıcı kapatıldı",
    "toast_download_now": "Şimdi İndir",
    "toast_ignore": "Kapat",
    "app_brand": "Mazekty",
    "nav_downloader": "İndirici",
    "nav_search": "Doğrudan Arama",
    "nav_library": "Ses Kitaplığı",
    "nav_studio": "Pro Stüdyo",
    "nav_sync": "Aktarım ve Eşitleme",
    "nav_settings": "Ayarlar",
    "links_label": "YouTube Bağlantıları (Video, Oynatma Listesi veya Çoklu URL):",
    "btn_paste": "📋 Yapıştır",
    "btn_clear": "Temizle",
    "format_label": "İndirme formatı:",
    "quality_label": "Ses kalitesi (Bitrate):",
    "speed_limit_label": "İndirme hız sınırı:",
    "speed_unlimited": "🚀 Sınırsız (Maksimum Hız)",
    "embed_thumb": "Kapak resmini göm",
    "embed_meta": "ID3 etiketlerini göm",
    "skip_feature": "⚡ Mükerrer olanları atla",
    "btn_analyze": "🔍 Bağlantıları analiz et",
    "btn_schedule": "Zamanla",
    "btn_download": "Kuyruğa ekle ve indir",
    "preview_title": "URL Analizi ve Parçalar",
    "btn_select_all": "Tümünü seç",
    "btn_deselect_all": "Seçimi kaldır",
    "btn_close": "Kapat",
    "range_label": "Parça aralığı seç:",
    "btn_apply_range": "Aralığı uygula",
    "btn_download_selected": "Seçilenleri indir",
    "queue_title": "Gerçek zamanlı indirme kuyruğu",
    "btn_pause_queue": "Duraklat",
    "btn_resume_queue": "Devam et",
    "stat_total": "Toplam:",
    "stat_active": "İşleniyor:",
    "stat_done": "Tamamlandı:",
    "stat_skipped": "Atlandı:",
    "stat_fail": "Başarısız:",
    "btn_clear_completed": "🧹 Temizle",
    "empty_tasks": "Kuyrukta indirme yok.",
    "search_banner_title": "Uygulama İçi Doğrudan Arama",
    "search_banner_desc": "Tarayıcı açmadan doğrudan herhangi bir şarkı veya albüm arayın.",
    "btn_search_now": "Şimdi Ara",
    "search_prompt": "Dinlemek istediğiniz şeyi yazıp Şimdi Ara butonuna tıklayın",
    "library_title": "İndirilen Müzik Kitaplığı",
    "auto_refresh_badge": "Otomatik Yenileme ⚡",
    "btn_export_m3u": "M3U Dışa Aktar",
    "btn_refresh": "🔄 Yenile",
    "btn_open_finder": "📂 Klasörü Aç",
    "btn_browse_folder": "Gözat",
    "empty_library": "Bu klasörde henüz dosya yok.",
    "sort_date_desc": "📅 En Yeni",
    "sort_date_asc": "📅 En Eski",
    "sort_name_asc": "🔤 Alfabetik (A-Z)",
    "sort_size_desc": "💾 En Büyük Boyut",
    "trimmer_title": "Ses Kesici ve Zil Sesi Yapıcı",
    "trimmer_desc": "Parçayı kesin veya doğrudan iPhone zil sesi (.m4r) yapın.",
    "select_file_label": "Dosya seçin:",
    "start_sec_label": "Başlangıç (sn):",
    "end_sec_label": "Bitiş (sn):",
    "make_ringtone_label": "iPhone zil sesi (.m4r) oluştur",
    "btn_trim_execute": "Kes ve Kaydet",
    "enhancer_title": "Ses Seviyeleme ve Bas Güçlendirme",
    "enhancer_desc": "EBU R128 stüdyo standartlarında ses ve derin bas artışı.",
    "loudnorm_label": "Ses Normalizasyonu (EBU R128)",
    "bassboost_label": "Derin Bas Güçlendirici (+6dB Punch)",
    "btn_enhance_execute": "Sesi İyileştir",
    "vocal_remover_title": "Vokal Ayırıcı ve Karaoke",
    "vocal_remover_desc": "Vokalleri ayırıp enstrümantal müziği koruyun.",
    "btn_vocal_execute": "Karaoke Üret",
    "pitch_shifter_title": "Ton ve Hız Değiştirici (Pitch & BPM)",
    "pitch_shifter_desc": "Müzikal tonu ve çalma hızını kayıpsız değiştirin.",
    "pitch_label": "Ton (Yarım ses):",
    "speed_label": "Çalma hızı (Tempo):",
    "btn_pitch_execute": "Değişiklikleri Kaydet",
    "spatial_title": "8D Uzamsal Ses Efekti",
    "spatial_desc": "Kulaklıklar için 360 derece dönen çevreleyen ses.",
    "btn_spatial_execute": "8D Sese Dönüştür",
    "equalizer_title": "10 Bant Grafik Ekolayzer",
    "equalizer_desc": "Profesyonel stüdyo ön ayarları.",
    "eq_preset_label": "Ön ayar:",
    "btn_eq_execute": "Ekolayzeri Uygula",
    "silence_title": "Sessizlik Temizleyici",
    "silence_desc": "Başlangıç ve sondaki ölü sessizlikleri otomatik kırpar.",
    "btn_silence_execute": "Sessizlikleri Temizle",
    "converter_title": "Toplu Ses Dönüştürücü",
    "converter_desc": "Tüm klasörü seçilen formata paralel dönüştürün.",
    "target_format_label": "Hedef Format:",
    "btn_convert_execute": "Tümünü Dönüştür",
    "art_title": "Yüksek Çözünürlüklü Kapak Değiştirici",
    "art_desc": "Şarkı kapağını istediğiniz görselle güncelleyin.",
    "select_image_label": "Kapak Resmi Seç (JPG/PNG):",
    "btn_art_execute": "Kapağı Göm",
    "applemusic_title": "Apple Music ve iPhone Eşitleme",
    "applemusic_desc": "Özel çalma listeleri oluşturun ve iPhone'a aktarın.",
    "btn_sync_now": "Parçayı Eşitle",
    "btn_sync_all": "Tümünü Listeye Eşitle",
    "playlist_name_label": "Çalma Listesi Adı:",
    "btn_sync_finder": "Finder ile Eşitle",
    "btn_mobile_airsync": "QR ile Aktar",
    "btn_mobile_sync": "Mobil (QR)",
    "mobile_sync_modal_title": "iPhone ve Mobil Cihazlara Aktar",
    "mobile_sync_hint": "Yerel Wi-Fi üzerinden dinlemek veya indirmek için QR kodu taratın:",
    "mobile_url_label": "Veya Safari'de açın:",
    "setting_folder_title": "İndirme Klasörü",
    "setting_folder_desc": "Kalıcı indirme konumu.",
    "setting_theme_mode": "Görünüm Teması",
    "setting_theme_mode_desc": "Uygulama arayüz tarzını seçin.",
    "setting_accent_title": "Vurgu Rengi",
    "setting_accent_desc": "Düğme ve parlama renklerini özelleştirin.",
    "setting_lang_title": "Uygulama Dili",
    "setting_lang_desc": "Arayüz dilini seçin.",
    "setting_os_title": "İşletim Sistemi",
    "setting_os_desc": "Algılanan platform ve yerel ses motoru.",
    "status_connected": "Sunucuya Bağlandı ✓",
    "status_connecting": "Bağlanıyor...",
    "status_reconnecting": "Yeniden bağlanıyor...",
    "status_queued": "Kuyrukta ⏳",
    "status_downloading": "İndiriliyor... ⚡",
    "status_converting": "İşleniyor... 🎛️",
    "status_completed": "Tamamlandı ✓",
    "status_skipped": "Atlandı ⏭️",
    "status_cancelled": "İptal Edildi ✕",
    "status_failed": "Başarısız ❌",
    "tag_editor_title": "ID3 Etiket Düzenleyici",
    "tag_title_label": "Parça Başlığı:",
    "tag_artist_label": "Sanatçı Adı:",
    "tag_album_label": "Albüm:",
    "tag_year_label": "Yıl:",
    "tag_genre_label": "Tür:",
    "btn_save_tags": "💾 Dosyaya kaydet",
    "btn_cancel": "Vazgeç",
    "schedule_modal_title": "Otomatik İndirme Zamanla",
    "schedule_desc": "İndirmenin kaç dakika sonra başlayacağını belirtin:",
    "schedule_delay_label": "Başlama süresi (Dakika):",
    "btn_confirm_schedule": "Zamanlamayı Onayla ⏰",
    "sync_hero_title": "Mobil Aktarım ve Eşitleme Merkezi (iOS ve Android)",
    "sync_hero_desc": "QR kod ile kablosuz AirSync, Apple Music listeleri ve Finder USB eşitlemesi.",
    "sync_airsync_title": "Anında Kablosuz AirSync (QR Kod)",
    "sync_airsync_subtitle": "Safari oynatıcısını açmak için iPhone kamerasıyla taratın",
    "sync_apple_music_title": "Apple Music ve Çalma Listeleri",
    "sync_apple_music_subtitle": "Şarkıları doğrudan içe aktarın ve özel listeler oluşturun",
    "sync_finder_title": "Kablolu USB Eşitleme (macOS Finder)",
    "sync_finder_subtitle": "Bağlı iPhone ve iPad cihazlarını algılar ve eşitler",
    "sync_network_adapter": "Ağ Arayüzü / IP:",
    "btn_download_zip_all": "Tümünü ZIP Olarak İndir (iPhone Dosyalar Uygulaması)",
    "sync_zip_hint": "iOS Dosyalar uygulamasına iner ve tek dokunuşla açılır.",
    "sync_guide_title": "iPhone Hızlı Başlangıç Kılavuzu 📱:",
    "step1_title": "Aynı Wi-Fi Ağı:",
    "step1_desc": "iPhone ve bilgisayarınızın aynı Wi-Fi ağına bağlı olduğundan emin olun.",
    "step2_title": "QR Kodu Taratın:",
    "step2_desc": "iOS kamerasını açın ve Safari için sarı bağlantıya dokunun.",
    "step3_title": "Çalın veya Kaydedin:",
    "step3_desc": "Kilit ekranında arka planda çalın veya tüm ZIP dosyasını indirin.",
    "sync_playlist_label": "Çalma Listesi Adı:",
    "quick_tags": "Öneriler:",
    "btn_sync_all_playlist": "Tüm Kitaplığı Eşitle ve Liste Oluştur",
    "sync_single_track_label": "Veya belirli bir parçayı eşitleyin:",
    "select_file_placeholder": "-- Dosya seçin --",
    "btn_sync_single": "Parçayı Eşitle",
    "btn_scan_devices": "Cihazları Tara",
    "checking_devices": "USB üzerinden Apple ve Android cihazlar taranıyor...",
    "connect_cable_hint": "iPhone'unuzu Lightning veya Type-C kablosuyla bağlayın.",
    "btn_open_finder_sync": "Finder'da iPhone Eşitlemesini Aç",
    "btn_goto_sync_tab": "Aktarım ve Eşitleme Sekmesini Aç 📱",
    "btn_copy": "Kopyala",
    "btn_open": "Aç",
    "btn_ping": "Test Et",
    "qr_loading": "QR Kod oluşturuluyor...",
    "lang_select_label": "Dil / Language",
    "url_placeholder": "Bağlantıları buraya yapıştırın... Video, Playlist veya birden fazla bağlantı (her satıra bir)...",
    "search_input_placeholder": "Şarkı veya sanatçı adına göre ara... (ör. Tarkan, Adele)...",
    "library_filter_placeholder": "Parçaları ada göre filtrele...",
    "tab_sync_playlist_placeholder": "ör. Mazekty Top Hits",
    "range_to": "ile",
    "pro_hero_title": "Mazekty Pro Stüdyo",
    "pro_hero_subtitle": "Abonelik gerektirmeyen, tamamen yerel çalışan gelişmiş ses mühendisliği araçları.",
    "spatial_hint": "💡 En iyi 360° uzamsal ses deneyimi için kulaklık kullanılması önerilir.",
    "opt_format_mp3": "🎵 MP3 (Evrensel Standart)",
    "opt_format_m4a": "🍎 M4A (Apple AAC Yüksek Kalite)",
    "opt_format_flac": "💎 FLAC (Kayıpsız Stüdyo Kalitesi)",
    "opt_format_wav": "🎙️ WAV (Ham Stüdyo Master)",
    "opt_format_mp4": "🎬 MP4 (HD Video ve Ses)",
    "opt_quality_320": "⚡ 320 kbps (Ultra HD - En Yüksek Kalite)",
    "opt_quality_256": "✨ 256 kbps (Yüksek Kalite)",
    "opt_quality_192": "🎵 192 kbps (Orta Kalite)",
    "opt_quality_128": "📦 128 kbps (Standart - Küçük Boyut)",
    "opt_speed_unlimited": "🚀 Sınırsız (Maksimum Hız)",
    "opt_speed_3mb": "⚡ 3 MB/sn (Dengeli Hızlı)",
    "opt_speed_1mb": "🌐 1 MB/sn (Kota Tasarrufu)",
    "opt_speed_500kb": "🐌 500 KB/sn (Düşük Bant Genişliği)",
    "opt_eq_bass": "🔊 Bass Boost (Derin Bas Gücü)",
    "opt_eq_vocal": "🎤 Vocal Clarity (Net Vokal)",
    "opt_eq_rock": "🎸 Rock & Acoustic (Canlı Enerji)",
    "opt_eq_electro": "⚡ Electronic / Dance (Güçlü Ritimler)",
    "opt_eq_podcast": "🎙️ Podcast & Voice (Ses İzolasyonu)",
    "opt_theme_dark": "🌌 Dark Glass (Varsayılan)",
    "opt_theme_oled": "🖤 OLED Black (Tam Siyah)",
    "opt_theme_light": "☀️ Light Modern (Açık Tema)",
    "setting_license_title": "Mazekty Pro",
    "setting_license_desc": "Arama, stüdyo, aktarım ve zamanlanmış indirmeleri açar. İnternetsiz çalışır.",
    "modal_step1": "✓ Adım 1: iPhone kamerasını açın ve QR kodunu tarayın.",
    "modal_step2": "✓ Adım 2: Safari web oynatıcınızı anında açacaktır.",
    "modal_step3": "✓ Adım 3: 'Tümünü ZIP İndir'e basarak Dosyalar uygulamasına kaydedin veya arka planda çalın!",
    "btn_done": "Kapat ✓",
    "splash_loading": "Mazekty Pro ses motoru başlatılıyor...",
    "splash_ready": "Mazekty Pro'ya Hoş Geldiniz",
    "loading_view": "Yükleniyor...",
    "sound_toggle_title": "Ses Efektlerini Aç / Kapat",
  },
  "pt": {
    "update_available_title": "Nova atualização do Mazekty Pro disponível!",
    "btn_update_now": "Atualizar e instalar agora 🚀",
    "btn_check_updates": "Verificar agora",
    "setting_updates_title": "Atualizações automáticas",
    "setting_updates_desc": "Procura novas versões no GitHub e mantém as suas configurações.",
    "setting_cookies_title": "Cookies do YouTube (contra o bloqueio de bots)",
    "setting_cookies_desc": "Use cookies.txt quando um vídeo pedir login para confirmar que você não é um bot.",
    "btn_import_cookies": "Importar cookies.txt",
    "nav_videos": "Vídeos",
    "nav_playlists": "Playlists",
    "videos_title": "Biblioteca e edição de vídeo",
    "videos_filter_placeholder": "Pesquisar nos vídeos MP4 baixados...",
    "empty_videos": "Nenhum vídeo MP4 baixado ainda.",
    "btn_video_extract_audio": "Extrair áudio",
    "btn_video_compress": "Comprimir para 720p (carro/celular)",
    "video_trim_label": "Cortar vídeo (segundos):",
    "btn_video_trim": "Cortar e salvar MP4",
    "btn_sync_car_usb": "Enviar para o USB do carro",
    "playlists_list_title": "Playlists",
    "playlist_create_placeholder": "Nome da playlist (ex.: Carro, Academia)...",
    "btn_create_playlist": "Criar",
    "empty_playlists": "Crie a sua primeira playlist para organizar, tocar ou enviar para um USB.",
    "select_playlist_prompt": "Escolha uma playlist",
    "btn_play_all": "Tocar tudo",
    "btn_shuffle": "Aleatório",
    "btn_add_to_playlist": "Adicionar à playlist",
    "empty_playlist_tracks": "Escolha uma playlist ou adicione músicas e vídeos.",
    "car_usb_title": "Sincronizar USB do carro (áudio + vídeo + M3U)",
    "car_usb_subtitle": "Detecta o pendrive e copia a biblioteca ou as playlists prontas para o som do carro.",
    "btn_scan_usb": "Procurar pendrives",
    "car_usb_drive_label": "Pendrive detectado:",
    "car_usb_source_label": "Escolha as playlists para sincronizar (cada uma na sua pasta):",
    "car_usb_mirror": "🔁 Remover do USB o que saiu da playlist",
    "btn_add_to_playlist_short": "➕ Playlist",
    "picker_title": "Adicionar músicas e vídeos da biblioteca",
    "picker_filter_placeholder": "Pesquisar...",
    "picker_select_all": "Selecionar tudo",
    "picker_empty": "Tudo da biblioteca já está nesta playlist.",
    "usb_pick_source": "Escolha pelo menos uma playlist para sincronizar.",
    "usb_pick_drive": "Conecte primeiro um pendrive ou escolha a pasta dele.",
    "usb_checking": "Verificando o pendrive...",
    "usb_copying": "Copiando {done} de {total} • {mb} de {total_mb} MB • {file}",
    "usb_confirm_delete": "Esta sincronização apagará do USB {n} arquivo(s) que não estão mais nas playlists:",
    "usb_and_more": "...e mais {n}",
    "usb_confirm_continue": "Continuar?",
    "usb_no_space": "Espaço insuficiente no USB: são necessários {need} MB e há {free} MB livres.",
    "usb_done": "✅ USB sincronizado. Copiados {copied} ({mb} MB), renomeados {moved}, apagados {deleted}, já existentes {skipped}.",
    "usb_cancelled": "⏹️ Sincronização interrompida. {copied} arquivo(s) copiado(s); execute de novo para continuar.",
    "usb_failed_files": "⚠️ Não foi possível copiar {n}: {names}",
    "usb_missing_files": "⚠️ Não encontrados na pasta de downloads ({n}): {names}",
    "usb_orphans": "ℹ️ Ainda no USB, de playlists que não existem mais aqui: {names}",
    "car_usb_all_library": "📚 Biblioteca inteira (áudio + vídeos)",
    "car_usb_folder_label": "Nome da pasta no USB:",
    "car_usb_include_audio": "🎵 Incluir áudio",
    "car_usb_include_videos": "🎬 Incluir vídeos (MP4)",
    "car_usb_create_m3u": "📜 Criar playlist .m3u para o carro",
    "car_usb_preserve_order": "🔢 Numerar os arquivos para manter a ordem (01 - ...)",
    "btn_sync_to_usb_now": "Enviar para o USB agora",
    "video_quality_label": "Qualidade do vídeo (resolução):",
    "btn_sync_android_quick": "Enviar para o Android",
    "opt_vquality_best": "🎬 Melhor disponível (até 4K / 8K)",
    "opt_vquality_2160": "💎 4K Ultra HD (2160p)",
    "opt_vquality_1440": "✨ 2K QHD (1440p)",
    "opt_vquality_1080": "📺 Full HD (1080p)",
    "opt_vquality_720": "🎥 HD (720p)",
    "opt_vquality_480": "📱 SD (480p)",
    "opt_vquality_360": "⚡ 360p (economia de dados)",
    "opt_vquality_240": "📦 240p (baixa)",
    "opt_vquality_144": "🪶 144p (mínima)",
    "btn_play_audio": "▶️ Tocar",
    "btn_play_video": "🎬 Assistir",
    "btn_meta_tags": "🏷️ Dados",
    "btn_boost_db": "🔊 +6dB",
    "btn_sync_item": "🍎 Sincronizar",
    "license_active": "✓ Ativo • {id}",
    "license_inactive": "Não ativado",
    "btn_enter_serial": "Inserir serial",
    "license_dialog_title": "Ativar Mazekty Pro",
    "license_dialog_desc": "Cole aqui o serial completo.",
    "license_needed": "Este recurso é do Pro. Cole o seu serial para abrir.",
    "btn_activate": "Ativar",
    "license_done": "🎉 Pro está ativo",
    "btn_more": "Mais",
    "btn_versions": "Versões",
    "btn_rename": "✏️ Renomear",
    "btn_delete": "🗑️ Excluir",
    "rename_desc": "As versões editadas e as suas playlists também são atualizadas.",
    "delete_desc": "\"{name}\" irá para a lixeira e sairá das suas playlists.",
    "delete_done": "Movido para a lixeira",
    "player_prev": "Anterior",
    "player_next": "Próxima",
    "trim_bad_range": "O fim deve ser depois do início.",
    "tool_saved": "✓ Salvo: {file}",
    "tool_failed": "Algo deu errado. Tente novamente.",
    "merge_pick_two": "Escolha duas faixas diferentes para juntar.",
    "stems_done": "✓ 4 faixas salvas: voz, música, baixo e bateria",
    "identify_searching": "Buscando...",
    "identify_none": "Nenhum resultado. Tente renomear o arquivo para \"Artista - Música\".",
    "tags_saved": "✓ Salvo",
    "auto_retry_end": "Tentar novamente downloads com falha no fim da fila",
    "btn_denoise_execute": "Limpar Ruído do Áudio",
    "btn_identify_execute": "Buscar dados",
    "btn_merge_execute": "Mesclar e Criar Mix DJ",
    "btn_retry_failed": "Repetir Falhas",
    "btn_retry_now": "Tentar Novamente 🔄",
    "btn_stems_execute": "Extrair 4 Pistas Agora",
    "clipboard_detected": "Link de música copiado!",
    "clipboard_monitor": "Monitor Inteligente da Área de Transferência",
    "crossfade_duration": "Duração do Crossfade:",
    "denoise_desc": "Remove chiados e ruídos de fundo para vozes nítidas.",
    "denoise_hint": "💡 Ideal para gravações de voz, podcasts e arquivos com ruído.",
    "denoise_title": "Redutor de Ruído e Clarificador de Voz",
    "identify_desc": "Procura pelo nome da música o artista, o álbum e o ano. Confira antes de salvar.",
    "identify_title": "Buscar dados da música",
    "merger_desc": "Mescla duas músicas com transição suave crossfade.",
    "merger_title": "Mesclador de Áudio e DJ Crossfade",
    "retry_modal_title": "Alterar Formato / Qualidade e Repetir",
    "select_track1_label": "Primeira Faixa:",
    "select_track2_label": "Segunda Faixa:",
    "sleep_timer_desc": "O volume diminuirá gradualmente até a pausa:",
    "sleep_timer_title": "Temporizador de Suspensão",
    "stems_desc": "Divide músicas em 4 pistas: Voz, Música, Baixo e Bateria.",
    "stems_title": "Separador de Faixas IA (4 Stems)",
    "supported_platforms": "Plataformas Suportadas:",
    "vis_modal_title": "Visualizador de Espectro Neon",
    "lyrics_title": "Letras Sincronizadas",
    "lyrics_loading": "Buscando letras sincronizadas...",
    "lyrics_not_found": "Nenhuma letra sincronizada encontrada.",
    "lyrics_synced": "Karaokê Sincronizado ✓",
    "lyrics_plain": "Letra em Texto",
    "btn_save_lrc": "Salvar Arquivo .lrc",
    "lrc_saved": "Arquivo LRC salvo com sucesso!",
    "btn_mini_player": "Mini Player Flutuante",
    "btn_visualizer": "Visualizador de Espectro",
    "btn_sleep_timer": "Temporizador",
    "sleep_timer_active": "Temporizador ativo: {min}m restantes",
    "sleep_timer_off": "Temporizador desativado",
    "toast_download_now": "Baixar Agora",
    "toast_ignore": "Dispensar",
    "app_brand": "Mazekty",
    "nav_downloader": "Baixador",
    "nav_search": "Pesquisa Direta",
    "nav_library": "Biblioteca de Áudio",
    "nav_studio": "Pro Studio",
    "nav_sync": "Transferir e Sincronizar",
    "nav_settings": "Configurações",
    "links_label": "Links do YouTube (Vídeo, Playlist ou Múltiplas URLs):",
    "btn_paste": "📋 Colar",
    "btn_clear": "Limpar",
    "format_label": "Formato de download:",
    "quality_label": "Qualidade do áudio (Bitrate):",
    "speed_limit_label": "Limite de velocidade:",
    "speed_unlimited": "🚀 Ilimitado (Velocidade Máxima)",
    "embed_thumb": "Embutir capa",
    "embed_meta": "Embutir metadados ID3",
    "skip_feature": "⚡ Pular duplicados",
    "btn_analyze": "🔍 Analisar links",
    "btn_schedule": "Agendar download",
    "btn_download": "Adicionar à fila e baixar",
    "preview_title": "Análise de URLs e faixas",
    "btn_select_all": "Selecionar tudo",
    "btn_deselect_all": "Desmarcar tudo",
    "btn_close": "Fechar",
    "range_label": "Intervalo de faixas:",
    "btn_apply_range": "Aplicar intervalo",
    "btn_download_selected": "Baixar selecionados",
    "queue_title": "Fila em tempo real",
    "btn_pause_queue": "Pausar fila",
    "btn_resume_queue": "Retomar fila",
    "stat_total": "Total:",
    "stat_active": "Em andamento:",
    "stat_done": "Concluído:",
    "stat_skipped": "Ignorado:",
    "stat_fail": "Falhou:",
    "btn_clear_completed": "🧹 Limpar",
    "empty_tasks": "Nenhum download na fila no momento.",
    "search_banner_title": "Pesquisa direta no app",
    "search_banner_desc": "Pesquise qualquer música, artista ou álbum sem abrir o navegador.",
    "btn_search_now": "Pesquisar agora",
    "search_prompt": "Digite o que deseja ouvir e clique em Pesquisar agora",
    "library_title": "Biblioteca de músicas baixadas",
    "auto_refresh_badge": "Atualização automática ⚡",
    "btn_export_m3u": "Exportar M3U",
    "btn_refresh": "🔄 Atualizar",
    "btn_open_finder": "📂 Abrir pasta",
    "btn_browse_folder": "Procurar",
    "empty_library": "Nenhum arquivo nesta pasta ainda.",
    "sort_date_desc": "📅 Mais recente",
    "sort_date_asc": "📅 Mais antigo",
    "sort_name_asc": "🔤 Alfabético (A-Z)",
    "sort_size_desc": "💾 Maior tamanho",
    "trimmer_title": "Cortador de áudio e toques",
    "trimmer_desc": "Corte trechos ou exporte como toque de iPhone (.m4r).",
    "select_file_label": "Selecionar arquivo:",
    "start_sec_label": "Início (seg):",
    "end_sec_label": "Fim (seg):",
    "make_ringtone_label": "Criar toque de iPhone (.m4r)",
    "btn_trim_execute": "Cortar e salvar",
    "enhancer_title": "Normalizador de volume e reforço de graves",
    "enhancer_desc": "Padrão EBU R128 e graves encorpados.",
    "loudnorm_label": "Normalização de volume (EBU R128)",
    "bassboost_label": "Reforço de graves (+6dB Punch)",
    "btn_enhance_execute": "Aprimorar áudio",
    "vocal_remover_title": "Removedor de voz e Karaokê",
    "vocal_remover_desc": "Isole instrumentos através de cancelamento de fase estéreo.",
    "btn_vocal_execute": "Gerar Karaokê",
    "pitch_shifter_title": "Modificador de tom e andamento (Pitch & BPM)",
    "pitch_shifter_desc": "Altere a tonalidade musical e a velocidade sem perdas.",
    "pitch_label": "Tom (semitons):",
    "speed_label": "Velocidade (Tempo):",
    "btn_pitch_execute": "Aplicar ajustes",
    "spatial_title": "Áudio espacial 8D",
    "spatial_desc": "Som 360° imersivo para fones de ouvido.",
    "btn_spatial_execute": "Converter para áudio 8D",
    "equalizer_title": "Equalizador gráfico de 10 bandas",
    "equalizer_desc": "Predefinições de estúdio profissionais.",
    "eq_preset_label": "Predefinição:",
    "btn_eq_execute": "Aplicar equalizador",
    "silence_title": "Removedor de silêncio",
    "silence_desc": "Remove silêncio morto no início e no fim.",
    "btn_silence_execute": "Limpar silêncio",
    "converter_title": "Conversor em lote",
    "converter_desc": "Converta a pasta inteira para o formato escolhido.",
    "target_format_label": "Formato de destino:",
    "btn_convert_execute": "Converter tudo",
    "art_title": "Substituição de capa em alta resolução",
    "art_desc": "Incorpore imagens de capa diretamente nas faixas.",
    "select_image_label": "Escolher capa (JPG/PNG):",
    "btn_art_execute": "Incorporar capa",
    "applemusic_title": "Sincronização Apple Music e iPhone",
    "applemusic_desc": "Crie playlists e sincronize para o iPhone via Wi-Fi ou cabo.",
    "btn_sync_now": "Sincronizar faixa",
    "btn_sync_all": "Sincronizar tudo para a playlist",
    "playlist_name_label": "Nome da playlist:",
    "btn_sync_finder": "Sincronizar no Finder",
    "btn_mobile_airsync": "Transferir por QR Code",
    "btn_mobile_sync": "Celular (QR)",
    "mobile_sync_modal_title": "Sincronizar com iPhone e celular",
    "mobile_sync_hint": "Escaneie o QR code com o iPhone para ouvir ou baixar via Wi-Fi local:",
    "mobile_url_label": "Ou abra no Safari:",
    "setting_folder_title": "Pasta de download",
    "setting_folder_desc": "Local permanente de salvamento.",
    "setting_theme_mode": "Tema visual",
    "setting_theme_mode_desc": "Aparência da interface.",
    "setting_accent_title": "Cor de destaque",
    "setting_accent_desc": "Personalize cores e brilho dos botões.",
    "setting_lang_title": "Idioma do aplicativo",
    "setting_lang_desc": "Escolha o idioma de exibição.",
    "setting_os_title": "Sistema e ambiente",
    "setting_os_desc": "Sistema operacional e motor de áudio.",
    "status_connected": "Conectado ao servidor ✓",
    "status_connecting": "Conectando...",
    "status_reconnecting": "Reconectando...",
    "status_queued": "Na fila ⏳",
    "status_downloading": "Baixando... ⚡",
    "status_converting": "Processando... 🎛️",
    "status_completed": "Concluído ✓",
    "status_skipped": "Ignorado ⏭️",
    "status_cancelled": "Cancelado ✕",
    "status_failed": "Falhou ❌",
    "tag_editor_title": "Editor de tags ID3",
    "tag_title_label": "Título:",
    "tag_artist_label": "Artista:",
    "tag_album_label": "Álbum:",
    "tag_year_label": "Ano:",
    "tag_genre_label": "Gênero:",
    "btn_save_tags": "💾 Salvar no arquivo",
    "btn_cancel": "Cancelar",
    "schedule_modal_title": "Agendar download",
    "schedule_desc": "Minutos até iniciar o download automaticamente:",
    "schedule_delay_label": "Iniciar após (minutos):",
    "btn_confirm_schedule": "Confirmar ⏰",
    "sync_hero_title": "Central de transferência e sincronização (iOS e Android)",
    "sync_hero_desc": "Transmissão sem fio AirSync via QR, playlists Apple Music e sincronização USB Finder.",
    "sync_airsync_title": "AirSync sem fio instantâneo (QR Code)",
    "sync_airsync_subtitle": "Escaneie com a câmera do iPhone para abrir o reprodutor no Safari",
    "sync_apple_music_title": "Apple Music e Playlists",
    "sync_apple_music_subtitle": "Adicione faixas diretamente e crie playlists personalizadas",
    "sync_finder_title": "Sincronização por cabo USB (Finder macOS)",
    "sync_finder_subtitle": "Detecta e sincroniza dispositivos iPhone e iPad",
    "sync_network_adapter": "Interface de rede / IP:",
    "btn_download_zip_all": "Baixar tudo em ZIP (App Arquivos do iPhone)",
    "sync_zip_hint": "Salvo no app Arquivos do iOS e extraído com 1 toque.",
    "sync_guide_title": "Guia rápido para iPhone 📱:",
    "step1_title": "Mesmo Wi-Fi:",
    "step1_desc": "Conecte seu iPhone e o computador à mesma rede Wi-Fi.",
    "step2_title": "Escanear QR Code:",
    "step2_desc": "Abra a câmera do iOS e toque no link amarelo para abrir no Safari.",
    "step3_title": "Tocar ou salvar:",
    "step3_desc": "Reproduza em segundo plano na tela bloqueada ou baixe o ZIP.",
    "sync_playlist_label": "Nome da playlist:",
    "quick_tags": "Sugestões rápidas:",
    "btn_sync_all_playlist": "Sincronizar biblioteca e criar lista",
    "sync_single_track_label": "Ou sincronize uma faixa específica:",
    "select_file_placeholder": "-- Escolha um arquivo --",
    "btn_sync_single": "Sincronizar faixa",
    "btn_scan_devices": "Buscar dispositivos",
    "checking_devices": "Buscando dispositivos Apple via USB...",
    "connect_cable_hint": "Conecte o iPhone com um cabo Lightning ou Type-C.",
    "btn_open_finder_sync": "Abrir sincronização no Finder",
    "btn_goto_sync_tab": "Abrir aba Transferir e Sincronizar 📱",
    "btn_copy": "Copiar",
    "btn_open": "Abrir",
    "btn_ping": "Testar",
    "qr_loading": "Gerando QR Code...",
    "lang_select_label": "Idioma / Language",
    "url_placeholder": "Cole os links aqui... Vídeo, playlist ou vários links (um por linha)...",
    "search_input_placeholder": "Pesquisar por música ou artista... (ex: Adele, Coldplay)...",
    "library_filter_placeholder": "Filtrar faixas por nome...",
    "tab_sync_playlist_placeholder": "ex: Mazekty Top Hits",
    "range_to": "até",
    "pro_hero_title": "Estúdio Mazekty Pro",
    "pro_hero_subtitle": "Ferramentas avançadas de engenharia de áudio rodando 100% localmente sem assinaturas.",
    "spatial_hint": "💡 Recomenda-se fones de ouvido para a melhor experiência espacial 360°.",
    "opt_format_mp3": "🎵 MP3 (Padrão Universal)",
    "opt_format_m4a": "🍎 M4A (Apple AAC Alta Qualidade)",
    "opt_format_flac": "💎 FLAC (Lossless Qualidade Estúdio)",
    "opt_format_wav": "🎙️ WAV (Master de Estúdio Bruto)",
    "opt_format_mp4": "🎬 MP4 (Vídeo e Áudio HD)",
    "opt_quality_320": "⚡ 320 kbps (Ultra HD - Qualidade Máxima)",
    "opt_quality_256": "✨ 256 kbps (Alta Qualidade)",
    "opt_quality_192": "🎵 192 kbps (Qualidade Média)",
    "opt_quality_128": "📦 128 kbps (Padrão - Menor Tamanho)",
    "opt_speed_unlimited": "🚀 Ilimitado (Velocidade Máxima)",
    "opt_speed_3mb": "⚡ 3 MB/s (Rápido e Equilibrado)",
    "opt_speed_1mb": "🌐 1 MB/s (Economia de Dados)",
    "opt_speed_500kb": "🐌 500 KB/s (Baixo Consumo)",
    "opt_eq_bass": "🔊 Bass Boost (Graves Profundos)",
    "opt_eq_vocal": "🎤 Vocal Clarity (Vozes Claras)",
    "opt_eq_rock": "🎸 Rock & Acoustic (Energia ao Vivo)",
    "opt_eq_electro": "⚡ Electronic / Dance (Batidas Fortes)",
    "opt_eq_podcast": "🎙️ Podcast & Voice (Isolamento de Voz)",
    "opt_theme_dark": "🌌 Dark Glass (Padrão)",
    "opt_theme_oled": "🖤 OLED Black (Preto Puro)",
    "opt_theme_light": "☀️ Light Modern (Claro Moderno)",
    "setting_license_title": "Mazekty Pro",
    "setting_license_desc": "Desbloqueia a pesquisa, o estúdio, as transferências e os downloads agendados. Funciona sem internet.",
    "modal_step1": "✓ Passo 1: Abra a câmera do iPhone e escaneie o código QR.",
    "modal_step2": "✓ Passo 2: O Safari abrirá seu player instantaneamente.",
    "modal_step3": "✓ Passo 3: Toque em 'Baixar tudo em ZIP' para salvar no app Arquivos ou ouça em segundo plano!",
    "btn_done": "Concluído ✓",
    "splash_loading": "Inicializando motor de áudio Mazekty Pro...",
    "splash_ready": "Bem-vindo ao Mazekty Pro",
    "loading_view": "Carregando...",
    "sound_toggle_title": "Ativar / Desativar Sons",
  },
  "ru": {
    "update_available_title": "Доступно обновление Mazekty Pro!",
    "btn_update_now": "Обновить сейчас 🚀",
    "btn_check_updates": "Проверить",
    "setting_updates_title": "Автообновление",
    "setting_updates_desc": "Проверяет новые версии на GitHub и сохраняет ваши настройки.",
    "setting_cookies_title": "Cookies YouTube (против проверки на бота)",
    "setting_cookies_desc": "Используйте cookies.txt, если видео просит подтвердить, что вы не бот.",
    "btn_import_cookies": "Импортировать cookies.txt",
    "nav_videos": "Видео",
    "nav_playlists": "Плейлисты",
    "videos_title": "Видеотека и обработка",
    "videos_filter_placeholder": "Поиск по скачанным MP4...",
    "empty_videos": "Скачанных видео MP4 пока нет.",
    "btn_video_extract_audio": "Извлечь звук",
    "btn_video_compress": "Сжать до 720p (авто/телефон)",
    "video_trim_label": "Обрезать видео (секунды):",
    "btn_video_trim": "Обрезать и сохранить MP4",
    "btn_sync_car_usb": "На USB для авто",
    "playlists_list_title": "Плейлисты",
    "playlist_create_placeholder": "Название плейлиста (например, Авто, Спорт)...",
    "btn_create_playlist": "Создать",
    "empty_playlists": "Создайте первый плейлист, чтобы слушать музыку или переносить её на USB.",
    "select_playlist_prompt": "Выберите плейлист",
    "btn_play_all": "Играть всё",
    "btn_shuffle": "Вперемешку",
    "btn_add_to_playlist": "Добавить в плейлист",
    "empty_playlist_tracks": "Выберите плейлист или добавьте в него песни и видео.",
    "car_usb_title": "Синхронизация USB для авто (аудио + видео + M3U)",
    "car_usb_subtitle": "Находит флешку и копирует библиотеку или плейлисты для автомагнитолы.",
    "btn_scan_usb": "Найти флешки",
    "car_usb_drive_label": "Найденная флешка:",
    "car_usb_source_label": "Выберите плейлисты (каждый в своей папке):",
    "car_usb_mirror": "🔁 Удалять с флешки то, что убрано из плейлиста",
    "btn_add_to_playlist_short": "➕ Плейлист",
    "picker_title": "Добавить песни и видео из библиотеки",
    "picker_filter_placeholder": "Поиск...",
    "picker_select_all": "Выбрать всё",
    "picker_empty": "Вся библиотека уже в этом плейлисте.",
    "usb_pick_source": "Выберите хотя бы один плейлист.",
    "usb_pick_drive": "Сначала подключите флешку или выберите её папку.",
    "usb_checking": "Проверка флешки...",
    "usb_copying": "Копирование {done} из {total} • {mb} из {total_mb} МБ • {file}",
    "usb_confirm_delete": "С флешки будет удалено файлов: {n}. Их больше нет в плейлистах:",
    "usb_and_more": "...и ещё {n}",
    "usb_confirm_continue": "Продолжить?",
    "usb_no_space": "Недостаточно места: нужно {need} МБ, свободно {free} МБ.",
    "usb_done": "✅ Флешка синхронизирована. Скопировано {copied} ({mb} МБ), переименовано {moved}, удалено {deleted}, уже было {skipped}.",
    "usb_cancelled": "⏹️ Синхронизация остановлена. Скопировано файлов: {copied}. Запустите снова, чтобы продолжить.",
    "usb_failed_files": "⚠️ Не удалось скопировать ({n}): {names}",
    "usb_missing_files": "⚠️ Нет в папке загрузок ({n}): {names}",
    "usb_orphans": "ℹ️ На флешке остались плейлисты, которых здесь больше нет: {names}",
    "car_usb_all_library": "📚 Вся библиотека (аудио + видео)",
    "car_usb_folder_label": "Имя папки на флешке:",
    "car_usb_include_audio": "🎵 Включить аудио",
    "car_usb_include_videos": "🎬 Включить видео (MP4)",
    "car_usb_create_m3u": "📜 Создать плейлист .m3u для авто",
    "car_usb_preserve_order": "🔢 Нумеровать файлы, чтобы сохранить порядок (01 - ...)",
    "btn_sync_to_usb_now": "Перенести на флешку",
    "video_quality_label": "Качество видео (разрешение):",
    "btn_sync_android_quick": "На Android",
    "opt_vquality_best": "🎬 Лучшее доступное (до 4K / 8K)",
    "opt_vquality_2160": "💎 4K Ultra HD (2160p)",
    "opt_vquality_1440": "✨ 2K QHD (1440p)",
    "opt_vquality_1080": "📺 Full HD (1080p)",
    "opt_vquality_720": "🎥 HD (720p)",
    "opt_vquality_480": "📱 SD (480p)",
    "opt_vquality_360": "⚡ 360p (экономия трафика)",
    "opt_vquality_240": "📦 240p (низкое)",
    "opt_vquality_144": "🪶 144p (минимум)",
    "btn_play_audio": "▶️ Играть",
    "btn_play_video": "🎬 Смотреть",
    "btn_meta_tags": "🏷️ Теги",
    "btn_boost_db": "🔊 +6dB",
    "btn_sync_item": "🍎 Синхр.",
    "license_active": "✓ Активно • {id}",
    "license_inactive": "Не активировано",
    "btn_enter_serial": "Ввести ключ",
    "license_dialog_title": "Активация Mazekty Pro",
    "license_dialog_desc": "Вставьте сюда ключ целиком.",
    "license_needed": "Эта функция входит в Pro. Вставьте ключ, чтобы открыть её.",
    "btn_activate": "Активировать",
    "license_done": "🎉 Pro активирован",
    "btn_more": "Ещё",
    "btn_versions": "Версии",
    "btn_rename": "✏️ Переименовать",
    "btn_delete": "🗑️ Удалить",
    "rename_desc": "Изменённые версии и плейлисты тоже обновятся.",
    "delete_desc": "«{name}» попадёт в корзину и будет убран из плейлистов.",
    "delete_done": "Перемещено в корзину",
    "player_prev": "Предыдущая",
    "player_next": "Следующая",
    "trim_bad_range": "Конец должен быть позже начала.",
    "tool_saved": "✓ Сохранено: {file}",
    "tool_failed": "Что-то пошло не так. Попробуйте ещё раз.",
    "merge_pick_two": "Выберите два разных трека.",
    "stems_done": "✓ Сохранено 4 дорожки: вокал, музыка, бас и ударные",
    "identify_searching": "Поиск...",
    "identify_none": "Ничего не найдено. Переименуйте файл в «Исполнитель - Песня».",
    "tags_saved": "✓ Сохранено",
    "auto_retry_end": "Автоматически повторять неудачные загрузки в конце очереди",
    "btn_denoise_execute": "Очистить и Удалить Шум",
    "btn_identify_execute": "Найти данные",
    "btn_merge_execute": "Объединить и Сделать DJ-Микс",
    "btn_retry_failed": "Повторить Неудачные",
    "btn_retry_now": "Повторить Сейчас 🔄",
    "btn_stems_execute": "Разделить на 4 Дорожки",
    "clipboard_detected": "Обнаружена скопированная ссылка на музыку!",
    "clipboard_monitor": "Умный Монитор Буфера Обмена",
    "crossfade_duration": "Длительность Перехода:",
    "denoise_desc": "Удаляет шипение микрофона и фоновый шум для чистоты голоса.",
    "denoise_hint": "💡 Идеально для голосовых записей, подкастов и зашумленных файлов.",
    "denoise_title": "Шумоподавление и Очистка Голоса",
    "identify_desc": "Ищет по названию песни исполнителя, альбом и год. Проверьте результат перед сохранением.",
    "identify_title": "Данные о песне",
    "merger_desc": "Бесшовно объединяет два трека с плавным кроссфейдом.",
    "merger_title": "Сведение Аудио и DJ Crossfade",
    "retry_modal_title": "Изменить Формат / Качество и Повторить",
    "select_track1_label": "Первый Трек:",
    "select_track2_label": "Второй Трек:",
    "sleep_timer_desc": "Громкость плавно убавится, и плеер остановится автоматически:",
    "sleep_timer_title": "Умный Таймер Сна",
    "stems_desc": "Разделяет любой трек на 4 дорожки: Вокал, Музыка, Бас и Ударные.",
    "stems_title": "ИИ-Разделитель Дорожек (4 Stems)",
    "supported_platforms": "Поддерживаемые Платформы:",
    "vis_modal_title": "Неоновый Спектральный Анализатор",
    "lyrics_title": "Синхронизированный Текст",
    "lyrics_loading": "Загрузка караоке-текста...",
    "lyrics_not_found": "Синхронизированный текст не найден.",
    "lyrics_synced": "Караоке Синхронизировано ✓",
    "lyrics_plain": "Обычный Текст",
    "btn_save_lrc": "Сохранить Файл .lrc",
    "lrc_saved": "Файл LRC успешно сохранен!",
    "btn_mini_player": "Мини Плавающий Плеер",
    "btn_visualizer": "Спектральный Анализатор",
    "btn_sleep_timer": "Таймер Сна",
    "sleep_timer_active": "Таймер сна активен: осталось {min} мин",
    "sleep_timer_off": "Таймер сна выключен",
    "toast_download_now": "Скачать Сейчас",
    "toast_ignore": "Закрыть",
    "app_brand": "Mazekty",
    "nav_downloader": "Загрузчик",
    "nav_search": "Прямой поиск",
    "nav_library": "Аудио библиотека",
    "nav_studio": "Про Студия",
    "nav_sync": "Передача и синхронизация",
    "nav_settings": "Настройки",
    "links_label": "Ссылки YouTube (Видео, Плейлист или несколько URL):",
    "btn_paste": "📋 Вставить",
    "btn_clear": "Очистить",
    "format_label": "Формат загрузки:",
    "quality_label": "Качество звука (Битрейт):",
    "speed_limit_label": "Лимит скорости:",
    "speed_unlimited": "🚀 Без ограничений (Максимальная скорость)",
    "embed_thumb": "Встроить обложку",
    "embed_meta": "Встроить ID3-теги",
    "skip_feature": "⚡ Пропускать дубликаты",
    "btn_analyze": "🔍 Анализ ссылок",
    "btn_schedule": "Запланировать",
    "btn_download": "Добавить в очередь и скачать",
    "preview_title": "Анализ URL и треки",
    "btn_select_all": "Выбрать все",
    "btn_deselect_all": "Снять выбор",
    "btn_close": "Закрыть",
    "range_label": "Диапазон треков:",
    "btn_apply_range": "Применить",
    "btn_download_selected": "Скачать выбранные",
    "queue_title": "Очередь загрузки в реальном времени",
    "btn_pause_queue": "Пауза",
    "btn_resume_queue": "Продолжить",
    "stat_total": "Всего:",
    "stat_active": "В процессе:",
    "stat_done": "Готово:",
    "stat_skipped": "Пропущено:",
    "stat_fail": "Ошибка:",
    "btn_clear_completed": "🧹 Очистить",
    "empty_tasks": "В очереди нет активных загрузок.",
    "search_banner_title": "Прямой поиск в приложении",
    "search_banner_desc": "Ищите любые треки, исполнителей или альбомы без браузера.",
    "btn_search_now": "Искать сейчас",
    "search_prompt": "Введите запрос и нажмите 'Искать сейчас'",
    "library_title": "Загруженная аудиотека",
    "auto_refresh_badge": "Автообновление ⚡",
    "btn_export_m3u": "Экспорт M3U",
    "btn_refresh": "🔄 Обновить",
    "btn_open_finder": "📂 Открыть папку",
    "btn_browse_folder": "Обзор",
    "empty_library": "В этой папке пока нет файлов.",
    "sort_date_desc": "📅 Сначала новые",
    "sort_date_asc": "📅 Сначала старые",
    "sort_name_asc": "🔤 По алфавиту (А-Я)",
    "sort_size_desc": "💾 По размеру",
    "trimmer_title": "Обрезка аудио и создание рингтонов",
    "trimmer_desc": "Обрезайте треки или сохраняйте как рингтон iPhone (.m4r).",
    "select_file_label": "Выберите файл:",
    "start_sec_label": "Начало (сек):",
    "end_sec_label": "Конец (сек):",
    "make_ringtone_label": "Создать рингтон iPhone (.m4r)",
    "btn_trim_execute": "Обрезать и сохранить",
    "enhancer_title": "Нормализация громкости и басс-буст",
    "enhancer_desc": "Стандартизация уровня EBU R128 и глубокий бас.",
    "loudnorm_label": "Нормализация громкости (EBU R128)",
    "bassboost_label": "Усиление басов (+6dB Punch)",
    "btn_enhance_execute": "Улучшить звук",
    "vocal_remover_title": "Удаление вокала и караоке",
    "vocal_remover_desc": "Изолируйте инструментал через противофазное подавление вокала.",
    "btn_vocal_execute": "Создать караоке",
    "pitch_shifter_title": "Смена тональности и темпа (Pitch & BPM)",
    "pitch_shifter_desc": "Изменяйте тональность и скорость воспроизведения без потерь.",
    "pitch_label": "Тональность (полутоны):",
    "speed_label": "Скорость (Темп):",
    "btn_pitch_execute": "Применить настройки",
    "spatial_title": "8D Пространственный звук",
    "spatial_desc": "360-градусный объемный звук для наушников.",
    "btn_spatial_execute": "Конвертировать в 8D",
    "equalizer_title": "10-полосный эквалайзер",
    "equalizer_desc": "Профессиональные студийные пресеты.",
    "eq_preset_label": "Пресет:",
    "btn_eq_execute": "Применить эквалайзер",
    "silence_title": "Удаление тишины",
    "silence_desc": "Автоматическое удаление пауз в начале и конце.",
    "btn_silence_execute": "Очистить тишину",
    "converter_title": "Пакетный конвертер",
    "converter_desc": "Конвертируйте все файлы папки параллельно.",
    "target_format_label": "Целевой формат:",
    "btn_convert_execute": "Конвертировать все",
    "art_title": "Замена обложки высокого разрешения",
    "art_desc": "Встраивайте любые изображения в качестве обложки трека.",
    "select_image_label": "Выбрать изображение (JPG/PNG):",
    "btn_art_execute": "Встроить обложку",
    "applemusic_title": "Синхронизация с Apple Music и iPhone",
    "applemusic_desc": "Создавайте плейлисты и передавайте треки на iPhone по Wi-Fi или кабелю.",
    "btn_sync_now": "Синхронизировать трек",
    "btn_sync_all": "Синхронизировать все в плейлист",
    "playlist_name_label": "Название плейлиста:",
    "btn_sync_finder": "Синхронизация через Finder",
    "btn_mobile_airsync": "Передача по QR-коду",
    "btn_mobile_sync": "Мобильный (QR)",
    "mobile_sync_modal_title": "Синхронизация с iPhone и мобильными",
    "mobile_sync_hint": "Отсканируйте QR-код камерой iPhone для воспроизведения или загрузки по Wi-Fi:",
    "mobile_url_label": "Или откройте в Safari:",
    "setting_folder_title": "Папка загрузки",
    "setting_folder_desc": "Постоянное место сохранения файлов.",
    "setting_theme_mode": "Тема оформления",
    "setting_theme_mode_desc": "Внешний вид интерфейса.",
    "setting_accent_title": "Цвет акцента",
    "setting_accent_desc": "Цветовая схема кнопок и свечения.",
    "setting_lang_title": "Язык приложения",
    "setting_lang_desc": "Выберите язык интерфейса.",
    "setting_os_title": "Операционная система",
    "setting_os_desc": "Обнаруженная платформа и аудио-движок.",
    "status_connected": "Подключено к серверу ✓",
    "status_connecting": "Подключение...",
    "status_reconnecting": "Переподключение...",
    "status_queued": "В очереди ⏳",
    "status_downloading": "Загрузка... ⚡",
    "status_converting": "Обработка... 🎛️",
    "status_completed": "Готово ✓",
    "status_skipped": "Пропущено ⏭️",
    "status_cancelled": "Отменено ✕",
    "status_failed": "Ошибка ❌",
    "tag_editor_title": "Редактор ID3-тегов",
    "tag_title_label": "Название трека:",
    "tag_artist_label": "Исполнитель:",
    "tag_album_label": "Альбом:",
    "tag_year_label": "Год:",
    "tag_genre_label": "Жанр:",
    "btn_save_tags": "💾 Сохранить в файл",
    "btn_cancel": "Отмена",
    "schedule_modal_title": "Запланировать загрузку",
    "schedule_desc": "Через сколько минут начать автоматическую загрузку:",
    "schedule_delay_label": "Запуск через (минут):",
    "btn_confirm_schedule": "Подтвердить ⏰",
    "sync_hero_title": "Центр передачи и синхронизации (iOS и Android)",
    "sync_hero_desc": "Беспроводной AirSync по QR-коду, плейлисты Apple Music и синхронизация по кабелю в Finder.",
    "sync_airsync_title": "Мгновенный беспроводной AirSync (QR-код)",
    "sync_airsync_subtitle": "Наведите камеру iPhone для запуска плеера в Safari",
    "sync_apple_music_title": "Apple Music и плейлисты",
    "sync_apple_music_subtitle": "Импортируйте треки напрямую и создавайте плейлисты",
    "sync_finder_title": "Синхронизация по кабелю USB (Finder macOS)",
    "sync_finder_subtitle": "Обнаружение и синхронизация iPhone и iPad",
    "sync_network_adapter": "Сетевой интерфейс / IP:",
    "btn_download_zip_all": "Скачать все ZIP-архивом (Приложение Файлы на iPhone)",
    "sync_zip_hint": "Сохраняется в приложении Файлы iOS и распаковывается в 1 касание.",
    "sync_guide_title": "Быстрый старт для iPhone 📱:",
    "step1_title": "Общий Wi-Fi:",
    "step1_desc": "Убедитесь, что iPhone и компьютер подключены к одной сети Wi-Fi.",
    "step2_title": "Сканируйте QR:",
    "step2_desc": "Откройте камеру iOS и нажмите на желтую ссылку для Safari.",
    "step3_title": "Слушайте или сохраняйте:",
    "step3_desc": "Фоновое воспроизведение при заблокированном экране или загрузка ZIP.",
    "sync_playlist_label": "Имя плейлиста:",
    "quick_tags": "Быстрые варианты:",
    "btn_sync_all_playlist": "Синхронизировать всю библиотеку",
    "sync_single_track_label": "Или синхронизировать один трек:",
    "select_file_placeholder": "-- Выберите файл --",
    "btn_sync_single": "Синхронизировать трек",
    "btn_scan_devices": "Поиск устройств",
    "checking_devices": "Поиск подключенных устройств Apple через USB...",
    "connect_cable_hint": "Подключите iPhone кабелем Lightning или Type-C.",
    "btn_open_finder_sync": "Открыть синхронизацию в Finder",
    "btn_goto_sync_tab": "Открыть вкладку Передача и синхронизация 📱",
    "btn_copy": "Копировать",
    "btn_open": "Открыть",
    "btn_ping": "Проверить",
    "qr_loading": "Генерация QR-кода...",
    "lang_select_label": "Язык / Language",
    "url_placeholder": "Вставьте ссылки сюда... Видео, плейлист или несколько ссылок (по одной в строке)...",
    "search_input_placeholder": "Поиск по названию трека или исполнителю... (напр. Adele, Coldplay)...",
    "library_filter_placeholder": "Фильтр треков по названию...",
    "tab_sync_playlist_placeholder": "напр. Mazekty Top Hits",
    "range_to": "до",
    "pro_hero_title": "Студия Mazekty Pro",
    "pro_hero_subtitle": "Продвинутые инструменты аудиообработки, работающие на 100% локально без подписок.",
    "spatial_hint": "💡 Рекомендуется использовать наушники для максимального 360° пространственного звучания.",
    "opt_format_mp3": "🎵 MP3 (Универсальный стандарт)",
    "opt_format_m4a": "🍎 M4A (Apple AAC высокое качество)",
    "opt_format_flac": "💎 FLAC (Студийное без потерь Lossless)",
    "opt_format_wav": "🎙️ WAV (Несжатый студийный мастер)",
    "opt_format_mp4": "🎬 MP4 (HD Видео и аудио)",
    "opt_quality_320": "⚡ 320 кбит/с (Ultra HD - Максимальное)",
    "opt_quality_256": "✨ 256 кбит/с (Высокое качество)",
    "opt_quality_192": "🎵 192 кбит/с (Среднее качество)",
    "opt_quality_128": "📦 128 кбит/с (Стандарт - Меньший размер)",
    "opt_speed_unlimited": "🚀 Без ограничений (Макс. скорость)",
    "opt_speed_3mb": "⚡ 3 МБ/с (Быстро и стабильно)",
    "opt_speed_1mb": "🌐 1 МБ/с (Экономия трафика)",
    "opt_speed_500kb": "🐌 500 КБ/с (Медленное соединение)",
    "opt_eq_bass": "🔊 Bass Boost (Мощный бас)",
    "opt_eq_vocal": "🎤 Vocal Clarity (Чистый вокал)",
    "opt_eq_rock": "🎸 Rock & Acoustic (Живой звук)",
    "opt_eq_electro": "⚡ Electronic / Dance (Энергичные биты)",
    "opt_eq_podcast": "🎙️ Podcast & Voice (Выделение речи)",
    "opt_theme_dark": "🌌 Dark Glass (По умолчанию)",
    "opt_theme_oled": "🖤 OLED Black (Глубокий черный)",
    "opt_theme_light": "☀️ Light Modern (Светлая тема)",
    "setting_license_title": "Mazekty Pro",
    "setting_license_desc": "Открывает поиск, студию, перенос и загрузку по расписанию. Работает без интернета.",
    "modal_step1": "✓ Шаг 1: Откройте камеру iPhone и отсканируйте QR-код.",
    "modal_step2": "✓ Шаг 2: В Safari мгновенно откроется веб-плеер.",
    "modal_step3": "✓ Шаг 3: Нажмите 'Скачать все в ZIP' для сохранения в 'Файлы' или слушайте в фоне!",
    "btn_done": "Закрыть ✓",
    "splash_loading": "Инициализация аудиодвижка Mazekty Pro...",
    "splash_ready": "Добро пожаловать в Mazekty Pro",
    "loading_view": "Загрузка...",
    "sound_toggle_title": "Вкл / Выкл звуковые эффекты",
  }
};

// --- Web Audio Sound Synthesizer ---
let audioCtx = null;
function playUiSound(type = 'pop') {
  if (!soundEnabled) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    const now = audioCtx.currentTime;
    if (type === 'pop') {
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === 'success') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      osc.frequency.setValueAtTime(783.99, now + 0.16);
      osc.frequency.setValueAtTime(1046.50, now + 0.24);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (type === 'error') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(110, now + 0.2);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.2);
    }
  } catch (e) {}
}

// --- Confetti Animation ---
const confettiCanvas = document.getElementById('confettiCanvas');
let confettiCtx = confettiCanvas.getContext('2d');
let confettiParticles = [];
let confettiAnimId = null;

function resizeConfetti() {
  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeConfetti);
resizeConfetti();

function triggerConfetti() {
  const colors = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#38bdf8', '#a855f7'];
  for (let i = 0; i < 70; i++) {
    confettiParticles.push({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2,
      vx: (Math.random() - 0.5) * 16,
      vy: (Math.random() - 0.5) * 16 - 3,
      size: Math.random() * 8 + 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
      rotation: Math.random() * 360,
      vRot: (Math.random() - 0.5) * 10
    });
  }
  if (!confettiAnimId) renderConfetti();
}

function renderConfetti() {
  confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
  for (let i = confettiParticles.length - 1; i >= 0; i--) {
    let p = confettiParticles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.35; // gravity
    p.alpha -= 0.015;
    p.rotation += p.vRot;

    if (p.alpha <= 0) {
      confettiParticles.splice(i, 1);
      continue;
    }

    confettiCtx.save();
    confettiCtx.globalAlpha = p.alpha;
    confettiCtx.translate(p.x, p.y);
    confettiCtx.rotate((p.rotation * Math.PI) / 180);
    confettiCtx.fillStyle = p.color;
    confettiCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
    confettiCtx.restore();
  }

  if (confettiParticles.length > 0) {
    confettiAnimId = requestAnimationFrame(renderConfetti);
  } else {
    confettiAnimId = null;
  }
}

// --- Dynamic Ambient Floating Music Notes Background ---
const bgCanvas = document.getElementById('bgCanvas');
const bgCtx = bgCanvas.getContext('2d');
let bgNotes = [];

function resizeBg() {
  bgCanvas.width = window.innerWidth;
  bgCanvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeBg);
resizeBg();

const noteChars = ['♪', '♫', '♬', '♩', '✦'];
for (let i = 0; i < 25; i++) {
  bgNotes.push({
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    char: noteChars[Math.floor(Math.random() * noteChars.length)],
    size: Math.random() * 16 + 14,
    speedY: Math.random() * 0.5 + 0.2,
    speedX: (Math.random() - 0.5) * 0.4,
    opacity: Math.random() * 0.25 + 0.08
  });
}

function renderBg() {
  bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
  bgNotes.forEach(n => {
    n.y -= n.speedY;
    n.x += n.speedX;
    if (n.y < -20) n.y = bgCanvas.height + 20;
    if (n.x < -20) n.x = bgCanvas.width + 20;
    if (n.x > bgCanvas.width + 20) n.x = -20;

    bgCtx.font = `${n.size}px monospace`;
    bgCtx.fillStyle = `rgba(129, 140, 248, ${n.opacity})`;
    bgCtx.fillText(n.char, n.x, n.y);
  });
  requestAnimationFrame(renderBg);
}
renderBg();

// --- DOM Elements ---
const navItems = document.querySelectorAll('.nav-item');
const viewPanels = document.querySelectorAll('.view-panel');
const stageTitle = document.getElementById('stageTitle');
const sidebarLangSelect = document.getElementById('sidebarLangSelect');
const btnToggleLang = document.getElementById('btnToggleLang');
const langBadge = document.getElementById('langBadge');
const btnToggleSound = document.getElementById('btnToggleSound');
const soundIcon = document.getElementById('soundIcon');
const btnQuickFolder = document.getElementById('btnQuickFolder');
const topFolderLabel = document.getElementById('topFolderLabel');
const btnOpenSidebarFolder = document.getElementById('btnOpenSidebarFolder');
const osBadgeLabel = document.getElementById('osBadgeLabel');

// Splash & Progress Elements
const appSplashScreen = document.getElementById('appSplashScreen');
const splashProgressFill = document.getElementById('splashProgressFill');
const splashStatusText = document.getElementById('splashStatusText');
const topProgressBar = document.getElementById('topProgressBar');
const topProgressBarFill = document.getElementById('topProgressBarFill');
const viewSpinnerOverlay = document.getElementById('viewSpinnerOverlay');
const viewSpinnerText = document.getElementById('viewSpinnerText');

// Downloader Elements
const urlInput = document.getElementById('urlInput');
const formatSelect = document.getElementById('formatSelect');
const qualitySelect = document.getElementById('qualitySelect');
const qualityLabel = document.getElementById('qualityLabel');
const qualityWrapper = document.getElementById('qualityWrapper');
const speedLimitSelect = document.getElementById('speedLimitSelect');
const embedThumbnail = document.getElementById('embedThumbnail');
const embedMetadata = document.getElementById('embedMetadata');
const btnPaste = document.getElementById('btnPaste');
const btnClear = document.getElementById('btnClear');
const btnAnalyze = document.getElementById('btnAnalyze');
const btnDownload = document.getElementById('btnDownload');
const btnDownloadText = document.getElementById('btnDownloadText');
const btnScheduleModal = document.getElementById('btnScheduleModal');

// Queue Controls
const btnPauseResumeQueue = document.getElementById('btnPauseResumeQueue');
const pauseQueueIcon = document.getElementById('pauseQueueIcon');
const pauseQueueText = document.getElementById('pauseQueueText');
const tasksList = document.getElementById('tasksList');
const emptyTasks = document.getElementById('emptyTasks');
const btnClearCompleted = document.getElementById('btnClearCompleted');

// Stats Elements
const statTotal = document.getElementById('statTotal');
const statActive = document.getElementById('statActive');
const statDone = document.getElementById('statDone');
const statSkipped = document.getElementById('statSkipped');
const statFail = document.getElementById('statFail');

// Preview Elements
const previewCard = document.getElementById('previewCard');
const previewList = document.getElementById('previewList');
const btnClosePreview = document.getElementById('btnClosePreview');
const playlistStatsBadge = document.getElementById('playlistStatsBadge');
const btnSelectAllPreview = document.getElementById('btnSelectAllPreview');
const btnDeselectAllPreview = document.getElementById('btnDeselectAllPreview');
const rangeSelectorRow = document.getElementById('rangeSelectorRow');
const rangeStart = document.getElementById('rangeStart');
const rangeEnd = document.getElementById('rangeEnd');
const btnApplyRange = document.getElementById('btnApplyRange');
const btnDownloadSelected = document.getElementById('btnDownloadSelected');

// Search Elements
const searchInput = document.getElementById('searchInput');
const btnSearchGo = document.getElementById('btnSearchGo');
const searchResults = document.getElementById('searchResults');
const searchFormatSelect = document.getElementById('searchFormatSelect');
const searchQualitySelect = document.getElementById('searchQualitySelect');
const searchQualityLabel = document.getElementById('searchQualityLabel');

// Video Modal Elements
const videoModalOverlay = document.getElementById('videoModalOverlay');
const btnCloseVideoModal = document.getElementById('btnCloseVideoModal');
const videoModalTitle = document.getElementById('videoModalTitle');
const globalVideoPlayer = document.getElementById('globalVideoPlayer');

// Library Elements
const libraryList = document.getElementById('libraryList');
const emptyLibrary = document.getElementById('emptyLibrary');
const btnRefreshLibrary = document.getElementById('btnRefreshLibrary');
const btnOpenLibraryFolder = document.getElementById('btnOpenLibraryFolder');
const btnExportM3U = document.getElementById('btnExportM3U');
const libraryFilterInput = document.getElementById('libraryFilterInput');
const librarySortSelect = document.getElementById('librarySortSelect');

// Studio Elements
const trimFileSelect = document.getElementById('trimFileSelect');
const trimStart = document.getElementById('trimStart');
const trimEnd = document.getElementById('trimEnd');
const trimIsRingtone = document.getElementById('trimIsRingtone');
const btnDoTrim = document.getElementById('btnDoTrim');

const enhanceFileSelect = document.getElementById('enhanceFileSelect');
const enhanceNorm = document.getElementById('enhanceNorm');
const enhanceBass = document.getElementById('enhanceBass');
const btnDoEnhance = document.getElementById('btnDoEnhance');

const vocalFileSelect = document.getElementById('vocalFileSelect');
const btnDoVocalRemove = document.getElementById('btnDoVocalRemove');

const pitchFileSelect = document.getElementById('pitchFileSelect');
const pitchSlider = document.getElementById('pitchSlider');
const pitchValueLabel = document.getElementById('pitchValueLabel');
const speedSlider = document.getElementById('speedSlider');
const speedValueLabel = document.getElementById('speedValueLabel');
const btnDoPitchSpeed = document.getElementById('btnDoPitchSpeed');

const spatialFileSelect = document.getElementById('spatialFileSelect');
const btnDoSpatial8D = document.getElementById('btnDoSpatial8D');

const eqFileSelect = document.getElementById('eqFileSelect');
const eqPresetSelect = document.getElementById('eqPresetSelect');
const btnDoEqualizer = document.getElementById('btnDoEqualizer');

const silenceFileSelect = document.getElementById('silenceFileSelect');
const btnDoSilenceRemove = document.getElementById('btnDoSilenceRemove');

const batchFormatSelect = document.getElementById('batchFormatSelect');
const btnDoBatchConvert = document.getElementById('btnDoBatchConvert');

const artFileSelect = document.getElementById('artFileSelect');
const artImageInput = document.getElementById('artImageInput');
const btnDoReplaceArtwork = document.getElementById('btnDoReplaceArtwork');

const syncPlaylistName = document.getElementById('syncPlaylistName');
const syncFileSelect = document.getElementById('syncFileSelect');
const btnSyncAppleMusic = document.getElementById('btnSyncAppleMusic');
const btnSyncAllAppleMusic = document.getElementById('btnSyncAllAppleMusic');
const btnSyncIosFinder = document.getElementById('btnSyncIosFinder');
const btnOpenMobileSyncModal = document.getElementById('btnOpenMobileSyncModal');
const btnLibraryMobileSync = document.getElementById('btnLibraryMobileSync');

// Settings Elements
const settingsFolderInput = document.getElementById('settingsFolderInput');
const btnSettingsBrowseFolder = document.getElementById('btnSettingsBrowseFolder');
const settingsThemeModeSelect = document.getElementById('settingsThemeModeSelect');
const settingsLangSelect = document.getElementById('settingsLangSelect');
const colorDots = document.querySelectorAll('.color-dot');

// Modals
const tagModalOverlay = document.getElementById('tagModalOverlay');
const btnCloseTagModal = document.getElementById('btnCloseTagModal');
const btnCancelTagEdit = document.getElementById('btnCancelTagEdit');
const btnSaveTagEdit = document.getElementById('btnSaveTagEdit');
const tagEditFilename = document.getElementById('tagEditFilename');
const tagTitleInput = document.getElementById('tagTitleInput');
const tagArtistInput = document.getElementById('tagArtistInput');
const tagAlbumInput = document.getElementById('tagAlbumInput');
const tagYearInput = document.getElementById('tagYearInput');
const tagGenreInput = document.getElementById('tagGenreInput');

const scheduleModalOverlay = document.getElementById('scheduleModalOverlay');
const btnCloseScheduleModal = document.getElementById('btnCloseScheduleModal');
const btnCancelSchedule = document.getElementById('btnCancelSchedule');
const btnConfirmSchedule = document.getElementById('btnConfirmSchedule');
const scheduleDelayMinutes = document.getElementById('scheduleDelayMinutes');

const mobileModalOverlay = document.getElementById('mobileModalOverlay');
const btnCloseMobileModal = document.getElementById('btnCloseMobileModal');
const btnDoneMobileModal = document.getElementById('btnDoneMobileModal');
const qrcodeContainer = document.getElementById('qrcodeContainer');
const mobileUrlInput = document.getElementById('mobileUrlInput');
const btnCopyMobileUrl = document.getElementById('btnCopyMobileUrl');

// Floating Bottom Player
const playerWidget = document.getElementById('playerWidget');
const nowPlayingTitle = document.getElementById('nowPlayingTitle');
const globalAudioPlayer = document.getElementById('globalAudioPlayer');
const btnPlayerAppleSync = document.getElementById('btnPlayerAppleSync');
const btnPlayerClose = document.getElementById('btnPlayerClose');

// --- NEW FEATURES DOM REFERENCES ---
const platformChips = document.querySelectorAll('.platform-chip');
const autoRetryFailedToggle = document.getElementById('autoRetryFailedToggle');
const btnRetryFailed = document.getElementById('btnRetryFailed');

const retryModalOverlay = document.getElementById('retryModalOverlay');
const btnCloseRetryModal = document.getElementById('btnCloseRetryModal');
const btnCancelRetryModal = document.getElementById('btnCancelRetryModal');
const btnConfirmRetrySingle = document.getElementById('btnConfirmRetrySingle');
const retryItemId = document.getElementById('retryItemId');
const retryTrackTitleText = document.getElementById('retryTrackTitleText');
const retryFormatSelect = document.getElementById('retryFormatSelect');
const retryQualitySelect = document.getElementById('retryQualitySelect');
const retryQualityLabel = document.getElementById('retryQualityLabel');

const clipboardMonitorToggle = document.getElementById('clipboardMonitorToggle');
const clipboardToast = document.getElementById('clipboardToast');
const clipboardToastUrl = document.getElementById('clipboardToastUrl');
const btnClipboardAdd = document.getElementById('btnClipboardAdd');
const btnClipboardDismiss = document.getElementById('btnClipboardDismiss');

const btnPlayerLyrics = document.getElementById('btnPlayerLyrics');
const btnPlayerVisualizer = document.getElementById('btnPlayerVisualizer');
const btnPlayerSleepTimer = document.getElementById('btnPlayerSleepTimer');
const btnPlayerMini = document.getElementById('btnPlayerMini');

const lyricsDrawer = document.getElementById('lyricsDrawer');
const btnCloseLyrics = document.getElementById('btnCloseLyrics');
const lyricsTrackTitle = document.getElementById('lyricsTrackTitle');
const lyricsArtistName = document.getElementById('lyricsArtistName');
const btnSaveLrc = document.getElementById('btnSaveLrc');
const lyricsContainer = document.getElementById('lyricsContainer');

const visualizerOverlay = document.getElementById('visualizerOverlay');
const btnCloseVisualizer = document.getElementById('btnCloseVisualizer');
const visModeSelect = document.getElementById('visModeSelect');
const spectrumCanvas = document.getElementById('spectrumCanvas');

const sleepTimerModal = document.getElementById('sleepTimerModal');
const btnCloseSleepTimer = document.getElementById('btnCloseSleepTimer');
const sleepTimerStatus = document.getElementById('sleepTimerStatus');
const sleepOptionBtns = document.querySelectorAll('.sleep-option-btn');

// Studio Tools 11-14 DOM References
const stemsFileSelect = document.getElementById('stemsFileSelect');
const btnDoStems = document.getElementById('btnDoStems');
const stemsFeedback = document.getElementById('stemsFeedback');

const mergeFileSelect1 = document.getElementById('mergeFileSelect1');
const mergeFileSelect2 = document.getElementById('mergeFileSelect2');
const crossfadeSlider = document.getElementById('crossfadeSlider');
const crossfadeValueLabel = document.getElementById('crossfadeValueLabel');
const btnDoMerge = document.getElementById('btnDoMerge');

const denoiseFileSelect = document.getElementById('denoiseFileSelect');
const btnDoDenoise = document.getElementById('btnDoDenoise');

const identifyFileSelect = document.getElementById('identifyFileSelect');
const btnDoIdentify = document.getElementById('btnDoIdentify');
const identifyResultBox = document.getElementById('identifyResultBox');


// --- Navigation Handling ---
navItems.forEach(item => {
  item.addEventListener('click', () => {
    playUiSound('pop');
    const viewName = item.dataset.view;
    switchView(viewName);
  });
});

// --- Top Progress & View Spinner Management ---
function showTopProgress() {
  if (topProgressBar) topProgressBar.classList.add('active');
}

function hideTopProgress() {
  if (topProgressBar) topProgressBar.classList.remove('active');
}

function showViewSpinner(textKey = 'loading_view') {
  if (viewSpinnerOverlay) {
    if (viewSpinnerText && i18n[currentLang] && i18n[currentLang][textKey]) {
      viewSpinnerText.textContent = i18n[currentLang][textKey];
    }
    viewSpinnerOverlay.classList.add('show');
  }
}

function hideViewSpinner() {
  if (viewSpinnerOverlay) {
    viewSpinnerOverlay.classList.remove('show');
  }
}

// --- Splash Screen Lifecycle ---
let splashDismissed = false;
function dismissSplashScreen() {
  if (splashDismissed || !appSplashScreen) return;
  splashDismissed = true;
  if (splashProgressFill) splashProgressFill.style.width = '100%';
  if (splashStatusText && i18n[currentLang] && i18n[currentLang].splash_ready) {
    splashStatusText.textContent = i18n[currentLang].splash_ready;
  }
  setTimeout(() => {
    appSplashScreen.classList.add('fade-out');
    setTimeout(() => {
      appSplashScreen.style.display = 'none';
    }, 600);
  }, 400);
}

// Animate splash progress on startup
if (splashProgressFill) {
  setTimeout(() => { if (!splashDismissed) splashProgressFill.style.width = '45%'; }, 150);
  setTimeout(() => { if (!splashDismissed) splashProgressFill.style.width = '80%'; }, 500);
}
// Fallback dismissal
setTimeout(dismissSplashScreen, 1200);

const PRO_VIEWS = ['search', 'studio', 'sync'];
let isPro = null; // Unknown until the server answers; the server refuses by itself either way.
let licenseId = null;

function switchView(viewName) {
  if (activeView === viewName) return;
  if (PRO_VIEWS.includes(viewName) && !requirePro(() => switchView(viewName))) return;
  activeView = viewName;
  navItems.forEach(nav => nav.classList.toggle('active', nav.dataset.view === viewName));
  viewPanels.forEach(panel => panel.classList.toggle('active', panel.id === `view-${viewName}`));

  const titleKey = `nav_${viewName}`;
  if (stageTitle && i18n[currentLang] && i18n[currentLang][titleKey]) {
    stageTitle.textContent = i18n[currentLang][titleKey];
  }

  showTopProgress();

  if (viewName === 'library' || viewName === 'studio' || viewName === 'videos' || viewName === 'playlists') {
    showViewSpinner();
    const p = Promise.all([
      fetchLibrary(),
      viewName === 'playlists' && typeof loadPlaylists === 'function' ? loadPlaylists() : Promise.resolve()
    ]);
    p.finally(() => {
      hideViewSpinner();
      hideTopProgress();
    });
  } else if (viewName === 'sync') {
    showViewSpinner();
    const p = Promise.all([
      loadSyncTabState(),
      typeof refreshUsbDrives === 'function' ? refreshUsbDrives() : Promise.resolve(),
      typeof loadPlaylists === 'function' ? loadPlaylists() : Promise.resolve()
    ]);
    p.finally(() => {
      hideViewSpinner();
      hideTopProgress();
    });
  } else {
    setTimeout(() => {
      hideTopProgress();
    }, 250);
  }
}

// --- Dynamic Audio/Video Quality Selector Manager ---
const lastSelectedQuality = {
  downloader: { audio: '320', video: 'best' },
  search: { audio: '320', video: 'best' },
  retry: { audio: '192', video: '720' }
};

function getT(key, fallback = '') {
  return (i18n[currentLang] && i18n[currentLang][key]) || (i18n['en'] && i18n['en'][key]) || fallback;
}

function getAudioQualityOptions() {
  return [
    { value: '320', label: getT('opt_quality_320', '⚡ 320 kbps (Ultra HD)') },
    { value: '256', label: getT('opt_quality_256', '✨ 256 kbps (High)') },
    { value: '192', label: getT('opt_quality_192', '🎵 192 kbps (Medium)') },
    { value: '128', label: getT('opt_quality_128', '📦 128 kbps (Standard)') }
  ];
}

function getVideoQualityOptions() {
  return [
    { value: 'best', label: getT('opt_vquality_best', '🎬 Best Available (Up to 4K / 8K)') },
    { value: '2160', label: getT('opt_vquality_2160', '💎 4K Ultra HD (2160p)') },
    { value: '1440', label: getT('opt_vquality_1440', '✨ 2K QHD (1440p)') },
    { value: '1080', label: getT('opt_vquality_1080', '📺 Full HD (1080p)') },
    { value: '720', label: getT('opt_vquality_720', '🎥 HD (720p)') },
    { value: '480', label: getT('opt_vquality_480', '📱 SD (480p)') },
    { value: '360', label: getT('opt_vquality_360', '⚡ 360p (Data Saver)') },
    { value: '240', label: getT('opt_vquality_240', '📦 240p (Low)') },
    { value: '144', label: getT('opt_vquality_144', '🪶 144p (Minimum)') }
  ];
}

function syncQualitySelector(formatEl, qualityEl, labelEl, scopeKey, preserveCurrent = false) {
  if (!formatEl || !qualityEl) return;
  const isVideo = (formatEl.value === 'mp4');
  const state = lastSelectedQuality[scopeKey] || { audio: '320', video: '1080' };

  if (preserveCurrent && qualityEl.value) {
    if (isVideo && ['best', '2160', '1440', '1080', '720', '480', '360', '240', '144'].includes(qualityEl.value)) {
      state.video = qualityEl.value;
    } else if (!isVideo && ['320', '256', '192', '128'].includes(qualityEl.value)) {
      state.audio = qualityEl.value;
    }
  }

  if (labelEl) {
    labelEl.textContent = isVideo
      ? getT('video_quality_label', 'Video Quality (Resolution):')
      : getT('quality_label', 'Audio Quality (Bitrate):');
  }

  const options = isVideo ? getVideoQualityOptions() : getAudioQualityOptions();
  const targetValue = isVideo ? state.video : state.audio;
  qualityEl.innerHTML = '';
  options.forEach(optData => {
    const opt = document.createElement('option');
    opt.value = optData.value;
    opt.textContent = optData.label;
    if (optData.value === targetValue) opt.selected = true;
    qualityEl.appendChild(opt);
  });

  if (qualityWrapper && formatEl === formatSelect) {
    qualityWrapper.style.display = 'flex';
  }
}

function syncAllQualitySelectors(preserveCurrent = true) {
  syncQualitySelector(formatSelect, qualitySelect, qualityLabel, 'downloader', preserveCurrent);
  syncQualitySelector(searchFormatSelect, searchQualitySelect, searchQualityLabel, 'search', preserveCurrent);
  syncQualitySelector(retryFormatSelect, retryQualitySelect, retryQualityLabel, 'retry', preserveCurrent);
}

if (formatSelect) {
  formatSelect.addEventListener('change', () => {
    syncQualitySelector(formatSelect, qualitySelect, qualityLabel, 'downloader', false);
    if (searchFormatSelect) {
      searchFormatSelect.value = formatSelect.value;
      syncQualitySelector(searchFormatSelect, searchQualitySelect, searchQualityLabel, 'search', false);
    }
  });
}

if (qualitySelect) {
  qualitySelect.addEventListener('change', () => {
    const isVideo = (formatSelect && formatSelect.value === 'mp4');
    lastSelectedQuality.downloader[isVideo ? 'video' : 'audio'] = qualitySelect.value;
  });
}

if (searchFormatSelect) {
  searchFormatSelect.addEventListener('change', () => {
    syncQualitySelector(searchFormatSelect, searchQualitySelect, searchQualityLabel, 'search', false);
  });
}

if (searchQualitySelect) {
  searchQualitySelect.addEventListener('change', () => {
    const isVideo = (searchFormatSelect && searchFormatSelect.value === 'mp4');
    lastSelectedQuality.search[isVideo ? 'video' : 'audio'] = searchQualitySelect.value;
  });
}

if (retryFormatSelect) {
  retryFormatSelect.addEventListener('change', () => {
    syncQualitySelector(retryFormatSelect, retryQualitySelect, retryQualityLabel, 'retry', false);
  });
}

if (retryQualitySelect) {
  retryQualitySelect.addEventListener('change', () => {
    const isVideo = (retryFormatSelect && retryFormatSelect.value === 'mp4');
    lastSelectedQuality.retry[isVideo ? 'video' : 'audio'] = retryQualitySelect.value;
  });
}

// --- Theme and Accent Management ---
function applyTheme(themeMode, accentColor) {
  const currentMode = themeMode || document.documentElement.getAttribute('data-theme') || localStorage.getItem('mazekty_theme_mode') || 'dark';
  const currentAccent = accentColor || document.documentElement.getAttribute('data-accent') || localStorage.getItem('mazekty_theme_accent') || 'violet';
  document.documentElement.setAttribute('data-theme', currentMode);
  document.documentElement.setAttribute('data-accent', currentAccent);
  try {
    localStorage.setItem('mazekty_theme_mode', currentMode);
    localStorage.setItem('mazekty_theme_accent', currentAccent);
  } catch(e) {}
  if (settingsThemeModeSelect) settingsThemeModeSelect.value = currentMode;
  colorDots.forEach(dot => {
    dot.classList.toggle('active', dot.dataset.color === currentAccent);
  });
}

settingsThemeModeSelect.addEventListener('change', async () => {
  const mode = settingsThemeModeSelect.value;
  applyTheme(mode, document.documentElement.getAttribute('data-accent'));
  await saveConfigToServer({ theme_mode: mode });
});

colorDots.forEach(dot => {
  dot.addEventListener('click', async () => {
    playUiSound('pop');
    const color = dot.dataset.color;
    applyTheme(document.documentElement.getAttribute('data-theme'), color);
    await saveConfigToServer({ theme_accent: color });
  });
});

// --- Language Switching (8 Global Languages) ---
const supportedLanguages = ['en', 'ar', 'es', 'fr', 'de', 'tr', 'pt', 'ru'];

if (sidebarLangSelect) {
  sidebarLangSelect.addEventListener('change', () => {
    playUiSound('pop');
    setLanguage(sidebarLangSelect.value);
  });
}

if (btnToggleLang) {
  btnToggleLang.addEventListener('click', () => {
    playUiSound('pop');
    const currentIndex = supportedLanguages.indexOf(currentLang);
    const nextIndex = (currentIndex + 1) % supportedLanguages.length;
    setLanguage(supportedLanguages[nextIndex]);
  });
}

if (settingsLangSelect) {
  settingsLangSelect.addEventListener('change', () => {
    setLanguage(settingsLangSelect.value);
  });
}


// --- Authentic Vector SVG Flags (Windows & Cross-Platform Support) ---
const FLAG_SVGS = {
  ar: `<svg viewBox="0 0 640 480" class="svg-flag-icon"><path fill="#ce1126" d="M0 0h640v160H0z"/><path fill="#fff" d="M0 160h640v160H0z"/><path fill="#000" d="M0 320h640v160H0z"/><circle cx="320" cy="240" r="24" fill="#c09300"/></svg>`,
  en: `<svg viewBox="0 0 640 480" class="svg-flag-icon"><clipPath id="uk-c"><path d="M0 0v480h640V0z"/></clipPath><g clip-path="url(#uk-c)"><path fill="#012169" d="M0 0h640v480H0z"/><path d="M0 0l640 480M640 0L0 480" stroke="#fff" stroke-width="60"/><path d="M0 0l640 480M640 0L0 480" stroke="#c8102e" stroke-width="40"/><path d="M320 0v480M0 240h640" stroke="#fff" stroke-width="100"/><path d="M320 0v480M0 240h640" stroke="#c8102e" stroke-width="60"/></g></svg>`,
  es: `<svg viewBox="0 0 640 480" class="svg-flag-icon"><path fill="#aa151b" d="M0 0h640v120H0zM0 360h640v120H0z"/><path fill="#f1bf00" d="M0 120h640v240H0z"/></svg>`,
  fr: `<svg viewBox="0 0 640 480" class="svg-flag-icon"><path fill="#002654" d="M0 0h213.3v480H0z"/><path fill="#fff" d="M213.3 0h213.4v480H213.3z"/><path fill="#ce1126" d="M426.7 0H640v480H426.7z"/></svg>`,
  de: `<svg viewBox="0 0 640 480" class="svg-flag-icon"><path fill="#000" d="M0 0h640v160H0z"/><path fill="#d00" d="M0 160h640v160H0z"/><path fill="#ffce00" d="M0 320h640v160H0z"/></svg>`,
  tr: `<svg viewBox="0 0 640 480" class="svg-flag-icon"><path fill="#e30a17" d="M0 0h640v480H0z"/><circle cx="260" cy="240" r="110" fill="#fff"/><circle cx="290" cy="240" r="88" fill="#e30a17"/><polygon fill="#fff" points="360,240 400,252 385,216 385,264 400,228"/></svg>`,
  pt: `<svg viewBox="0 0 640 480" class="svg-flag-icon"><path fill="#046a38" d="M0 0h256v480H0z"/><path fill="#da291c" d="M256 0h384v480H256z"/><circle cx="256" cy="240" r="60" fill="#ffcd00"/></svg>`,
  ru: `<svg viewBox="0 0 640 480" class="svg-flag-icon"><path fill="#fff" d="M0 0h640v160H0z"/><path fill="#0039a6" d="M0 160h640v160H0z"/><path fill="#d52b1e" d="M0 320h640v160H0z"/></svg>`
};

const LANG_NAMES = {
  ar: "العربية",
  en: "English",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
  tr: "Türkçe",
  pt: "Português",
  ru: "Русский"
};

function setupCustomLanguageDropdown(selectEl) {
  if (!selectEl) return;
  const parent = selectEl.parentElement;
  if (!parent) return;

  // Hide the native select
  selectEl.style.display = 'none';

  // Check if custom wrap already exists
  let customWrap = parent.querySelector('.custom-lang-wrap');
  if (customWrap) customWrap.remove();

  customWrap = document.createElement('div');
  customWrap.className = 'custom-lang-wrap';

  const currentCode = selectEl.value || currentLang || 'ar';
  const flagSvg = FLAG_SVGS[currentCode] || FLAG_SVGS['ar'];
  const nameLabel = LANG_NAMES[currentCode] || 'العربية';

  customWrap.innerHTML = `
    <button type="button" class="custom-lang-btn" aria-haspopup="listbox">
      <span class="custom-lang-flag">${flagSvg}</span>
      <span class="custom-lang-name">${nameLabel}</span>
      <span class="custom-lang-arrow">▾</span>
    </button>
    <div class="custom-lang-menu">
      ${supportedLanguages.map(l => `
        <div class="custom-lang-item ${l === currentCode ? 'active' : ''}" data-lang="${l}">
          <span class="custom-lang-flag">${FLAG_SVGS[l] || ''}</span>
          <span class="custom-lang-label">${LANG_NAMES[l]}</span>
        </div>
      `).join('')}
    </div>
  `;

  parent.appendChild(customWrap);

  const btn = customWrap.querySelector('.custom-lang-btn');
  const menu = customWrap.querySelector('.custom-lang-menu');

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    document.querySelectorAll('.custom-lang-menu.open').forEach(m => {
      if (m !== menu) m.classList.remove('open');
    });
    menu.classList.toggle('open');
  });

  menu.querySelectorAll('.custom-lang-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      const selected = item.dataset.lang;
      menu.classList.remove('open');
      playUiSound('pop');
      selectEl.value = selected;
      setLanguage(selected);
    });
  });
}

function updateCustomLangDropdowns(lang) {
  document.querySelectorAll('.custom-lang-wrap').forEach(wrap => {
    const btn = wrap.querySelector('.custom-lang-btn');
    if (btn) {
      const flagEl = btn.querySelector('.custom-lang-flag');
      const nameEl = btn.querySelector('.custom-lang-name');
      if (flagEl) flagEl.innerHTML = FLAG_SVGS[lang] || '';
      if (nameEl) nameEl.textContent = LANG_NAMES[lang] || lang;
    }
    wrap.querySelectorAll('.custom-lang-item').forEach(item => {
      item.classList.toggle('active', item.dataset.lang === lang);
    });
  });
}

// Close custom menus on outside click
document.addEventListener('click', () => {
  document.querySelectorAll('.custom-lang-menu.open').forEach(m => m.classList.remove('open'));
});

function setLanguage(lang) {
  if (!i18n[lang]) lang = 'ar';
  currentLang = lang;
  document.documentElement.lang = lang;
  document.documentElement.dir = (lang === 'ar' ? 'rtl' : 'ltr');
  try { localStorage.setItem('mazekty_lang', lang); } catch(e) {}
  updateCustomLangDropdowns(lang);
  if (langBadge) langBadge.textContent = lang.toUpperCase();
  if (sidebarLangSelect) sidebarLangSelect.value = lang;
  if (settingsLangSelect) settingsLangSelect.value = lang;

  // 1. Text elements
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.dataset.i18n;
    if (i18n[lang] && i18n[lang][key]) {
      el.textContent = i18n[lang][key];
    } else if (i18n['en'] && i18n['en'][key]) {
      el.textContent = i18n['en'][key];
    }
  });

  // 2. Placeholders
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
    const key = el.dataset.i18nPlaceholder;
    if (i18n[lang] && i18n[lang][key]) {
      el.placeholder = i18n[lang][key];
    } else if (i18n['en'] && i18n['en'][key]) {
      el.placeholder = i18n['en'][key];
    }
  });

  // 3. Tooltip titles
  document.querySelectorAll('[data-i18n-title]').forEach(el => {
    const key = el.dataset.i18nTitle;
    if (i18n[lang] && i18n[lang][key]) {
      el.title = i18n[lang][key];
    } else if (i18n['en'] && i18n['en'][key]) {
      el.title = i18n['en'][key];
    }
  });

  renderLicense();

  const titleKey = `nav_${activeView}`;
  if (stageTitle) {
    if (i18n[lang] && i18n[lang][titleKey]) {
      stageTitle.textContent = i18n[lang][titleKey];
    } else if (i18n['en'] && i18n['en'][titleKey]) {
      stageTitle.textContent = i18n['en'][titleKey];
    }
  }

  syncAllQualitySelectors(true);
  if (cachedLibraryFiles && cachedLibraryFiles.length > 0) {
    renderLibrary();
    if (typeof renderVideos === 'function') renderVideos();
  }
  if (typeof renderPlaylists === 'function') renderPlaylists();
  if (typeof renderUsbSources === 'function') renderUsbSources();
  if (typeof populateSyncFiles === 'function') populateSyncFiles();

  saveConfigToServer({ language: lang });
}

// --- Sound Effects Toggle ---
btnToggleSound.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  soundIcon.textContent = soundEnabled ? '🔊' : '🔇';
  playUiSound('pop');
});

// --- WebSocket Realtime Handling ---
function setupWebSocket() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}/ws`;

  socket = new WebSocket(wsUrl);

  socket.onopen = () => {
    dismissSplashScreen();
    const connText = document.getElementById('connectionText');
    const connBadge = document.getElementById('connectionBadge');
    if (connText) connText.textContent = i18n[currentLang].status_connected;
    if (connBadge) connBadge.className = 'status-indicator-wrap connected';
    if (reconnectTimer) {
      clearInterval(reconnectTimer);
      reconnectTimer = null;
    }
  };

  socket.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      handleWsEvent(data);
    } catch (e) {}
  };

  socket.onclose = () => {
    const connText = document.getElementById('connectionText');
    const connBadge = document.getElementById('connectionBadge');
    if (connText) connText.textContent = i18n[currentLang].status_reconnecting;
    if (connBadge) connBadge.className = 'status-indicator-wrap error';

    if (!reconnectTimer) {
      reconnectTimer = setInterval(setupWebSocket, 2500);
    }
  };
}

function handleWsEvent(msg) {
  switch (msg.event) {
    case 'init_state':
      if (msg.stats) updateStats(msg.stats);
      if (msg.is_paused !== undefined) updateQueuePauseUI(msg.is_paused);
      if (msg.config) applyServerConfig(msg.config);
      if (msg.items && msg.items.length > 0) {
        emptyTasks.style.display = 'none';
        msg.items.forEach(renderQueueItem);
      }
      break;

    case 'queue_paused':
      updateQueuePauseUI(true);
      break;

    case 'queue_resumed':
      updateQueuePauseUI(false);
      break;

    case 'items_queued':
      emptyTasks.style.display = 'none';
      if (msg.stats) updateStats(msg.stats);
      if (msg.items) msg.items.forEach(renderQueueItem);
      playUiSound('pop');
      break;

    case 'item_started':
      if (msg.stats) updateStats(msg.stats);
      updateTaskStatus(msg.item_id, 'downloading', i18n[currentLang].status_downloading, msg.title);
      break;

    case 'progress':
      updateTaskProgress(
        msg.item_id,
        msg.percent,
        msg.speed,
        msg.eta,
        msg.status,
        msg.title,
        msg.downloaded_mb,
        msg.total_mb,
        msg.stage_text
      );
      break;

    case 'item_completed':
      if (msg.stats) updateStats(msg.stats);
      updateTaskStatus(msg.item_id, 'completed', i18n[currentLang].status_completed, msg.title);
      playUiSound('success');
      triggerConfetti();
      fetchLibrary();
      checkAutoRetryAtEnd();
      break;

    case 'item_skipped':
      if (msg.stats) updateStats(msg.stats);
      updateTaskStatus(msg.item_id, 'skipped', i18n[currentLang].status_skipped, msg.title);
      break;

    case 'item_cancelled':
      if (msg.stats) updateStats(msg.stats);
      updateTaskStatus(msg.item_id, 'cancelled', i18n[currentLang].status_cancelled, msg.title);
      break;

    case 'item_error':
      if (msg.stats) updateStats(msg.stats);
      updateTaskStatus(msg.item_id, 'error', i18n[currentLang].status_failed, msg.title, msg.error);
      playUiSound('error');
      checkAutoRetryAtEnd();
      break;

    case 'stats_update':
      if (msg.stats) updateStats(msg.stats);
      checkAutoRetryAtEnd();
      break;

    case 'update_available':
      handleUpdateAvailableEvent(msg);
      break;

    case 'update_progress':
      handleUpdateProgressEvent(msg);
      break;

    case 'update_downloaded':
      handleUpdateDownloadedEvent(msg);
      break;

    case 'update_error':
      handleUpdateErrorEvent(msg);
      break;
  }
}

function updateQueuePauseUI(paused) {
  isQueuePaused = paused;
  if (pauseQueueIcon) pauseQueueIcon.textContent = paused ? '▶️' : '⏸️';
  if (pauseQueueText) pauseQueueText.textContent = paused ? i18n[currentLang].btn_resume_queue : i18n[currentLang].btn_pause_queue;
  btnPauseResumeQueue.classList.toggle('danger', paused);
}

btnPauseResumeQueue.addEventListener('click', async () => {
  playUiSound('pop');
  const endpoint = isQueuePaused ? '/api/queue/resume' : '/api/queue/pause';
  await fetch(endpoint, { method: 'POST' });
});

function updateStats(newStats) {
  stats = newStats;
  statTotal.textContent = stats.total || 0;
  statActive.textContent = stats.in_progress || 0;
  statDone.textContent = stats.completed || 0;
  statSkipped.textContent = stats.skipped || 0;
  statFail.textContent = stats.failed || 0;
}

function formatQualityTag(format, quality) {
  if (!format) return '';
  const fmt = format.toUpperCase();
  if (!quality) return fmt;
  if (format.toLowerCase() === 'mp4') {
    if (quality === 'best') return `${fmt} • MAX`;
    return `${fmt} • ${String(quality).replace(/p$/i, '')}p`;
  }
  if (['flac', 'wav'].includes(format.toLowerCase())) return fmt;
  return `${fmt} • ${quality}k`;
}

function renderQueueItem(item) {
  const indexBadge = (item.playlist_index && item.playlist_total)
    ? `<span class="badge-index">#${item.playlist_index}/${item.playlist_total}</span>`
    : '';

  const qTag = formatQualityTag(item.audio_format, item.quality);
  const formatBadge = qTag ? `<span class="badge-pro task-format-badge">${qTag}</span>` : '';

  if (currentTasks[item.id]) {
    const existingCard = currentTasks[item.id];
    existingCard.className = `task-card glass-card status-${item.status}`;
    const pill = existingCard.querySelector('.task-status-pill');
    if (pill) pill.textContent = getStatusLabel(item.status);
    const fmtEl = existingCard.querySelector('.task-format-badge');
    if (fmtEl && qTag) fmtEl.textContent = qTag;
    const fill = existingCard.querySelector('.progress-bar-fill');
    if (fill) {
      fill.className = 'progress-bar-fill';
      fill.style.width = '0%';
    }
    const percentEl = existingCard.querySelector('.task-percent');
    if (percentEl) percentEl.textContent = '0%';
    const metricsEl = existingCard.querySelector('.task-metrics');
    if (metricsEl) metricsEl.textContent = '';
    const retryBtn = existingCard.querySelector('.task-retry-btn');
    if (retryBtn) retryBtn.classList.toggle('hidden', item.status !== 'error');
    return;
  }

  const card = document.createElement('div');
  card.className = `task-card glass-card status-${item.status}`;
  card.id = `task-${item.id}`;

  card.innerHTML = `
    <div class="task-header">
      <div class="task-title-wrap">
        ${indexBadge}
        ${formatBadge}
        <span class="task-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</span>
      </div>
      <div class="task-header-actions">
        <span class="task-status-pill">${getStatusLabel(item.status)}</span>
        <button type="button" class="btn-cancel-item task-retry-btn ${item.status === 'error' ? '' : 'hidden'}" title="تغيير الصيغة والمحاولة" onclick="openRetryModal('${item.id}', '${escapeHtml(item.title).replace(/'/g, "\\'")}')">🔄</button>
        <button type="button" class="btn-cancel-item" title="إلغاء التنزيل" onclick="cancelQueueItem('${item.id}')">✕</button>
      </div>
    </div>
    <div class="progress-bar-wrap">
      <div class="progress-bar-fill" style="width: 0%"></div>
    </div>
    <div class="task-footer">
      <span class="task-percent">0%</span>
      <span class="task-metrics"></span>
    </div>
  `;

  tasksList.prepend(card);
  currentTasks[item.id] = card;
}

window.cancelQueueItem = async function(itemId) {
  playUiSound('pop');
  await fetch(`/api/queue/cancel/${itemId}`, { method: 'POST' });
};

function updateTaskStatus(itemId, statusClass, statusText, title, errorDetail) {
  let card = currentTasks[itemId];
  if (!card) return;

  card.className = `task-card glass-card status-${statusClass}`;
  const pill = card.querySelector('.task-status-pill');
  if (pill) pill.textContent = statusText;

  const titleEl = card.querySelector('.task-title');
  if (titleEl && title) titleEl.textContent = title;

  const fill = card.querySelector('.progress-bar-fill');
  const percentEl = card.querySelector('.task-percent');
  const metricsEl = card.querySelector('.task-metrics');

  if (statusClass === 'completed') {
    if (fill) fill.style.width = '100%';
    if (percentEl) percentEl.textContent = '100%';
    if (metricsEl) metricsEl.textContent = '✓';
  } else if (statusClass === 'skipped') {
    if (fill) fill.style.width = '100%';
    if (percentEl) percentEl.textContent = '⏭️';
    if (metricsEl) metricsEl.textContent = 'موجود مسبقاً';
  } else if (statusClass === 'cancelled') {
    if (metricsEl) metricsEl.textContent = 'تم الإلغاء من الطابور';
  } else if (statusClass === 'error') {
    if (metricsEl) metricsEl.textContent = errorDetail ? errorDetail.slice(0, 50) : 'خطأ';
    const retryBtn = card.querySelector('.task-retry-btn');
    if (retryBtn) retryBtn.classList.remove('hidden');
  } else {
    const retryBtn = card.querySelector('.task-retry-btn');
    if (retryBtn) retryBtn.classList.add('hidden');
  }
}

function updateTaskProgress(itemId, percent, speed, eta, statusText, title, downloadedMb, totalMb, stageText) {
  let card = currentTasks[itemId];
  if (!card) return;

  const fill = card.querySelector('.progress-bar-fill');
  const percentEl = card.querySelector('.task-percent');
  const metricsEl = card.querySelector('.task-metrics');
  const pill = card.querySelector('.task-status-pill');
  const titleEl = card.querySelector('.task-title');

  if (titleEl && title) titleEl.textContent = title;

  if (fill) {
    fill.classList.remove('indeterminate', 'stage-converting', 'stage-processing');

    if (statusText === 'converting') {
      fill.classList.add('stage-converting');
      fill.style.width = '100%';
      if (percentEl) percentEl.textContent = '100%';
      if (pill) pill.textContent = stageText || (currentLang === 'ar' ? 'تحويل الصوت (FFmpeg)...' : 'Converting Audio (FFmpeg)...');
      if (metricsEl) metricsEl.textContent = currentLang === 'ar' ? '⚙️ جاري دمج ومعالجة المسارات...' : '⚙️ Processing & encoding stream...';
      return;
    }

    if (statusText === 'processing') {
      fill.classList.add('stage-processing');
      fill.style.width = '100%';
      if (percentEl) percentEl.textContent = '100%';
      if (pill) pill.textContent = stageText || (currentLang === 'ar' ? 'معالجة الغلاف والوسوم...' : 'Embedding Art & Tags...');
      if (metricsEl) metricsEl.textContent = currentLang === 'ar' ? '🎨 جاري حفظ صورة الغلاف وبيانات ID3...' : '🎨 Tagging audio & album artwork...';
      return;
    }

    if (percent === -1 || (percent <= 0 && downloadedMb > 0)) {
      fill.classList.add('indeterminate');
      if (percentEl) percentEl.textContent = `${downloadedMb || 0} MB`;
    } else {
      fill.style.width = `${percent}%`;
      if (percentEl) {
        if (downloadedMb && totalMb && totalMb > 0) {
          percentEl.textContent = `${percent}% (${downloadedMb}/${totalMb} MB)`;
        } else if (downloadedMb) {
          percentEl.textContent = `${percent}% (${downloadedMb} MB)`;
        } else {
          percentEl.textContent = `${percent}%`;
        }
      }
    }
  }

  let metricsStr = '';
  if (speed) metricsStr += `🚀 ${speed} `;
  if (eta) metricsStr += `⏳ ${eta}`;
  if (metricsEl) metricsEl.textContent = metricsStr;

  if (pill && statusText === 'downloading') {
    pill.textContent = (i18n[currentLang] && i18n[currentLang].status_downloading) || 'جاري التنزيل...';
  }
}

function getStatusLabel(status) {
  switch (status) {
    case 'queued': return i18n[currentLang].status_queued;
    case 'downloading': return i18n[currentLang].status_downloading;
    case 'converting': return i18n[currentLang].status_converting;
    case 'completed': return i18n[currentLang].status_completed;
    case 'skipped': return i18n[currentLang].status_skipped;
    case 'cancelled': return i18n[currentLang].status_cancelled;
    default: return status;
  }
}

// --- Clipboard & Input Tools ---
btnPaste.addEventListener('click', async () => {
  playUiSound('pop');
  try {
    const text = await navigator.clipboard.readText();
    if (text) {
      urlInput.value = (urlInput.value ? urlInput.value + '\n' : '') + text.trim();
      urlInput.focus();
    }
  } catch (err) {
    alert(currentLang === 'ar' ? 'يرجى لصق الرابط يدوياً داخل المربع.' : 'Please paste URL manually.');
  }
});

btnClear.addEventListener('click', () => {
  urlInput.value = '';
  urlInput.focus();
});

btnClearCompleted.addEventListener('click', async () => {
  playUiSound('pop');
  const finishedCards = tasksList.querySelectorAll('.status-completed, .status-skipped, .status-cancelled, .status-error');
  finishedCards.forEach(c => {
    const id = c.id.replace('task-', '');
    delete currentTasks[id];
    c.remove();
  });
  if (tasksList.children.length <= 1) {
    emptyTasks.style.display = 'block';
  }
  try {
    await fetch('/api/queue/clear-completed', { method: 'POST' });
  } catch (e) {}
});

// --- URL Analyzer & Playlist Range Picker ---
btnAnalyze.addEventListener('click', async () => {
  const rawUrls = urlInput.value.trim();
  if (!rawUrls) {
    alert(currentLang === 'ar' ? 'يرجى إدخال رابط يوتيوب أولاً.' : 'Please enter a YouTube link.');
    return;
  }

  playUiSound('pop');
  btnAnalyze.disabled = true;
  btnAnalyze.textContent = currentLang === 'ar' ? 'جاري الفحص...' : 'Analyzing...';

  try {
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: rawUrls })
    });
    const result = await res.json();
    displayPreview(result);
  } catch (e) {
    alert('Analysis error');
  } finally {
    btnAnalyze.disabled = false;
    btnAnalyze.textContent = i18n[currentLang].btn_analyze;
  }
});

function displayPreview(data) {
  previewList.innerHTML = '';
  previewDataList = [];
  previewCard.classList.remove('hidden');

  let totalItemsCount = 0;

  if (data.results) {
    data.results.forEach(r => {
      if (r.status === 'success' && r.data) {
        const item = r.data;
        if (item.is_playlist) {
          totalItemsCount += item.count;
          rangeSelectorRow.style.display = 'flex';
          rangeStart.value = 1;
          rangeEnd.value = item.count;
          playlistStatsBadge.textContent = `قائمة تشغيل: ${item.count} مقطع`;

          (item.entries || []).forEach((e, idx) => {
            previewDataList.push({ id: e.id, title: e.title, url: e.url, index: idx + 1 });
          });
        } else {
          totalItemsCount += 1;
          rangeSelectorRow.style.display = 'none';
          const quals = Array.isArray(item.available_qualities) && item.available_qualities.length > 0
            ? item.available_qualities
            : null;
          if (quals) {
            playlistStatsBadge.textContent = `${quals.slice(0, 4).join(' • ')}`;
          } else {
            playlistStatsBadge.textContent = currentLang === 'ar' ? 'رابط مفرد' : 'Single Item';
          }
          previewDataList.push({
            id: item.id,
            title: item.title,
            url: item.url,
            index: 1,
            available_qualities: quals
          });
        }
      }
    });
  }

  renderPreviewItems();
}

function renderPreviewItems() {
  previewList.innerHTML = '';
  previewDataList.forEach((e) => {
    const row = document.createElement('div');
    row.className = 'preview-item-row';
    const qualPill = (e.available_qualities && e.available_qualities.length > 0)
      ? `<span class="preview-qualities-tag">${e.available_qualities.slice(0, 5).join(' / ')}</span>`
      : '';
    row.innerHTML = `
      <label class="preview-check-wrap">
        <input type="checkbox" class="preview-checkbox" data-url="${escapeHtml(e.url)}" checked />
        <span class="preview-index-tag">#${e.index}</span>
        <span class="preview-track-title">${escapeHtml(e.title)}</span>
        ${qualPill}
      </label>
    `;
    previewList.appendChild(row);
  });
}

btnSelectAllPreview.addEventListener('click', () => {
  previewList.querySelectorAll('.preview-checkbox').forEach(cb => cb.checked = true);
});

btnDeselectAllPreview.addEventListener('click', () => {
  previewList.querySelectorAll('.preview-checkbox').forEach(cb => cb.checked = false);
});

btnApplyRange.addEventListener('click', () => {
  const start = parseInt(rangeStart.value, 10) || 1;
  const end = parseInt(rangeEnd.value, 10) || previewDataList.length;
  previewDataList.forEach((e, i) => {
    const cb = previewList.querySelectorAll('.preview-checkbox')[i];
    if (cb) cb.checked = (e.index >= start && e.index <= end);
  });
  playUiSound('pop');
});

btnClosePreview.addEventListener('click', () => {
  previewCard.classList.add('hidden');
});

btnDownloadSelected.addEventListener('click', () => {
  const selectedCbs = previewList.querySelectorAll('.preview-checkbox:checked');
  const selectedUrls = Array.from(selectedCbs).map(cb => cb.dataset.url);
  if (selectedUrls.length === 0) {
    alert(currentLang === 'ar' ? 'يرجى تحديد مقطع واحد على الأقل.' : 'Please select at least one track.');
    return;
  }
  startDownloadProcess(selectedUrls);
});

// --- Download Execution ---
btnDownload.addEventListener('click', () => {
  startDownloadProcess();
});

async function startDownloadProcess(specificUrls = null) {
  const rawUrls = urlInput.value.trim();
  if (!rawUrls && (!specificUrls || specificUrls.length === 0)) {
    alert(currentLang === 'ar' ? 'يرجى إدخال رابط يوتيوب أولاً.' : 'Please enter a YouTube link.');
    return;
  }

  playUiSound('pop');
  btnDownload.disabled = true;
  btnDownloadText.textContent = currentLang === 'ar' ? 'جاري الإضافة...' : 'Adding to Queue...';

  const selectedFormat = formatSelect.value;
  const selectedQuality = qualitySelect.value;
  const speedLimit = parseInt(speedLimitSelect.value, 10) || 0;

  try {
    const res = await fetch('/api/download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        urls: specificUrls ? specificUrls.join('\n') : rawUrls,
        quality: selectedQuality,
        audio_format: selectedFormat,
        embed_thumbnail: embedThumbnail.checked,
        embed_metadata: embedMetadata.checked,
        rate_limit_kbps: speedLimit > 0 ? speedLimit : null,
        folder: topFolderLabel.title || null
      })
    });

    if (res.ok) {
      btnDownloadText.textContent = i18n[currentLang].btn_download;
      previewCard.classList.add('hidden');
      urlInput.value = '';
    } else {
      const err = await res.json();
      alert(err.detail || 'Download error');
    }
  } catch (e) {
    alert('Connection error');
  } finally {
    btnDownload.disabled = false;
    btnDownloadText.textContent = i18n[currentLang].btn_download;
  }
}

// --- Schedule Modal Trigger ---
btnScheduleModal.addEventListener('click', () => {
  if (!requirePro(() => btnScheduleModal.click())) return;
  scheduleModalOverlay.classList.remove('hidden');
});

btnCloseScheduleModal.addEventListener('click', () => {
  scheduleModalOverlay.classList.add('hidden');
});

btnCancelSchedule.addEventListener('click', () => {
  scheduleModalOverlay.classList.add('hidden');
});

btnConfirmSchedule.addEventListener('click', async () => {
  const delayMin = parseInt(scheduleDelayMinutes.value, 10) || 60;
  const delaySec = delayMin * 60;
  const rawUrls = urlInput.value.trim();
  if (!rawUrls) {
    alert(currentLang === 'ar' ? 'يرجى إدخال روابط يوتيوب أولاً.' : 'Please enter links first.');
    return;
  }

  playUiSound('pop');
  try {
    const res = await fetch('/api/schedule-download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        delay_seconds: delaySec,
        download_request: {
          urls: rawUrls,
          quality: qualitySelect.value,
          audio_format: formatSelect.value,
          embed_thumbnail: embedThumbnail.checked,
          embed_metadata: embedMetadata.checked,
          rate_limit_kbps: parseInt(speedLimitSelect.value, 10) || null,
          folder: topFolderLabel.title || null
        }
      })
    });
    const data = await res.json();
    alert(data.message);
    scheduleModalOverlay.classList.add('hidden');
  } catch (e) {
    alert('Schedule error');
  }
});

// --- Search Handling ---
btnSearchGo.addEventListener('click', doSearch);
searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') doSearch();
});

async function doSearch() {
  const query = searchInput.value.trim();
  if (!query) return;

  playUiSound('pop');
  btnSearchGo.disabled = true;
  btnSearchGo.innerHTML = `<span>⏳</span> <span>${currentLang === 'ar' ? 'جاري البحث...' : 'Searching...'}</span>`;

  try {
    const res = await fetch('/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: query, limit: 12 })
    });
    const data = await res.json();
    renderSearchResults(data.results || []);
  } catch (e) {
    alert('Search error');
  } finally {
    btnSearchGo.disabled = false;
    btnSearchGo.innerHTML = `<span>🔍</span> <span>${i18n[currentLang].btn_search_now}</span>`;
  }
}

function formatDurationSec(sec) {
  if (!sec || isNaN(sec)) return '';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function renderSearchResults(results) {
  searchResults.innerHTML = '';
  if (results.length === 0) {
    searchResults.innerHTML = `<div class="empty-search-state"><p>${currentLang === 'ar' ? 'لم يتم العثور على نتائج' : 'No results found'}</p></div>`;
    return;
  }

  results.forEach(r => {
    const card = document.createElement('div');
    card.className = 'search-card glass-card';
    const durStr = formatDurationSec(r.duration);
    const thumbHtml = r.thumbnail
      ? `<img src="${escapeHtml(r.thumbnail)}" class="search-thumb" loading="lazy" alt="${escapeHtml(r.title)}" />`
      : `<div class="search-thumb-fallback">🎵</div>`;
    const durHtml = durStr ? `<span class="search-duration">${durStr}</span>` : '';

    card.innerHTML = `
      <div class="search-thumb-wrap">
        ${thumbHtml}
        ${durHtml}
      </div>
      <div class="search-info">
        <h4 class="search-title" title="${escapeHtml(r.title)}">${escapeHtml(r.title)}</h4>
        <span class="search-channel">${escapeHtml(r.uploader || '')}</span>
        <button type="button" class="btn-search-download hover-lift">
          <span>📥</span>
          <span>${currentLang === 'ar' ? 'تحميل الآن' : 'Download'}</span>
        </button>
      </div>
    `;
    const dlBtn = card.querySelector('.btn-search-download');
    if (dlBtn) {
      dlBtn.addEventListener('click', () => downloadSingleDirect(r.url, r.title));
    }
    searchResults.appendChild(card);
  });
}

window.downloadSingleDirect = async function(url, title) {
  playUiSound('pop');
  const chosenFmt = (searchFormatSelect && searchFormatSelect.value) || formatSelect.value || 'mp3';
  const chosenQual = (searchQualitySelect && searchQualitySelect.value) || qualitySelect.value || '320';
  await fetch('/api/download', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      urls: url,
      quality: chosenQual,
      audio_format: chosenFmt,
      embed_thumbnail: true,
      embed_metadata: true,
      folder: topFolderLabel.title || null
    })
  });
  switchView('downloader');
};

// --- Library Handling (Filtering, Sorting, Tags, Boost, M3U) ---
async function fetchLibrary() {
  try {
    const res = await fetch(`/api/downloads?folder=${encodeURIComponent(topFolderLabel.title || '')}`);
    const data = await res.json();
    cachedLibraryFiles = data.files || [];
    window.cachedLibraryFiles = cachedLibraryFiles;
    renderLibrary();
    if (typeof renderVideos === 'function') renderVideos();
    populateStudioSelects();
    if (typeof populateSyncFiles === 'function') populateSyncFiles();
    if (typeof renderTrackPicker === 'function') renderTrackPicker();
  } catch (e) {}
}

btnRefreshLibrary.addEventListener('click', () => {
  playUiSound('pop');
  fetchLibrary();
});

btnExportM3U.addEventListener('click', async () => {
  playUiSound('pop');
  try {
    const res = await fetch('/api/export-m3u', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folder: topFolderLabel.title || null })
    });
    const data = await res.json();
    if (res.ok) {
      triggerConfetti();
      playUiSound('success');
      alert(currentLang === 'ar' ? `📜 تم تصدير قائمة التشغيل بنجاح:\n${data.file}` : `📜 Exported M3U Playlist:\n${data.file}`);
    }
  } catch (e) {
    alert('M3U export error');
  }
});

libraryFilterInput.addEventListener('input', renderLibrary);
librarySortSelect.addEventListener('change', renderLibrary);

function renderLibrary() {
  const filterText = (libraryFilterInput.value || '').toLowerCase();
  const sortMode = librarySortSelect.value;

  const compare = (a, b) => {
    if (sortMode === 'date_desc') return b.modified - a.modified;
    if (sortMode === 'date_asc') return a.modified - b.modified;
    if (sortMode === 'name_asc') return a.name.localeCompare(b.name);
    if (sortMode === 'size_desc') return b.size_mb - a.size_mb;
    return 0;
  };
  const audio = cachedLibraryFiles.filter(f => !f.is_video).sort(compare);
  const matches = f => f.name.toLowerCase().includes(filterText);
  const versionsOf = f => audio.filter(v => v.parent === f.name);
  const filtered = audio.filter(f => !f.parent && (matches(f) || versionsOf(f).some(matches)));
  const queue = filtered.map(f => f.name);

  libraryList.innerHTML = '';
  if (filtered.length === 0) {
    emptyLibrary.style.display = 'block';
    emptyLibrary.textContent = i18n[currentLang].empty_library;
    libraryList.appendChild(emptyLibrary);
    return;
  }

  emptyLibrary.style.display = 'none';
  filtered.forEach(f => {
    const versions = versionsOf(f);
    libraryList.appendChild(buildLibraryRow(f, queue, versions.length));
    const showAll = openVersions.has(f.name);
    const shown = versions.filter(v => showAll || (filterText && matches(v)));
    if (shown.length === 0) return;
    const group = document.createElement('div');
    group.className = 'library-versions';
    shown.forEach(v => group.appendChild(buildLibraryRow(v, versions.map(x => x.name), 0)));
    libraryList.appendChild(group);
  });
}

// Songs whose edited versions are unfolded in the library.
const openVersions = new Set();

function buildLibraryRow(f, queue, versionCount) {
  const item = document.createElement('div');
  item.className = 'library-item';
  item.innerHTML = `
    <div class="library-item-card glass-card">
      <div class="library-item-left">
        <span class="file-type-icon">${f.is_ringtone ? '🔔' : '🎵'}</span>
        <div class="file-details">
          <span class="file-name" dir="auto" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</span>
          <span class="file-size-label">${f.size_mb} MB</span>
        </div>
      </div>
      <div class="track-actions-cell">
        ${versionCount ? `<button type="button" class="btn-mini-action btn-versions-item" aria-expanded="${openVersions.has(f.name)}">${getT('btn_versions')} (${versionCount})</button>` : ''}
        <button type="button" class="btn-mini-action btn-play-item">${getT('btn_play_audio')}</button>
        <button type="button" class="btn-mini-action btn-addpl-item" title="${escapeHtml(getT('btn_add_to_playlist'))}">${getT('btn_add_to_playlist_short')}</button>
        <button type="button" class="btn-mini-action btn-more-item" aria-expanded="false" aria-label="${escapeHtml(getT('btn_more'))}" title="${escapeHtml(getT('btn_more'))}">⋯</button>
      </div>
    </div>
    <div class="library-item-menu hidden">
      <button type="button" class="btn-mini-action btn-rename-item">${getT('btn_rename')}</button>
      <button type="button" class="btn-mini-action btn-meta-item">${getT('btn_meta_tags')}</button>
      <button type="button" class="btn-mini-action btn-boost-item">${getT('btn_boost_db')}</button>
      <button type="button" class="btn-mini-action btn-sync-item">${getT('btn_sync_item')}</button>
      <button type="button" class="btn-mini-action btn-delete-item">${getT('btn_delete')}</button>
    </div>
  `;
  const on = (cls, fn) => item.querySelector(cls)?.addEventListener('click', fn);
  on('.btn-play-item', () => playFromList(queue, f.name));
  on('.btn-addpl-item', () => openAddToPlaylist(f.name));
  on('.btn-meta-item', () => openTagModal(f.name));
  on('.btn-boost-item', () => boostVolumeTrack(f.name));
  on('.btn-sync-item', () => syncSingleTrackToMusic(f.name));
  on('.btn-rename-item', () => renameLibraryFile(f.name));
  on('.btn-delete-item', () => deleteLibraryFile(f.name));
  on('.btn-versions-item', () => {
    if (!openVersions.delete(f.name)) openVersions.add(f.name);
    renderLibrary();
  });
  on('.btn-more-item', (e) => {
    const closed = item.querySelector('.library-item-menu').classList.toggle('hidden');
    e.currentTarget.setAttribute('aria-expanded', String(!closed));
  });
  return item;
}

window.openVideoModal = function(filename) {
  if (!videoModalOverlay || !globalVideoPlayer) {
    playAudioTrack(filename);
    return;
  }
  if (globalAudioPlayer && !globalAudioPlayer.paused) {
    globalAudioPlayer.pause();
  }
  const folder = topFolderLabel.title || '';
  if (videoModalTitle) videoModalTitle.textContent = filename;
  globalVideoPlayer.src = `/api/audio/${encodeURIComponent(filename)}?folder=${encodeURIComponent(folder)}`;
  videoModalOverlay.classList.remove('hidden');
  globalVideoPlayer.play().catch(() => {});
  playUiSound('pop');
};

function closeVideoModal() {
  if (!videoModalOverlay) return;
  if (globalVideoPlayer) {
    globalVideoPlayer.pause();
    globalVideoPlayer.removeAttribute('src');
    globalVideoPlayer.load();
  }
  videoModalOverlay.classList.add('hidden');
}

if (btnCloseVideoModal) btnCloseVideoModal.addEventListener('click', closeVideoModal);
if (videoModalOverlay) {
  videoModalOverlay.addEventListener('click', (e) => {
    if (e.target === videoModalOverlay) closeVideoModal();
  });
}

window.playAudioTrack = function(filename) {
  if (filename.toLowerCase().endsWith('.mp4') && videoModalOverlay) {
    openVideoModal(filename);
    return;
  }
  currentlyPlayingFile = filename;
  nowPlayingTitle.textContent = filename;
  playerWidget.classList.remove('hidden');

  const folder = topFolderLabel.title || '';
  globalAudioPlayer.src = `/api/audio/${encodeURIComponent(filename)}?folder=${encodeURIComponent(folder)}`;
  globalAudioPlayer.play().catch(() => {});
  updateQueueButtons();
  playUiSound('pop');
};

btnPlayerClose.addEventListener('click', () => {
  globalAudioPlayer.pause();
  playerWidget.classList.add('hidden');
});

btnPlayerAppleSync.addEventListener('click', () => {
  if (currentlyPlayingFile) syncSingleTrackToMusic(currentlyPlayingFile);
});

// --- ID3 Tag Editor Modal ---
window.openTagModal = async function(filename) {
  playUiSound('pop');
  tagEditFilename.value = filename;
  tagTitleInput.value = '';
  tagArtistInput.value = '';
  tagAlbumInput.value = '';
  tagYearInput.value = '';
  tagGenreInput.value = '';

  tagModalOverlay.classList.remove('hidden');

  try {
    const res = await fetch(`/api/tags?filename=${encodeURIComponent(filename)}&folder=${encodeURIComponent(topFolderLabel.title || '')}`);
    const data = await res.json();
    tagTitleInput.value = data.title || '';
    tagArtistInput.value = data.artist || '';
    tagAlbumInput.value = data.album || '';
    tagYearInput.value = data.year || '';
    tagGenreInput.value = data.genre || '';
  } catch (e) {}
};

btnCloseTagModal.addEventListener('click', () => tagModalOverlay.classList.add('hidden'));
btnCancelTagEdit.addEventListener('click', () => tagModalOverlay.classList.add('hidden'));

btnSaveTagEdit.addEventListener('click', async () => {
  playUiSound('pop');
  const filename = tagEditFilename.value;
  try {
    const res = await fetch('/api/tags', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: filename,
        title: tagTitleInput.value,
        artist: tagArtistInput.value,
        album: tagAlbumInput.value,
        year: tagYearInput.value,
        genre: tagGenreInput.value,
        folder: topFolderLabel.title || null
      })
    });
    if (res.ok) {
      playUiSound('success');
      tagModalOverlay.classList.add('hidden');
      alert(currentLang === 'ar' ? '✓ تم حفظ وسوم الأغنية في الملف بنجاح!' : '✓ Tags saved successfully!');
    }
  } catch (e) {
    alert('Save tags error');
  }
});

window.boostVolumeTrack = async function(filename) {
  playUiSound('pop');
  try {
    const res = await fetch('/api/boost-volume', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: filename,
        gain_db: 6.0,
        folder: topFolderLabel.title || null
      })
    });
    const data = await res.json();
    if (res.ok) {
      playUiSound('success');
      alert(`🔊 ${data.filename}`);
      fetchLibrary();
    }
  } catch (e) {
    alert('Volume boost error');
  }
};

// --- Studio Tools Form Handlers ---
function populateStudioSelects() {
  const selects = [
    trimFileSelect, enhanceFileSelect, vocalFileSelect,
    pitchFileSelect, spatialFileSelect, eqFileSelect,
    silenceFileSelect, artFileSelect, syncFileSelect,
    stemsFileSelect, mergeFileSelect1, mergeFileSelect2,
    denoiseFileSelect, identifyFileSelect
  ];

  selects.forEach(sel => {
    if (!sel) return;
    const currentVal = sel.value;
    sel.innerHTML = '';
    cachedLibraryFiles.forEach(f => {
      const opt = document.createElement('option');
      opt.value = f.name;
      opt.textContent = f.name;
      sel.appendChild(opt);
    });
    if (currentVal && Array.from(sel.options).some(o => o.value === currentVal)) {
      sel.value = currentVal;
    }
  });
}

// 1. Trimmer
btnDoTrim.addEventListener('click', async () => {
  const filename = trimFileSelect.value;
  if (!filename) return;

  playUiSound('pop');
  const start = parseFloat(trimStart.value) || 0;
  const end = parseFloat(trimEnd.value) || 0;
  if (start < 0 || end <= start) return alert(getT('trim_bad_range'));

  btnDoTrim.disabled = true;
  btnDoTrim.innerHTML = `<span>⏳</span> <span>...</span>`;

  try {
    const res = await fetch('/api/trim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: filename,
        start,
        end,
        is_ringtone: trimIsRingtone.checked,
        folder: topFolderLabel.title || null
      })
    });
    const data = await res.json();
    if (res.ok) {
      playUiSound('success');
      triggerConfetti();
      alert(`✂️ ${data.filename}`);
      fetchLibrary();
    } else {
      alert(errorText(data));
    }
  } catch (e) {
    alert('Trim error');
  } finally {
    btnDoTrim.disabled = false;
    btnDoTrim.innerHTML = `<span>✂️</span> <span>${i18n[currentLang].btn_trim_execute}</span>`;
  }
});

// 2. Enhancer
btnDoEnhance.addEventListener('click', async () => {
  const filename = enhanceFileSelect.value;
  if (!filename) return;

  playUiSound('pop');
  btnDoEnhance.disabled = true;
  btnDoEnhance.innerHTML = `<span>⏳</span> <span>...</span>`;

  try {
    const res = await fetch('/api/enhance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: filename,
        normalize: enhanceNorm.checked,
        bass_boost: enhanceBass.checked,
        folder: topFolderLabel.title || null
      })
    });
    const data = await res.json();
    if (res.ok) {
      playUiSound('success');
      triggerConfetti();
      alert(`🎛️ ${data.filename}`);
      fetchLibrary();
    }
  } catch (e) {
    alert('Enhance error');
  } finally {
    btnDoEnhance.disabled = false;
    btnDoEnhance.innerHTML = `<span>🎛️</span> <span>${i18n[currentLang].btn_enhance_execute}</span>`;
  }
});

// 3. Vocal Remover
btnDoVocalRemove.addEventListener('click', async () => {
  const filename = vocalFileSelect.value;
  if (!filename) return;

  playUiSound('pop');
  btnDoVocalRemove.disabled = true;
  btnDoVocalRemove.innerHTML = `<span>⏳</span> <span>...</span>`;

  try {
    const res = await fetch('/api/vocal-remove', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: filename, folder: topFolderLabel.title || null })
    });
    const data = await res.json();
    if (res.ok) {
      playUiSound('success');
      triggerConfetti();
      alert(`🎤 ${data.filename}`);
      fetchLibrary();
    }
  } catch (e) {
    alert('Vocal remove error');
  } finally {
    btnDoVocalRemove.disabled = false;
    btnDoVocalRemove.innerHTML = `<span>🎤</span> <span>${i18n[currentLang].btn_vocal_execute}</span>`;
  }
});

// 4. Pitch & Speed
pitchSlider.addEventListener('input', () => {
  const val = parseInt(pitchSlider.value, 10);
  pitchValueLabel.textContent = val === 0 ? '0 (أصلي)' : `${val > 0 ? '+' : ''}${val} نصف تون`;
});
speedSlider.addEventListener('input', () => {
  speedValueLabel.textContent = `${parseFloat(speedSlider.value).toFixed(2)}x`;
});

btnDoPitchSpeed.addEventListener('click', async () => {
  const filename = pitchFileSelect.value;
  if (!filename) return;

  playUiSound('pop');
  btnDoPitchSpeed.disabled = true;
  btnDoPitchSpeed.innerHTML = `<span>⏳</span> <span>...</span>`;

  try {
    const res = await fetch('/api/pitch-speed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: filename,
        pitch: parseFloat(pitchSlider.value),
        speed: parseFloat(speedSlider.value),
        folder: topFolderLabel.title || null
      })
    });
    const data = await res.json();
    if (res.ok) {
      playUiSound('success');
      triggerConfetti();
      alert(`🎼 ${data.filename}`);
      fetchLibrary();
    }
  } catch (e) {
    alert('Pitch/Speed error');
  } finally {
    btnDoPitchSpeed.disabled = false;
    btnDoPitchSpeed.innerHTML = `<span>🎵</span> <span>${i18n[currentLang].btn_pitch_execute}</span>`;
  }
});

// 5. 8D Spatial Audio
btnDoSpatial8D.addEventListener('click', async () => {
  const filename = spatialFileSelect.value;
  if (!filename) return;

  playUiSound('pop');
  btnDoSpatial8D.disabled = true;
  btnDoSpatial8D.innerHTML = `<span>⏳</span> <span>...</span>`;

  try {
    const res = await fetch('/api/spatial-8d', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: filename, folder: topFolderLabel.title || null })
    });
    const data = await res.json();
    if (res.ok) {
      playUiSound('success');
      triggerConfetti();
      alert(`🎧 ${data.filename}`);
      fetchLibrary();
    }
  } catch (e) {
    alert('8D audio error');
  } finally {
    btnDoSpatial8D.disabled = false;
    btnDoSpatial8D.innerHTML = `<span>🎧</span> <span>${i18n[currentLang].btn_spatial_execute}</span>`;
  }
});

// 6. 10-Band Equalizer
btnDoEqualizer.addEventListener('click', async () => {
  const filename = eqFileSelect.value;
  if (!filename) return;

  playUiSound('pop');
  btnDoEqualizer.disabled = true;
  btnDoEqualizer.innerHTML = `<span>⏳</span> <span>...</span>`;

  try {
    const res = await fetch('/api/equalizer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: filename,
        preset: eqPresetSelect.value,
        folder: topFolderLabel.title || null
      })
    });
    const data = await res.json();
    if (res.ok) {
      playUiSound('success');
      triggerConfetti();
      alert(`🎛️ ${data.filename}`);
      fetchLibrary();
    }
  } catch (e) {
    alert('Equalizer error');
  } finally {
    btnDoEqualizer.disabled = false;
    btnDoEqualizer.innerHTML = `<span>🎛️</span> <span>${i18n[currentLang].btn_eq_execute}</span>`;
  }
});

// 7. Silence Remover
btnDoSilenceRemove.addEventListener('click', async () => {
  const filename = silenceFileSelect.value;
  if (!filename) return;

  playUiSound('pop');
  btnDoSilenceRemove.disabled = true;
  btnDoSilenceRemove.innerHTML = `<span>⏳</span> <span>...</span>`;

  try {
    const res = await fetch('/api/remove-silence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: filename, folder: topFolderLabel.title || null })
    });
    const data = await res.json();
    if (res.ok) {
      playUiSound('success');
      triggerConfetti();
      alert(`🤫 ${data.filename}`);
      fetchLibrary();
    }
  } catch (e) {
    alert('Silence remove error');
  } finally {
    btnDoSilenceRemove.disabled = false;
    btnDoSilenceRemove.innerHTML = `<span>✂️</span> <span>${i18n[currentLang].btn_silence_execute}</span>`;
  }
});

// 8. Batch Converter
btnDoBatchConvert.addEventListener('click', async () => {
  playUiSound('pop');
  btnDoBatchConvert.disabled = true;
  btnDoBatchConvert.innerHTML = `<span>⏳</span> <span>...</span>`;

  try {
    const res = await fetch('/api/batch-convert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target_format: batchFormatSelect.value,
        bitrate: "320",
        folder: topFolderLabel.title || null
      })
    });
    const data = await res.json();
    if (res.ok) {
      playUiSound('success');
      triggerConfetti();
      alert(`🔄 تم تحويل ${data.converted} ملف بنجاح! (فشل: ${data.failed})`);
      fetchLibrary();
    }
  } catch (e) {
    alert('Batch convert error');
  } finally {
    btnDoBatchConvert.disabled = false;
    btnDoBatchConvert.innerHTML = `<span>🔄</span> <span>${i18n[currentLang].btn_convert_execute}</span>`;
  }
});

// 9. Album Art Replacer
btnDoReplaceArtwork.addEventListener('click', async () => {
  const filename = artFileSelect.value;
  const file = artImageInput.files[0];
  if (!filename || !file) {
    alert(currentLang === 'ar' ? 'يرجى اختيار ملف الصوت وصورة الغلاف.' : 'Please select audio file and cover image.');
    return;
  }

  playUiSound('pop');
  btnDoReplaceArtwork.disabled = true;
  btnDoReplaceArtwork.innerHTML = `<span>⏳</span> <span>...</span>`;

  const formData = new FormData();
  formData.append('filename', filename);
  formData.append('image', file);
  if (topFolderLabel.title) formData.append('folder', topFolderLabel.title);

  try {
    const res = await fetch('/api/replace-artwork', {
      method: 'POST',
      body: formData
    });
    if (res.ok) {
      playUiSound('success');
      triggerConfetti();
      alert(`🖼️ ${currentLang === 'ar' ? 'تم دمج صورة الغلاف بنجاح!' : 'Album art embedded successfully!'}`);
      artImageInput.value = '';
    }
  } catch (e) {
    alert('Artwork replace error');
  } finally {
    btnDoReplaceArtwork.disabled = false;
    btnDoReplaceArtwork.innerHTML = `<span>🖼️</span> <span>${i18n[currentLang].btn_art_execute}</span>`;
  }
});

// 10. Apple / System Media & Mobile Sync
async function syncSingleTrackToMusic(filename) {
  if (!requirePro(() => syncSingleTrackToMusic(filename))) return;
  if (!filename) return;
  playUiSound('pop');
  const playlist = (syncPlaylistName && syncPlaylistName.value.trim()) ? syncPlaylistName.value.trim() : 'Mazekty';
  try {
    const res = await fetch('/api/sync-music', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: filename,
        playlist_name: playlist,
        folder: topFolderLabel.title || null
      })
    });
    const data = await res.json();
    if (res.ok) {
      playUiSound('success');
      alert(`🍎 ${data.message || 'Synced to music playlist!'}`);
    } else {
      alert(data.detail || 'Could not sync');
    }
  } catch (e) {
    alert('Music sync error');
  }
}

btnSyncAppleMusic.addEventListener('click', () => {
  const filename = syncFileSelect.value;
  if (filename) syncSingleTrackToMusic(filename);
});

btnSyncAllAppleMusic.addEventListener('click', async () => {
  const playlist = (syncPlaylistName && syncPlaylistName.value.trim()) ? syncPlaylistName.value.trim() : 'Mazekty';
  const confirmPrompt = currentLang === 'ar'
    ? `هل تريد مزامنة جميع الملفات الصوتية في قائمة التشغيل "${playlist}" دفعة واحدة؟`
    : `Sync all audio files to playlist "${playlist}"?`;
  if (!confirm(confirmPrompt)) return;

  playUiSound('pop');
  btnSyncAllAppleMusic.disabled = true;
  const origHtml = btnSyncAllAppleMusic.innerHTML;
  btnSyncAllAppleMusic.innerHTML = `<span>⏳</span> <span>...</span>`;
  try {
    const res = await fetch('/api/sync-all-music', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playlist_name: playlist,
        folder: topFolderLabel.title || null
      })
    });
    const data = await res.json();
    if (res.ok) {
      playUiSound('success');
      triggerConfetti();
      const msg = currentLang === 'ar'
        ? `🍎 تم بنجاح! تمت إضافة ${data.added_count} تراك إلى قائمة "${playlist}" (فشل: ${data.failed_count})`
        : `🍎 Added ${data.added_count} tracks to playlist "${playlist}" (failed: ${data.failed_count})`;
      alert(msg);
    }
  } catch (e) {
    alert('Batch sync error');
  } finally {
    btnSyncAllAppleMusic.disabled = false;
    btnSyncAllAppleMusic.innerHTML = origHtml;
  }
});

// Finder USB iOS Sync
if (btnSyncIosFinder) {
  btnSyncIosFinder.addEventListener('click', async () => {
    playUiSound('pop');
    btnSyncIosFinder.disabled = true;
    try {
      const devRes = await fetch('/api/sync/devices');
      const devData = await devRes.json();
      await fetch('/api/sync/trigger-ios', { method: 'POST' });

      if (devData.devices && devData.devices.length > 0) {
        const devNames = devData.devices.map(d => d.name).join(', ');
        alert(currentLang === 'ar'
          ? `📲 تم اكتشاف جهاز: ${devNames}\nجاري فتح نافذة Finder ومزامنة البلاي ليست مع الآيفون!`
          : `📲 Detected device: ${devNames}\nOpening Finder sync window!`);
      } else {
        alert(currentLang === 'ar'
          ? `📲 تم تحفيز نافذة Finder. قم بتوصيل الآيفون بكابل USB بالماك وستبدأ المزامنة الفورية!`
          : `📲 Finder sync activated. Connect your iPhone via USB cable to sync playlist!`);
      }
    } catch (e) {
      alert('iOS sync error');
    } finally {
      btnSyncIosFinder.disabled = false;
    }
  });
}

// Mobile QR AirSync Modal
let qrcodeObj = null;
async function openMobileSyncModal() {
  if (!requirePro(openMobileSyncModal)) return;
  playUiSound('pop');
  mobileModalOverlay.classList.remove('hidden');
  qrcodeContainer.innerHTML = '<span style="color:#000; font-size: 0.88rem;">جاري إنشاء الرمز...</span>';

  try {
    const res = await fetch('/api/mobile/info');
    const data = await res.json();
    const mobileUrl = data.mobile_url;
    mobileUrlInput.value = mobileUrl;
    qrcodeContainer.innerHTML = '';

    if (window.QRCode) {
      qrcodeObj = new QRCode(qrcodeContainer, {
        text: mobileUrl,
        width: 170,
        height: 170,
        colorDark: "#000000",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.M
      });
    } else {
      qrcodeContainer.innerHTML = `<a href="${mobileUrl}" target="_blank" style="color:#6366f1; font-weight:700;">${mobileUrl}</a>`;
    }
  } catch (e) {
    qrcodeContainer.innerHTML = '<span style="color:red;">Error loading Wi-Fi address</span>';
  }
}

if (btnOpenMobileSyncModal) btnOpenMobileSyncModal.addEventListener('click', openMobileSyncModal);
if (btnLibraryMobileSync) btnLibraryMobileSync.addEventListener('click', openMobileSyncModal);
if (btnCloseMobileModal) btnCloseMobileModal.addEventListener('click', () => mobileModalOverlay.classList.add('hidden'));
if (btnDoneMobileModal) btnDoneMobileModal.addEventListener('click', () => mobileModalOverlay.classList.add('hidden'));

if (btnCopyMobileUrl) {
  btnCopyMobileUrl.addEventListener('click', () => {
    navigator.clipboard.writeText(mobileUrlInput.value);
    playUiSound('pop');
    alert(currentLang === 'ar' ? 'تم نسخ الرابط!' : 'Link copied!');
  });
}

// ==========================================================================
// DEDICATED SYNC & TRANSFER TAB LOGIC (Mazekty Pro)
// ==========================================================================

const syncWifiStatusBadge = document.getElementById('syncWifiStatusBadge');
const syncWifiStatusText = document.getElementById('syncWifiStatusText');
const syncUsbStatusBadge = document.getElementById('syncUsbStatusBadge');
const syncUsbDot = document.getElementById('syncUsbDot');
const syncUsbStatusText = document.getElementById('syncUsbStatusText');

const btnSyncRefreshQr = document.getElementById('btnSyncRefreshQr');
const syncIpDropdown = document.getElementById('syncIpDropdown');
const syncTabQrContainer = document.getElementById('syncTabQrContainer');
const syncTabMobileUrl = document.getElementById('syncTabMobileUrl');
const btnSyncTabCopyUrl = document.getElementById('btnSyncTabCopyUrl');
const btnSyncTabOpenBrowser = document.getElementById('btnSyncTabOpenBrowser');
const btnSyncTabPing = document.getElementById('btnSyncTabPing');
const syncPingBtnText = document.getElementById('syncPingBtnText');
const syncPingFeedback = document.getElementById('syncPingFeedback');
const btnSyncTabDownloadZip = document.getElementById('btnSyncTabDownloadZip');

const tabSyncPlaylistName = document.getElementById('tabSyncPlaylistName');
const btnTabSyncAllMusic = document.getElementById('btnTabSyncAllMusic');
const tabSyncSingleFileSelect = document.getElementById('tabSyncSingleFileSelect');
const btnTabSyncSingleMusic = document.getElementById('btnTabSyncSingleMusic');
const tabSyncMusicFeedback = document.getElementById('tabSyncMusicFeedback');

const btnTabRefreshDevices = document.getElementById('btnTabRefreshDevices');
const tabSyncDevicesContainer = document.getElementById('tabSyncDevicesContainer');
const btnTabSyncFinderAction = document.getElementById('btnTabSyncFinderAction');
const btnGoToSyncTab = document.getElementById('btnGoToSyncTab');

let syncTabQrInstance = null;

async function loadSyncTabState(preferredIp = null) {
  if (!syncTabQrContainer) return;

  try {
    const url = preferredIp ? `/api/mobile/info?ip=${encodeURIComponent(preferredIp)}` : '/api/mobile/info';
    const res = await fetch(url);
    const data = await res.json();

    // Populate Network Interface Dropdown
    if (syncIpDropdown && data.available_ips) {
      const activeIp = preferredIp || data.local_ip;
      syncIpDropdown.innerHTML = '';
      data.available_ips.forEach(ip => {
        const opt = document.createElement('option');
        opt.value = ip;
        let label = `🌐 LAN (${ip})`;
        if (ip.startsWith('192.168.')) {
          label = `📶 Wi-Fi (${ip})`;
        } else if (/^172\.(?:1[6-9]|2\d|3[01])\./.test(ip)) {
          label = `📶 Ethernet / LAN (${ip})`;
        } else if (ip.startsWith('10.128.') || ip.startsWith('10.64.') || ip.startsWith('100.')) {
          label = `🛡️ VPN / Tunnel (${ip})`;
        }
        opt.textContent = label;
        if (ip === activeIp) opt.selected = true;
        syncIpDropdown.appendChild(opt);
      });
    }

    const mobileUrl = data.mobile_url;
    if (syncTabMobileUrl) syncTabMobileUrl.value = mobileUrl;
    if (syncWifiStatusText) {
      syncWifiStatusText.textContent = `Wi-Fi: ${data.local_ip}:${data.port}`;
      if (syncWifiStatusBadge) {
        const dot = syncWifiStatusBadge.querySelector('.pill-dot');
        if (dot) dot.className = 'pill-dot active';
      }
    }

    // Render High-Resolution QR Code
    syncTabQrContainer.innerHTML = '';
    if (window.QRCode) {
      syncTabQrInstance = new QRCode(syncTabQrContainer, {
        text: mobileUrl,
        width: 190,
        height: 190,
        colorDark: "#000000",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.M
      });
    } else {
      syncTabQrContainer.innerHTML = `<a href="${mobileUrl}" target="_blank" style="color:#6366f1; font-weight:700; font-size:1.1rem;">${mobileUrl}</a>`;
    }
  } catch (err) {
    console.error('Error loading mobile sync info:', err);
    if (syncTabQrContainer) {
      syncTabQrContainer.innerHTML = '<span style="color:#ef4444; font-size:0.85rem;">تعذر جلب عنوان الشبكة. تحقق من اتصال الواي فاي.</span>';
    }
  }

  // Also refresh connected devices & populate track dropdown
  await refreshSyncDevices();
  populateSyncFiles();
}

// IP selector change
if (syncIpDropdown) {
  syncIpDropdown.addEventListener('change', () => {
    playUiSound('pop');
    loadSyncTabState(syncIpDropdown.value);
  });
}

// Refresh QR Code button
if (btnSyncRefreshQr) {
  btnSyncRefreshQr.addEventListener('click', () => {
    playUiSound('pop');
    loadSyncTabState(syncIpDropdown ? syncIpDropdown.value : null);
  });
}

// Copy Mobile URL
if (btnSyncTabCopyUrl) {
  btnSyncTabCopyUrl.addEventListener('click', () => {
    if (!syncTabMobileUrl || !syncTabMobileUrl.value) return;
    navigator.clipboard.writeText(syncTabMobileUrl.value);
    playUiSound('pop');
    alert(currentLang === 'ar' ? 'تم نسخ رابط الآيفون بنجاح!' : 'iPhone link copied to clipboard!');
  });
}

// Open Mobile URL in Browser
if (btnSyncTabOpenBrowser) {
  btnSyncTabOpenBrowser.addEventListener('click', () => {
    if (!syncTabMobileUrl || !syncTabMobileUrl.value) return;
    playUiSound('pop');
    window.open(syncTabMobileUrl.value, '_blank');
  });
}

// Ping connectivity test
if (btnSyncTabPing) {
  btnSyncTabPing.addEventListener('click', async () => {
    playUiSound('pop');
    if (syncPingBtnText) syncPingBtnText.textContent = '...';
    const t0 = performance.now();
    try {
      const res = await fetch('/api/mobile/info');
      const t1 = performance.now();
      const ms = Math.round(t1 - t0);
      if (res.ok) {
        syncPingFeedback.className = 'sync-ping-feedback';
        syncPingFeedback.classList.remove('hidden');
        syncPingFeedback.textContent = currentLang === 'ar'
          ? `✓ السيرفر يستجيب بسرعة فائقة (${ms}ms) - جاهز للبث والمزامنة مع الآيفون على شبكة Wi-Fi!`
          : `✓ Server responding rapidly (${ms}ms) - Ready for iPhone AirSync!`;
      } else {
        throw new Error('Server error');
      }
    } catch (e) {
      syncPingFeedback.className = 'sync-ping-feedback error';
      syncPingFeedback.classList.remove('hidden');
      syncPingFeedback.textContent = currentLang === 'ar'
        ? '⚠️ تعذر الاتصال بالسيرفر. تأكد من تشغيل التطبيق.'
        : '⚠️ Could not connect to server.';
    } finally {
      if (syncPingBtnText) syncPingBtnText.textContent = i18n[currentLang].btn_ping || 'فحص';
    }
  });
}

// 1-Tap ZIP Download
if (btnSyncTabDownloadZip) {
  btnSyncTabDownloadZip.addEventListener('click', () => {
    playUiSound('pop');
    window.location.href = '/api/mobile/download-zip';
  });
}

// Quick suggestions tags for Playlist Name
document.querySelectorAll('.quick-tag-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    playUiSound('pop');
    const name = chip.dataset.name;
    if (name && tabSyncPlaylistName) {
      tabSyncPlaylistName.value = name;
    }
  });
});

// Sync All tracks to Apple Music + Playlist
if (btnTabSyncAllMusic) {
  btnTabSyncAllMusic.addEventListener('click', async () => {
    const playlist = (tabSyncPlaylistName && tabSyncPlaylistName.value.trim()) || "Mazekty";
    playUiSound('pop');
    btnTabSyncAllMusic.disabled = true;
    const origText = btnTabSyncAllMusic.innerHTML;
    btnTabSyncAllMusic.innerHTML = '<span>⏳</span> <span>جاري إضافة الأغاني وإنشاء القائمة...</span>';

    try {
      const res = await fetch('/api/sync/apple-music-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playlist_name: playlist })
      });
      const data = await res.json();
      if (res.ok) {
        playUiSound('success');
        triggerConfetti();
        if (tabSyncMusicFeedback) {
          tabSyncMusicFeedback.className = 'sync-feedback-box';
          tabSyncMusicFeedback.classList.remove('hidden');
          tabSyncMusicFeedback.textContent = currentLang === 'ar'
            ? `🍎 تم بنجاح! تمت إضافة ${data.added_count} تراك إلى قائمة "${playlist}" في Apple Music.`
            : `🍎 Successfully added ${data.added_count} tracks to playlist "${playlist}".`;
        }
      } else {
        throw new Error(data.detail || 'Sync failed');
      }
    } catch (e) {
      if (tabSyncMusicFeedback) {
        tabSyncMusicFeedback.className = 'sync-feedback-box error';
        tabSyncMusicFeedback.classList.remove('hidden');
        tabSyncMusicFeedback.textContent = e.message || 'فشلت المزامنة';
      }
    } finally {
      btnTabSyncAllMusic.disabled = false;
      btnTabSyncAllMusic.innerHTML = origText;
    }
  });
}

// Populate single track selector
function populateSyncFiles() {
  if (!tabSyncSingleFileSelect) return;
  tabSyncSingleFileSelect.innerHTML = `<option value="">${i18n[currentLang].select_file_placeholder || '-- اختر ملفاً صوتياً --'}</option>`;
  if (window.cachedLibraryFiles && window.cachedLibraryFiles.length > 0) {
    window.cachedLibraryFiles.forEach(f => {
      const opt = document.createElement('option');
      opt.value = f.name;
      opt.textContent = `🎵 ${f.name}`;
      tabSyncSingleFileSelect.appendChild(opt);
    });
  }
}

// Sync single track
if (btnTabSyncSingleMusic) {
  btnTabSyncSingleMusic.addEventListener('click', async () => {
    const filename = tabSyncSingleFileSelect ? tabSyncSingleFileSelect.value : '';
    if (!filename) {
      alert(currentLang === 'ar' ? 'يرجى اختيار ملف صوتي أولاً!' : 'Please select an audio file first!');
      return;
    }
    const playlist = (tabSyncPlaylistName && tabSyncPlaylistName.value.trim()) || "Mazekty";
    playUiSound('pop');
    btnTabSyncSingleMusic.disabled = true;

    try {
      const res = await fetch('/api/sync/apple-music', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: filename, playlist_name: playlist })
      });
      const data = await res.json();
      if (res.ok) {
        playUiSound('success');
        if (tabSyncMusicFeedback) {
          tabSyncMusicFeedback.className = 'sync-feedback-box';
          tabSyncMusicFeedback.classList.remove('hidden');
          tabSyncMusicFeedback.textContent = currentLang === 'ar'
            ? `🍎 تمت إضافة "${filename}" إلى قائمة "${playlist}" بنجاح!`
            : `🍎 Added "${filename}" to playlist "${playlist}"!`;
        }
      } else {
        throw new Error(data.detail || 'Sync failed');
      }
    } catch (e) {
      if (tabSyncMusicFeedback) {
        tabSyncMusicFeedback.className = 'sync-feedback-box error';
        tabSyncMusicFeedback.classList.remove('hidden');
        tabSyncMusicFeedback.textContent = e.message || 'فشلت المزامنة';
      }
    } finally {
      btnTabSyncSingleMusic.disabled = false;
    }
  });
}

// Hardware device scanner
let isRefreshingDevices = false;
let lastRenderedDevicesKey = null;

async function refreshSyncDevices(force = false) {
  if (!tabSyncDevicesContainer || isRefreshingDevices) return;
  isRefreshingDevices = true;
  try {
    const res = await fetch('/api/sync/devices');
    const data = await res.json();
    const devices = data.devices || [];

    const currentKey = JSON.stringify(devices.map(d => ({ id: d.id, status: d.status, model: d.model, can_adb: d.can_adb_sync })));
    if (!force && currentKey === lastRenderedDevicesKey && tabSyncDevicesContainer.children.length > 0) {
      return;
    }
    lastRenderedDevicesKey = currentKey;

    if (syncUsbStatusText && syncUsbDot) {
      if (devices.length > 0) {
        const iosDevs = devices.filter(d => d.platform === 'ios');
        const androidDevs = devices.filter(d => d.platform === 'android');
        if (iosDevs.length > 0 && androidDevs.length > 0) {
          syncUsbStatusText.textContent = `USB: 🍏 Apple (${iosDevs.length}) + 🤖 Android (${androidDevs.length}) ✓`;
        } else if (androidDevs.length > 0) {
          syncUsbStatusText.textContent = `Android: ${androidDevs[0].model || androidDevs[0].name} ✓`;
        } else {
          syncUsbStatusText.textContent = `Apple: ${iosDevs[0].model || iosDevs[0].name} ✓`;
        }
        syncUsbDot.className = 'pill-dot active';
      } else {
        syncUsbStatusText.textContent = currentLang === 'ar' ? 'USB: لا يوجد جهاز متصل' : 'USB: No device connected';
        syncUsbDot.className = 'pill-dot';
      }
    }

    tabSyncDevicesContainer.innerHTML = '';
    if (devices.length > 0) {
      devices.forEach(d => {
        const isAndroid = d.platform === 'android';
        const icon = isAndroid ? '🤖' : '🍏';
        const isAdb = isAndroid && d.can_adb_sync;
        const div = document.createElement('div');
        div.className = 'sync-device-card connected';

        const platformDesc = isAndroid
          ? `${d.manufacturer || 'Android'} ${d.serial ? `• SN: ${d.serial}` : ''} • USB-C Cable ${isAdb ? '(ADB Active ✓)' : '(USB MTP ✓)'}`
          : `${d.manufacturer || 'Apple Inc.'} ${d.serial ? `• SN: ${d.serial}` : ''} • USB-C / Lightning Cable ✓`;

        const btnText = isAndroid
          ? (currentLang === 'ar' ? 'نقل لهاتف الأندرويد' : 'Sync to Android')
          : (currentLang === 'ar' ? 'مزامنة مع Apple Music' : 'Sync to Apple Music');

        div.innerHTML = `
          <span class="device-icon">${icon}</span>
          <div class="device-info flex-1">
            <strong>${d.model || d.name} ${d.ios_version ? `(${d.ios_version})` : ''}</strong>
            <span>${platformDesc}</span>
          </div>
          <button type="button" class="primary-btn hover-glow sync-device-now-btn" style="padding: 8px 14px; font-size: 0.82rem; white-space: nowrap;">
            <span>⚡</span>
            <span>${btnText}</span>
          </button>
        `;
        const actionBtn = div.querySelector('.sync-device-now-btn');
        if (actionBtn) {
          actionBtn.addEventListener('click', () => {
            if (isAndroid) {
              syncToAndroidDevice(d.id);
            } else {
              if (btnTabSyncAllMusic) btnTabSyncAllMusic.click();
              setTimeout(() => {
                if (btnTabSyncFinderAction) btnTabSyncFinderAction.click();
              }, 1200);
            }
          });
        }
        tabSyncDevicesContainer.appendChild(div);
      });
    } else {
      tabSyncDevicesContainer.innerHTML = `
        <div class="sync-device-card placeholder">
          <span class="device-icon">🔌</span>
          <div class="device-info">
            <strong>${currentLang === 'ar' ? 'لم يتم كشف هاتف (iPhone أو Android) متصل عبر كابل' : 'No iPhone or Android phone detected via USB cable'}</strong>
            <span>${currentLang === 'ar' ? 'قم بتوصيل هاتفك بالكمبيوتر بكابل واضغط "سماح / وثوق"، أو استخدم AirSync اللاسلكي أعلاه للمزامنة بدون أسلاك.' : 'Connect your phone with a USB cable and tap "Trust / Allow", or use AirSync wireless above.'}</span>
          </div>
        </div>
      `;
    }
  } catch (e) {
    console.error('Device scan error:', e);
  } finally {
    isRefreshingDevices = false;
  }
}

async function syncToAndroidDevice(deviceId) {
  playUiSound('pop');
  const playlistInput = document.getElementById('tabSyncPlaylistName');
  const playlistName = playlistInput ? playlistInput.value.trim() : 'Mazekty';
  const feedbackEl = document.getElementById('tabSyncMusicFeedback');
  if (feedbackEl) {
    feedbackEl.className = 'sync-feedback-box info';
    feedbackEl.textContent = currentLang === 'ar'
      ? '⏳ جاري فحص ونقل المقاطع الصوتية إلى هاتف الأندرويد...'
      : '⏳ Syncing audio tracks to connected Android device...';
    feedbackEl.classList.remove('hidden');
  }
  try {
    const res = await fetch('/api/sync/trigger-android', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_id: deviceId, playlist_name: playlistName })
    });
    const data = await res.json();
    if (data.success) {
      playUiSound('success');
      if (feedbackEl) {
        feedbackEl.className = 'sync-feedback-box success';
        feedbackEl.textContent = `✓ ${data.message}`;
      }
      alert(`🤖 Android Sync:\n${data.message}`);
    } else {
      playUiSound('error');
      if (feedbackEl) {
        feedbackEl.className = 'sync-feedback-box error';
        feedbackEl.textContent = `⚠️ ${data.message}`;
      }
      alert(`⚠️ Android Sync:\n${data.message}`);
    }
  } catch (err) {
    playUiSound('error');
    if (feedbackEl) {
      feedbackEl.className = 'sync-feedback-box error';
      feedbackEl.textContent = `⚠️ Error: ${err.message}`;
    }
    alert(`⚠️ Android Sync Error: ${err.message}`);
  }
}

const btnTabSyncAndroidAction = document.getElementById('btnTabSyncAndroidAction');
if (btnTabSyncAndroidAction) {
  btnTabSyncAndroidAction.addEventListener('click', () => {
    syncToAndroidDevice(null);
  });
}

// Auto-poll connected devices periodically when on sync tab and window is active
setInterval(() => {
  if (activeView === 'sync' && !document.hidden && !isRefreshingDevices) {
    refreshSyncDevices(false);
  }
}, 6000);

if (btnTabRefreshDevices) {
  btnTabRefreshDevices.addEventListener('click', () => {
    playUiSound('pop');
    refreshSyncDevices(true);
  });
}

// Finder sync button
if (btnTabSyncFinderAction) {
  btnTabSyncFinderAction.addEventListener('click', async () => {
    playUiSound('pop');
    btnTabSyncFinderAction.disabled = true;
    try {
      const devRes = await fetch('/api/sync/devices');
      const devData = await devRes.json();
      await fetch('/api/sync/trigger-ios', { method: 'POST' });

      if (devData.devices && devData.devices.length > 0) {
        const names = devData.devices.map(d => d.name).join(', ');
        alert(currentLang === 'ar'
          ? `📲 تم كشف جهاز: ${names}\nتم فتح نافذة Finder. اختر جهازك واضغط على Sync لنقل البلاي ليست!`
          : `📲 Detected device: ${names}\nFinder opened! Select device and sync playlist!`);
      } else {
        alert(currentLang === 'ar'
          ? `📲 تم فتح Finder. صل الآيفون بالماك واضغط زر مزامنة الموسيقى.`
          : `📲 Finder opened. Connect iPhone and sync music.`);
      }
    } catch (e) {
      alert('Finder error');
    } finally {
      btnTabSyncFinderAction.disabled = false;
    }
  });
}

// Shortcut from Studio Tool 10 to dedicated Sync tab
if (btnGoToSyncTab) {
  btnGoToSyncTab.addEventListener('click', () => {
    playUiSound('pop');
    switchView('sync');
  });
}

// Also cache library files when fetched
const originalFetchLibrary = window.fetchLibrary;


// --- Folder Management ---
btnQuickFolder.addEventListener('click', pickFolderDialog);
btnSettingsBrowseFolder.addEventListener('click', pickFolderDialog);
btnOpenSidebarFolder.addEventListener('click', openCurrentFolder);
btnOpenLibraryFolder.addEventListener('click', openCurrentFolder);

async function pickFolderDialog() {
  playUiSound('pop');
  try {
    const res = await fetch('/api/select-folder', { method: 'POST' });
    const data = await res.json();
    if (data.folder) {
      topFolderLabel.textContent = data.folder.split(/[\\/]/).pop() || data.folder;
      topFolderLabel.title = data.folder;
      settingsFolderInput.value = data.folder;
      fetchLibrary();
    }
  } catch (e) {}
}

async function openCurrentFolder() {
  playUiSound('pop');
  await fetch('/api/open-folder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folder: topFolderLabel.title || null })
  });
}

// --- Config Management ---
async function saveConfigToServer(updates) {
  try {
    await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    });
  } catch (e) {}
}

function applyServerConfig(cfg) {
  if (cfg.usb_sync) applyUsbSettings(cfg.usb_sync);
  if ('is_pro' in cfg) setProState(cfg.is_pro, cfg.license_id);
  if (cfg.download_folder) {
    topFolderLabel.textContent = cfg.download_folder.split(/[\\/]/).pop() || cfg.download_folder;
    topFolderLabel.title = cfg.download_folder;
    settingsFolderInput.value = cfg.download_folder;
  }
  if (cfg.theme_mode || cfg.theme_accent) {
    applyTheme(cfg.theme_mode, cfg.theme_accent);
  }
  if (cfg.language && cfg.language !== currentLang) {
    setLanguage(cfg.language);
  }
  if (cfg.os_name && osBadgeLabel) {
    osBadgeLabel.textContent = `${cfg.os_name} | 100% Local FFmpeg`;
  }
}

// Helper
function escapeHtml(text) {
  if (!text) return '';
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}


// ==========================================================================
// NEW FEATURES SUITE (Mazekty Pro v2.5)
// ==========================================================================

// 1. Platform Filter Chips
if (platformChips && platformChips.length > 0) {
  platformChips.forEach(chip => {
    chip.addEventListener('click', () => {
      platformChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      playUiSound('pop');

      const platform = chip.dataset.platform;
      if (urlInput) {
        if (platform === 'youtube') {
          urlInput.placeholder = 'https://www.youtube.com/watch?v=... أو رابط قناة كاملة /@channel';
        } else if (platform === 'soundcloud') {
          urlInput.placeholder = 'https://soundcloud.com/artist/track أو رابط ألبوم ساوند كلاود...';
        } else if (platform === 'spotify') {
          urlInput.placeholder = 'https://open.spotify.com/track/... أو رابط ألبوم أو قائمة سبوتيفاي...';
        } else {
          urlInput.placeholder = 'انسخ وألصق روابط يوتيوب، ساوند كلاود، سبوتيفاي، أو أبل ميوزك...';
        }
      }
    });
  });
}

// 2. Retry Queue & Modal Handlers
let autoRetryCount = 0;
let lastAutoRetryTime = 0;

function checkAutoRetryAtEnd() {
  if (!autoRetryFailedToggle || !autoRetryFailedToggle.checked) return;
  const now = Date.now();
  if (now - lastAutoRetryTime < 5000) return;
  if (stats.in_progress === 0 && stats.failed > 0 && autoRetryCount < 2) {
    autoRetryCount++;
    lastAutoRetryTime = now;
    fetch('/api/queue/retry-failed', { method: 'POST' }).then(() => {
      playUiSound('pop');
    }).catch(() => {});
  }
}

if (btnRetryFailed) {
  btnRetryFailed.addEventListener('click', async () => {
    playUiSound('pop');
    try {
      const res = await fetch('/api/queue/retry-failed', { method: 'POST' });
      const data = await res.json();
      if (data.retried_count > 0) {
        triggerConfetti();
      }
    } catch (e) {}
  });
}

window.openRetryModal = function(itemId, title) {
  playUiSound('pop');
  if (retryItemId) retryItemId.value = itemId;
  if (retryTrackTitleText) retryTrackTitleText.textContent = title ? `المقطع: ${title}` : 'اختر صيغة أو جودة بديلة للتحميل:';
  syncQualitySelector(retryFormatSelect, retryQualitySelect, retryQualityLabel, 'retry', false);
  if (retryModalOverlay) retryModalOverlay.classList.remove('hidden');
};

if (btnCloseRetryModal) btnCloseRetryModal.addEventListener('click', () => retryModalOverlay.classList.add('hidden'));
if (btnCancelRetryModal) btnCancelRetryModal.addEventListener('click', () => retryModalOverlay.classList.add('hidden'));

if (btnConfirmRetrySingle) {
  btnConfirmRetrySingle.addEventListener('click', async () => {
    const itemId = retryItemId ? retryItemId.value : '';
    if (!itemId) return;
    const newFormat = retryFormatSelect ? retryFormatSelect.value : 'mp3';
    const newQuality = retryQualitySelect ? retryQualitySelect.value : '192';

    playUiSound('pop');
    btnConfirmRetrySingle.disabled = true;
    try {
      const res = await fetch('/api/queue/retry-single', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item_id: itemId,
          audio_format: newFormat,
          quality: newQuality
        })
      });
      if (res.ok) {
        if (retryModalOverlay) retryModalOverlay.classList.add('hidden');
      }
    } catch (e) {} finally {
      btnConfirmRetrySingle.disabled = false;
    }
  });
}

// 3. Smart Clipboard Auto-Monitor
let lastCopiedUrl = '';
let clipboardPollTimer = null;

function initClipboardMonitor() {
  try {
    const saved = localStorage.getItem('mazekty_clipboard_monitor');
    if (saved !== null && clipboardMonitorToggle) {
      clipboardMonitorToggle.checked = (saved === 'true');
    }
  } catch (e) {}

  if (clipboardMonitorToggle) {
    clipboardMonitorToggle.addEventListener('change', () => {
      try {
        localStorage.setItem('mazekty_clipboard_monitor', clipboardMonitorToggle.checked);
      } catch (e) {}
    });
  }

  clipboardPollTimer = setInterval(async () => {
    if (!clipboardMonitorToggle || !clipboardMonitorToggle.checked) return;
    if (!document.hasFocus()) return;
    try {
      const text = await navigator.clipboard.readText();
      if (!text || typeof text !== 'string') return;
      const trimmed = text.trim();
      if (trimmed === lastCopiedUrl) return;

      const isMediaUrl = /https?:\/\/(?:www\.)?(?:youtube\.com|youtu\.be|soundcloud\.com|open\.spotify\.com|music\.apple\.com)\S+/i.test(trimmed);
      if (isMediaUrl) {
        lastCopiedUrl = trimmed;
        if (clipboardToastUrl) clipboardToastUrl.textContent = trimmed.length > 55 ? trimmed.substring(0, 52) + '...' : trimmed;
        if (clipboardToast) {
          clipboardToast.classList.remove('hidden');
          playUiSound('pop');
        }
      }
    } catch (e) {}
  }, 2500);
}

if (btnClipboardDismiss) {
  btnClipboardDismiss.addEventListener('click', () => {
    if (clipboardToast) clipboardToast.classList.add('hidden');
  });
}

if (btnClipboardAdd) {
  btnClipboardAdd.addEventListener('click', () => {
    if (clipboardToast) clipboardToast.classList.add('hidden');
    if (lastCopiedUrl && urlInput) {
      urlInput.value = lastCopiedUrl;
      switchView('downloader');
      startDownloadProcess();
    }
  });
}

// 4. Synced Karaoke Lyrics (.lrc)
let parsedLyrics = [];
let currentLyricsRaw = '';

if (btnPlayerLyrics) {
  btnPlayerLyrics.addEventListener('click', () => {
    playUiSound('pop');
    if (!lyricsDrawer) return;
    const isHidden = lyricsDrawer.classList.contains('hidden');
    if (isHidden) {
      lyricsDrawer.classList.remove('hidden');
      loadLyricsForCurrentSong();
    } else {
      lyricsDrawer.classList.add('hidden');
    }
  });
}

if (btnCloseLyrics) {
  btnCloseLyrics.addEventListener('click', () => {
    if (lyricsDrawer) lyricsDrawer.classList.add('hidden');
  });
}

async function loadLyricsForCurrentSong() {
  if (!currentlyPlayingFile || !lyricsContainer) return;
  const cleanTitle = currentlyPlayingFile.replace(/\.[a-zA-Z0-9]+$/, '').replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '').trim();

  if (lyricsTrackTitle) lyricsTrackTitle.textContent = cleanTitle;
  if (lyricsArtistName) lyricsArtistName.textContent = i18n[currentLang].lyrics_loading || 'جاري جلب الكلمات...';
  lyricsContainer.innerHTML = `<div class="lyrics-loading">${i18n[currentLang].lyrics_loading || 'جاري جلب الكلمات...'}</div>`;

  try {
    const res = await fetch(`/api/lyrics?title=${encodeURIComponent(cleanTitle)}`);
    const data = await res.json();
    const lyrics = data.synced_lyrics || data.plain_lyrics;
    if (data.found && lyrics) {
      currentLyricsRaw = lyrics;
      if (lyricsArtistName) lyricsArtistName.textContent = data.synced_lyrics ? getT('lyrics_synced') : (i18n[currentLang].lyrics_plain || 'كلمات نصية');
      renderLyrics(lyrics, Boolean(data.synced_lyrics));
    } else {
      currentLyricsRaw = '';
      if (lyricsArtistName) lyricsArtistName.textContent = '-';
      lyricsContainer.innerHTML = `<div class="lyrics-empty">${i18n[currentLang].lyrics_not_found || 'لم يتم العثور على كلمات متزامنة لهذا التراك.'}</div>`;
    }
  } catch (e) {
    lyricsContainer.innerHTML = `<div class="lyrics-empty">خطأ أثناء جلب الكلمات.</div>`;
  }
}

function parseLrc(lrcText) {
  const lines = lrcText.split('\n');
  const result = [];
  const timeRegex = /\[(\d{2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  lines.forEach(line => {
    const matches = [...line.matchAll(timeRegex)];
    const text = line.replace(timeRegex, '').trim();
    if (matches.length > 0 && text) {
      matches.forEach(m => {
        const min = parseInt(m[1], 10);
        const sec = parseInt(m[2], 10);
        const ms = m[3] ? parseInt(m[3].padEnd(3, '0').slice(0, 3), 10) : 0;
        const totalSec = min * 60 + sec + ms / 1000;
        result.push({ time: totalSec, text });
      });
    }
  });

  return result.sort((a, b) => a.time - b.time);
}

function renderLyrics(lyricsText, isSynced) {
  if (!lyricsContainer) return;
  lyricsContainer.innerHTML = '';

  if (isSynced) {
    parsedLyrics = parseLrc(lyricsText);
    parsedLyrics.forEach((item, idx) => {
      const lineDiv = document.createElement('div');
      lineDiv.className = 'lyrics-line';
      lineDiv.dataset.idx = idx;
      lineDiv.dataset.time = item.time;
      lineDiv.textContent = item.text;
      lineDiv.addEventListener('click', () => {
        if (globalAudioPlayer) {
          globalAudioPlayer.currentTime = item.time;
        }
      });
      lyricsContainer.appendChild(lineDiv);
    });
  } else {
    parsedLyrics = [];
    const p = document.createElement('div');
    p.style.whiteSpace = 'pre-wrap';
    p.style.lineHeight = '1.8';
    p.style.fontSize = '0.95rem';
    p.style.color = 'var(--text-secondary)';
    p.textContent = lyricsText;
    lyricsContainer.appendChild(p);
  }
}

// Sync lyrics scroll with audio playback
if (globalAudioPlayer) {
  globalAudioPlayer.addEventListener('timeupdate', () => {
    if (!parsedLyrics || parsedLyrics.length === 0 || !lyricsDrawer || lyricsDrawer.classList.contains('hidden')) return;
    const curTime = globalAudioPlayer.currentTime;
    let activeIdx = -1;
    for (let i = 0; i < parsedLyrics.length; i++) {
      if (curTime >= parsedLyrics[i].time) {
        activeIdx = i;
      } else {
        break;
      }
    }

    const allLines = lyricsContainer.querySelectorAll('.lyrics-line');
    allLines.forEach((l, idx) => {
      if (idx === activeIdx) {
        if (!l.classList.contains('active')) {
          l.classList.add('active');
          l.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } else {
        l.classList.remove('active');
      }
    });
  });
}

// Save .lrc file button
if (btnSaveLrc) {
  btnSaveLrc.addEventListener('click', async () => {
    if (!currentlyPlayingFile || !currentLyricsRaw) return;
    playUiSound('pop');
    try {
      const res = await fetch('/api/lyrics/save-lrc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: currentlyPlayingFile,
          lyrics_content: currentLyricsRaw,
          folder: topFolderLabel ? topFolderLabel.title : null
        })
      });
      if (res.ok) {
        playUiSound('success');
        alert(i18n[currentLang].lrc_saved || 'تم حفظ ملف الكلمات بنجاح!');
      }
    } catch (e) {}
  });
}

// 5. Live Neon Spectrum Visualizer
let visAudioCtx = null;
let analyserNode = null;
let audioSourceNode = null;
let visualizerAnimId = null;

function initAudioContext() {
  if (analyserNode) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    visAudioCtx = new AudioContextClass();
    analyserNode = visAudioCtx.createAnalyser();
    analyserNode.fftSize = 128;

    if (globalAudioPlayer) {
      audioSourceNode = visAudioCtx.createMediaElementSource(globalAudioPlayer);
      audioSourceNode.connect(analyserNode);
      analyserNode.connect(visAudioCtx.destination);
    }
  } catch (e) {
    console.warn('[Visualizer] Web Audio init error:', e);
  }
}

function startVisualizerLoop() {
  if (!spectrumCanvas || !analyserNode) return;
  const ctx = spectrumCanvas.getContext('2d');
  const bufferLength = analyserNode.frequencyBinCount;
  const dataArray = new Uint8Array(bufferLength);

  function renderFrame() {
    visualizerAnimId = requestAnimationFrame(renderFrame);
    analyserNode.getByteFrequencyData(dataArray);

    ctx.clearRect(0, 0, spectrumCanvas.width, spectrumCanvas.height);

    const mode = visModeSelect ? visModeSelect.value : 'bars';
    const width = spectrumCanvas.width;
    const height = spectrumCanvas.height;

    if (mode === 'bars') {
      const barWidth = (width / bufferLength) * 2.2;
      let x = 0;
      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (dataArray[i] / 255) * height * 0.85;

        const grad = ctx.createLinearGradient(0, height - barHeight, 0, height);
        grad.addColorStop(0, '#ec4899');
        grad.addColorStop(0.5, '#8b5cf6');
        grad.addColorStop(1, '#3b82f6');

        ctx.fillStyle = grad;
        ctx.shadowBlur = 12;
        ctx.shadowColor = '#8b5cf6';
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, height - barHeight, barWidth - 3, barHeight, [4, 4, 0, 0]);
        } else {
          ctx.rect(x, height - barHeight, barWidth - 3, barHeight);
        }
        ctx.fill();
        x += barWidth;
      }
    } else if (mode === 'wave') {
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#06b6d4';
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#06b6d4';
      ctx.beginPath();

      const sliceWidth = width / bufferLength;
      let x = 0;
      for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i] / 128.0;
        const y = (v * height) / 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        x += sliceWidth;
      }
      ctx.stroke();
    } else if (mode === 'circle') {
      const centerX = width / 2;
      const centerY = height / 2;
      const radius = 50;

      ctx.save();
      ctx.translate(centerX, centerY);
      for (let i = 0; i < bufferLength; i++) {
        const rad = (i / bufferLength) * 2 * Math.PI;
        const barLen = (dataArray[i] / 255) * 60;
        const x1 = Math.cos(rad) * radius;
        const y1 = Math.sin(rad) * radius;
        const x2 = Math.cos(rad) * (radius + barLen);
        const y2 = Math.sin(rad) * (radius + barLen);

        ctx.strokeStyle = `hsl(${(i * 5) % 360}, 90%, 65%)`;
        ctx.shadowBlur = 8;
        ctx.shadowColor = `hsl(${(i * 5) % 360}, 90%, 65%)`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  renderFrame();
}

if (btnPlayerVisualizer) {
  btnPlayerVisualizer.addEventListener('click', () => {
    playUiSound('pop');
    initAudioContext();
    if (visAudioCtx && visAudioCtx.state === 'suspended') {
      visAudioCtx.resume();
    }
    if (visualizerOverlay) {
      visualizerOverlay.classList.remove('hidden');
      startVisualizerLoop();
    }
  });
}

if (btnCloseVisualizer) {
  btnCloseVisualizer.addEventListener('click', () => {
    if (visualizerAnimId) cancelAnimationFrame(visualizerAnimId);
    if (visualizerOverlay) visualizerOverlay.classList.add('hidden');
  });
}

// 6. Smart Sleep Timer
let sleepTimerId = null;
let sleepEndTime = null;

if (btnPlayerSleepTimer) {
  btnPlayerSleepTimer.addEventListener('click', () => {
    playUiSound('pop');
    if (sleepTimerModal) sleepTimerModal.classList.remove('hidden');
  });
}

if (btnCloseSleepTimer) {
  btnCloseSleepTimer.addEventListener('click', () => {
    if (sleepTimerModal) sleepTimerModal.classList.add('hidden');
  });
}

if (sleepOptionBtns && sleepOptionBtns.length > 0) {
  sleepOptionBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      playUiSound('pop');
      const mins = parseInt(btn.dataset.minutes, 10);
      if (mins === 0) {
        if (sleepTimerId) clearInterval(sleepTimerId);
        sleepTimerId = null;
        sleepEndTime = null;
        if (globalAudioPlayer) globalAudioPlayer.volume = 1;
        if (sleepTimerStatus) sleepTimerStatus.textContent = i18n[currentLang].sleep_timer_off || 'تم إيقاف مؤقت النوم';
        if (btnPlayerSleepTimer) btnPlayerSleepTimer.style.color = '';
      } else {
        if (sleepTimerId) clearInterval(sleepTimerId);
        sleepEndTime = Date.now() + mins * 60 * 1000;
        if (btnPlayerSleepTimer) btnPlayerSleepTimer.style.color = 'var(--primary)';

        sleepTimerId = setInterval(() => {
          const remaining = sleepEndTime - Date.now();
          if (remaining <= 0) {
            clearInterval(sleepTimerId);
            sleepTimerId = null;
            if (globalAudioPlayer) {
              globalAudioPlayer.pause();
              globalAudioPlayer.volume = 1;
            }
            if (sleepTimerStatus) sleepTimerStatus.textContent = i18n[currentLang].sleep_timer_off || 'تم الإيقاف تلقائياً';
            if (btnPlayerSleepTimer) btnPlayerSleepTimer.style.color = '';
          } else {
            if (remaining < 60000 && globalAudioPlayer) {
              globalAudioPlayer.volume = Math.max(0.05, remaining / 60000);
            }
            const m = Math.floor(remaining / 60000);
            const s = Math.floor((remaining % 60000) / 1000);
            if (sleepTimerStatus) {
              sleepTimerStatus.textContent = `⏳ متبقي: ${m}:${s < 10 ? '0' : ''}${s}`;
            }
          }
        }, 1000);

        if (sleepTimerStatus) {
          sleepTimerStatus.textContent = `✓ تم ضبط المؤقت على ${mins} دقيقة`;
        }
      }
    });
  });
}

// 7. Mini Floating Player / PiP Widget
if (btnPlayerMini) {
  btnPlayerMini.addEventListener('click', () => {
    playUiSound('pop');
    if (playerWidget) {
      playerWidget.classList.toggle('mini-player-mode');
    }
  });
}

// Playback Speed Selector (New in v1.5.2)
const btnPlayerSpeed = document.getElementById('btnPlayerSpeed');
if (btnPlayerSpeed) {
  const speeds = [1.0, 1.25, 1.5, 2.0, 0.75];
  let speedIdx = 0;
  btnPlayerSpeed.addEventListener('click', () => {
    playUiSound('pop');
    speedIdx = (speedIdx + 1) % speeds.length;
    const s = speeds[speedIdx];
    btnPlayerSpeed.textContent = s + 'x';
    const audio = document.getElementById('globalAudioPlayer');
    if (audio) {
      audio.playbackRate = s;
    }
  });
}

// 8. Pro Studio Tools 11-14 Handlers
// Tool 11: AI Stems
if (btnDoStems) {
  btnDoStems.addEventListener('click', async () => {
    const filename = stemsFileSelect ? stemsFileSelect.value : '';
    if (!filename) return;

    playUiSound('pop');
    btnDoStems.disabled = true;
    const origHtml = btnDoStems.innerHTML;
    btnDoStems.innerHTML = `<span>⏳</span> <span>جاري فصل المسارات الصوتية...</span>`;
    if (stemsFeedback) {
      stemsFeedback.className = 'studio-feedback-badge loading';
      stemsFeedback.textContent = 'جاري تحليل الترددات وفصل الغناء والموسيقى والبيس والإيقاع...';
      stemsFeedback.classList.remove('hidden');
    }

    try {
      const res = await fetch('/api/studio/stems', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: filename,
          folder: topFolderLabel ? topFolderLabel.title : null
        })
      });
      const data = await res.json();
      if (res.ok) {
        playUiSound('success');
        triggerConfetti();
        if (stemsFeedback) {
          stemsFeedback.className = 'studio-feedback-badge success';
          stemsFeedback.textContent = getT('stems_done');
        }
        fetchLibrary();
      } else {
        if (stemsFeedback) {
          stemsFeedback.className = 'studio-feedback-badge error';
          stemsFeedback.textContent = errorText(data);
        }
      }
    } catch (e) {
      if (stemsFeedback) {
        stemsFeedback.className = 'studio-feedback-badge error';
        stemsFeedback.textContent = 'تعذر الاتصال بالمحرك الصوتي';
      }
    } finally {
      btnDoStems.disabled = false;
      btnDoStems.innerHTML = origHtml;
    }
  });
}

// Tool 12: Audio Merger & DJ Crossfade
if (crossfadeSlider && crossfadeValueLabel) {
  crossfadeSlider.addEventListener('input', () => {
    crossfadeValueLabel.textContent = `${parseFloat(crossfadeSlider.value).toFixed(1)}s`;
  });
}

if (btnDoMerge) {
  btnDoMerge.addEventListener('click', async () => {
    const track1 = mergeFileSelect1 ? mergeFileSelect1.value : '';
    const track2 = mergeFileSelect2 ? mergeFileSelect2.value : '';
    if (!track1 || !track2 || track1 === track2) {
      alert(getT('merge_pick_two'));
      return;
    }
    const crossfadeSec = crossfadeSlider ? parseFloat(crossfadeSlider.value) : 4.0;

    playUiSound('pop');
    btnDoMerge.disabled = true;
    const origHtml = btnDoMerge.innerHTML;
    btnDoMerge.innerHTML = `<span>⏳</span> <span>جاري معالجة ميكس الانتقال...</span>`;

    try {
      const res = await fetch('/api/studio/merge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filenames: [track1, track2],
          crossfade: crossfadeSec,
          folder: topFolderLabel ? topFolderLabel.title : null
        })
      });
      const data = await res.json();
      if (res.ok) {
        playUiSound('success');
        triggerConfetti();
        alert(fmt('tool_saved', { file: data.filename }));
        fetchLibrary();
      } else {
        alert(errorText(data));
      }
    } catch (e) {
      alert('خطأ في معالجة الدمج');
    } finally {
      btnDoMerge.disabled = false;
      btnDoMerge.innerHTML = origHtml;
    }
  });
}

// Tool 13: Audio De-Noise
if (btnDoDenoise) {
  btnDoDenoise.addEventListener('click', async () => {
    const filename = denoiseFileSelect ? denoiseFileSelect.value : '';
    if (!filename) return;

    playUiSound('pop');
    btnDoDenoise.disabled = true;
    const origHtml = btnDoDenoise.innerHTML;
    btnDoDenoise.innerHTML = `<span>⏳</span> <span>جاري تنقية الصوت والوشيش...</span>`;

    try {
      const res = await fetch('/api/studio/denoise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: filename,
          noise_reduction: 12,
          folder: topFolderLabel ? topFolderLabel.title : null
        })
      });
      const data = await res.json();
      if (res.ok) {
        playUiSound('success');
        triggerConfetti();
        alert(fmt('tool_saved', { file: data.filename }));
        fetchLibrary();
      } else {
        alert(errorText(data));
      }
    } catch (e) {
      alert('خطأ أثناء تنقية الصوت');
    } finally {
      btnDoDenoise.disabled = false;
      btnDoDenoise.innerHTML = origHtml;
    }
  });
}

// Tool 14: song info by name
if (btnDoIdentify) {
  btnDoIdentify.addEventListener('click', async () => {
    const filename = identifyFileSelect ? identifyFileSelect.value : '';
    if (!filename) return;

    playUiSound('pop');
    btnDoIdentify.disabled = true;
    const origHtml = btnDoIdentify.innerHTML;
    btnDoIdentify.innerHTML = `<span>⏳</span> <span>${getT('identify_searching')}</span>`;
    if (identifyResultBox) {
      identifyResultBox.classList.remove('hidden');
      identifyResultBox.innerHTML = `<div style="text-align:center; padding:12px; color:var(--text-secondary);">${getT('identify_searching')}</div>`;
    }

    try {
      const res = await fetch('/api/studio/identify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: filename,
          folder: topFolderLabel ? topFolderLabel.title : null
        })
      });
      const data = await res.json();
      if (res.ok && data.found) {
        playUiSound('success');
        triggerConfetti();

        if (identifyResultBox) {
          identifyResultBox.innerHTML = `
            <div class="identify-card">
              ${data.artwork_url ? `<img src="${escapeHtml(data.artwork_url)}" class="identify-art" alt="Cover" />` : ''}
              <div class="identify-meta">
                <div class="identify-track-name">${escapeHtml(data.title)}</div>
                <div class="identify-artist">${escapeHtml(data.artist)}</div>
                <div class="identify-album">${escapeHtml([data.album, data.year].filter(Boolean).join(' • '))}</div>
              </div>
              <button type="button" class="btn-action btn-download" style="margin-inline-start:auto; padding:8px 14px; font-size:0.82rem;" id="btnApplyIdentified">
                ${getT('btn_save_tags')}
              </button>
            </div>
          `;

          const btnApply = document.getElementById('btnApplyIdentified');
          if (btnApply) {
            btnApply.addEventListener('click', async () => {
              playUiSound('pop');
              btnApply.disabled = true;
              try {
                const tagRes = await fetch('/api/tags', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    filename: filename,
                    title: data.title || '',
                    artist: data.artist || '',
                    album: data.album || '',
                    year: data.year || '',
                    genre: data.genre || '',
                    folder: topFolderLabel ? topFolderLabel.title : null
                  })
                });
                if (!tagRes.ok) throw new Error(errorText(await tagRes.json()));
                playUiSound('success');
                btnApply.textContent = getT('tags_saved');
                fetchLibrary();
              } catch (e) {
                btnApply.disabled = false;
                alert(e.message || getT('tool_failed'));
              }
            });
          }
        }
      } else {
        if (identifyResultBox) {
          identifyResultBox.innerHTML = `<div style="text-align:center; padding:12px; color:var(--danger);">${escapeHtml(res.ok ? getT('identify_none') : errorText(data))}</div>`;
        }
      }
    } catch (e) {
      if (identifyResultBox) {
        identifyResultBox.innerHTML = `<div style="text-align:center; padding:12px; color:var(--danger);">${getT('tool_failed')}</div>`;
      }
    } finally {
      btnDoIdentify.disabled = false;
      btnDoIdentify.innerHTML = origHtml;
    }
  });
}

// Auto-restore clipboard monitor setting & initialize theme from localStorage

// ==========================================
// ==========================================
// AUTO-UPDATE & COOKIES MANAGEMENT
// ==========================================

let availableUpdateData = null;
let updateWorkflowState = 'idle'; // 'idle' | 'available' | 'downloading' | 'downloaded' | 'applying'
let isUpdateActionLocked = false;

function initAutoUpdate() {
  const btnUpdateCta = document.getElementById('btnUpdateCta');
  const btnUpdateDismiss = document.getElementById('btnUpdateDismiss');
  const btnCheckUpdateNow = document.getElementById('btnCheckUpdateNow');
  const btnManualUpdate = document.getElementById('btnManualUpdate');

  // Single unified click handler with debouncing and multi-click defense
  if (btnUpdateCta) {
    btnUpdateCta.onclick = (e) => handleUnifiedUpdateClick(e);
  }

  if (btnManualUpdate) {
    btnManualUpdate.onclick = (e) => handleUnifiedUpdateClick(e);
  }

  if (btnUpdateDismiss) {
    btnUpdateDismiss.addEventListener('click', () => {
      const banner = document.getElementById('updateBanner');
      if (banner) banner.classList.add('hidden');
    });
  }

  if (btnCheckUpdateNow) {
    btnCheckUpdateNow.addEventListener('click', async () => {
      playUiSound('pop');
      await checkAppUpdates(true);
    });
  }

  // Trigger check 3s after boot
  setTimeout(() => {
    checkAppUpdates(false);
  }, 3000);
}

function handleUnifiedUpdateClick(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }

  // 1. Strict anti-spam / multi-click lock
  if (isUpdateActionLocked) return;
  isUpdateActionLocked = true;

  // 2. Immediate visual and functional button lockout
  const btnUpdateCta = document.getElementById('btnUpdateCta');
  const btnManualUpdate = document.getElementById('btnManualUpdate');
  [btnUpdateCta, btnManualUpdate].forEach(btn => {
    if (btn) {
      btn.disabled = true;
      btn.style.pointerEvents = 'none';
      btn.style.opacity = '0.5';
    }
  });

  // 3. Dispatch to appropriate action based on current state
  if (updateWorkflowState === 'downloaded') {
    applyUpdateNow();
  } else {
    triggerUpdateInstallation();
  }
}

async function checkAppUpdates(showToastOnCurrent = false) {
  const updateStatusHint = document.getElementById('updateStatusHint');
  const btnCheckUpdateNow = document.getElementById('btnCheckUpdateNow');
  if (btnCheckUpdateNow) btnCheckUpdateNow.disabled = true;
  if (updateStatusHint) updateStatusHint.textContent = currentLang === 'ar' ? 'جاري التحقق من GitHub...' : 'Checking GitHub...';

  try {
    const res = await fetch('/api/update/check');
    const data = await res.json();
    if (data.current_version) {
      const cvBadge = document.getElementById('currentVersionBadge');
      if (cvBadge) cvBadge.textContent = 'v' + data.current_version;
      const hvBadge = document.getElementById('headerVersionTag');
      if (hvBadge) hvBadge.textContent = 'v' + data.current_version;
    }
    if (data.update_available) {
      updateWorkflowState = 'available';
      handleUpdateAvailableEvent(data);
    } else {
      updateWorkflowState = 'idle';
      if (updateStatusHint) {
        updateStatusHint.textContent = currentLang === 'ar' ? `✓ أنت تستخدم أحدث إصدار (${data.current_version})` : `✓ You are using the latest version (${data.current_version})`;
        updateStatusHint.style.color = '#10b981';
      }
      if (showToastOnCurrent) {
        playUiSound('success');
        showAppToast(currentLang === 'ar' ? `✓ أنت تستخدم أحدث إصدار بالفعل (v${data.current_version})` : `✓ You are already on the latest version (v${data.current_version})`);
      }
    }
  } catch (e) {
    if (updateStatusHint) {
      updateStatusHint.textContent = currentLang === 'ar' ? 'تعذر الاتصال بـ GitHub للتحقق من التحديثات' : 'Could not reach GitHub for updates';
      updateStatusHint.style.color = '#ef4444';
    }
  } finally {
    if (btnCheckUpdateNow) btnCheckUpdateNow.disabled = false;
  }
}

function handleUpdateAvailableEvent(data) {
  availableUpdateData = data;
  updateWorkflowState = 'available';
  isUpdateActionLocked = false;

  const banner = document.getElementById('updateBanner');
  const bannerTitle = document.getElementById('updateBannerTitle');
  const bannerSub = document.getElementById('updateBannerSub');
  const btnUpdateCta = document.getElementById('btnUpdateCta');
  const btnUpdateCtaText = document.getElementById('btnUpdateCtaText');
  const btnManualUpdate = document.getElementById('btnManualUpdate');
  const btnManualUpdateText = document.getElementById('btnManualUpdateText');
  const updateStatusHint = document.getElementById('updateStatusHint');

  const ver = data.latest_version || '';
  if (bannerTitle) {
    bannerTitle.textContent = currentLang === 'ar' ? `🎉 يتوفر تحديث جديد: Mazekty Pro v${ver}!` : `🎉 New Update Available: Mazekty Pro v${ver}!`;
  }
  if (bannerSub) {
    bannerSub.textContent = currentLang === 'ar' ? 'تحديث تلقائي بالكامل مع الحفاظ الكامل على إعداداتك وموسيقاك.' : 'Seamless 1-click update preserving all settings.';
  }
  if (banner) banner.classList.remove('hidden');

  const updateNowTxt = currentLang === 'ar' ? 'تحديث وتثبيت الآن 🚀' : 'Update & Install Now 🚀';
  if (btnUpdateCtaText) btnUpdateCtaText.textContent = updateNowTxt;
  if (btnManualUpdateText) btnManualUpdateText.textContent = updateNowTxt;

  [btnUpdateCta, btnManualUpdate].forEach(btn => {
    if (btn) {
      btn.disabled = false;
      btn.style.pointerEvents = 'auto';
      btn.style.opacity = '1';
      btn.classList.remove('hidden');
    }
  });

  if (updateStatusHint) {
    updateStatusHint.textContent = currentLang === 'ar' ? `يتوفر إصدار جديد: v${ver}` : `New version available: v${ver}`;
    updateStatusHint.style.color = '#fbbf24';
  }
}

async function triggerUpdateInstallation() {
  updateWorkflowState = 'downloading';
  const btnUpdateCtaText = document.getElementById('btnUpdateCtaText');
  const btnManualUpdateText = document.getElementById('btnManualUpdateText');
  const progressLine = document.getElementById('updateProgressLine');

  if (btnUpdateCtaText) btnUpdateCtaText.textContent = currentLang === 'ar' ? 'جاري بدء التحميل...' : 'Starting download...';
  if (btnManualUpdateText) btnManualUpdateText.textContent = currentLang === 'ar' ? 'جاري التحميل...' : 'Downloading...';
  if (progressLine) progressLine.classList.remove('hidden');

  playUiSound('pop');

  try {
    const res = await fetch('/api/update/download', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || 'Download request failed');
    }
  } catch (e) {
    updateWorkflowState = 'error';
    isUpdateActionLocked = false;
    const btnUpdateCta = document.getElementById('btnUpdateCta');
    const btnManualUpdate = document.getElementById('btnManualUpdate');
    [btnUpdateCta, btnManualUpdate].forEach(btn => {
      if (btn) {
        btn.disabled = false;
        btn.style.pointerEvents = 'auto';
        btn.style.opacity = '1';
      }
    });
    alert((currentLang === 'ar' ? 'فشل بدء تحميل التحديث: ' : 'Failed to start download: ') + e.message);
  }
}

function handleUpdateProgressEvent(msg) {
  updateWorkflowState = 'downloading';
  const progressFill = document.getElementById('updateProgressFill');
  const btnUpdateCtaText = document.getElementById('btnUpdateCtaText');
  const btnManualUpdateText = document.getElementById('btnManualUpdateText');
  const updateStatusHint = document.getElementById('updateStatusHint');

  const pct = msg.percent || 0;
  const dl = msg.downloaded_mb || 0;
  const tot = msg.total_mb || 0;
  const spd = msg.speed || '';

  if (progressFill) progressFill.style.width = `${pct}%`;

  const statusStr = currentLang === 'ar'
    ? `جاري التحميل: ${pct}% (${dl}/${tot} MB) 🚀 ${spd}`
    : `Downloading: ${pct}% (${dl}/${tot} MB) 🚀 ${spd}`;

  if (btnUpdateCtaText) btnUpdateCtaText.textContent = `${pct}% (${dl} MB)`;
  if (btnManualUpdateText) btnManualUpdateText.textContent = `${pct}%`;
  if (updateStatusHint) updateStatusHint.textContent = statusStr;
}

function handleUpdateDownloadedEvent(msg) {
  updateWorkflowState = 'downloaded';
  isUpdateActionLocked = false; // Release lock for exactly ONE confirmation click

  const btnUpdateCta = document.getElementById('btnUpdateCta');
  const btnUpdateCtaText = document.getElementById('btnUpdateCtaText');
  const btnManualUpdate = document.getElementById('btnManualUpdate');
  const btnManualUpdateText = document.getElementById('btnManualUpdateText');
  const bannerTitle = document.getElementById('updateBannerTitle');
  const bannerSub = document.getElementById('updateBannerSub');
  const updateStatusHint = document.getElementById('updateStatusHint');

  playUiSound('success');

  const readyTitle = currentLang === 'ar' ? '✓ اكتمل تحميل التحديث بنجاح!' : '✓ Update Downloaded Successfully!';
  const readySub = currentLang === 'ar' ? 'اضغط على زر إعادة التشغيل لتطبيق التحديث بهدوء دون فقدان أي إعدادات.' : 'Click Restart to apply update smoothly.';
  const restartBtnText = currentLang === 'ar' ? 'إعادة التشغيل والتثبيت الآن 🔄' : 'Restart & Update Now 🔄';

  if (bannerTitle) bannerTitle.textContent = readyTitle;
  if (bannerSub) bannerSub.textContent = readySub;
  if (btnUpdateCtaText) btnUpdateCtaText.textContent = restartBtnText;
  if (btnManualUpdateText) btnManualUpdateText.textContent = restartBtnText;

  [btnUpdateCta, btnManualUpdate].forEach(btn => {
    if (btn) {
      btn.disabled = false;
      btn.style.pointerEvents = 'auto';
      btn.style.opacity = '1';
    }
  });

  if (updateStatusHint) {
    updateStatusHint.textContent = currentLang === 'ar' ? 'التحديث جاهز! اضغط على زر إعادة التشغيل الآن.' : 'Update ready! Click restart now.';
    updateStatusHint.style.color = '#10b981';
  }
}

async function applyUpdateNow() {
  if (updateWorkflowState === 'applying') return;
  updateWorkflowState = 'applying';
  isUpdateActionLocked = true;

  const btnUpdateCta = document.getElementById('btnUpdateCta');
  const btnManualUpdate = document.getElementById('btnManualUpdate');
  [btnUpdateCta, btnManualUpdate].forEach(btn => {
    if (btn) {
      btn.disabled = true;
      btn.style.pointerEvents = 'none';
      btn.style.opacity = '0.5';
    }
  });

  const updateStatusHint = document.getElementById('updateStatusHint');
  const bannerSub = document.getElementById('updateBannerSub');
  const msg = currentLang === 'ar' ? 'جاري إغلاق التطبيق وتطبيق التحديث بهدوء...' : 'Closing app and applying update smoothly...';
  if (updateStatusHint) updateStatusHint.textContent = msg;
  if (bannerSub) bannerSub.textContent = msg;

  try {
    await fetch('/api/update/apply', { method: 'POST' });
  } catch (e) {}
}

function handleUpdateErrorEvent(msg) {
  updateWorkflowState = 'error';
  isUpdateActionLocked = false;
  const updateStatusHint = document.getElementById('updateStatusHint');
  const btnUpdateCta = document.getElementById('btnUpdateCta');
  const btnUpdateCtaText = document.getElementById('btnUpdateCtaText');
  const btnManualUpdate = document.getElementById('btnManualUpdate');
  const btnManualUpdateText = document.getElementById('btnManualUpdateText');

  const retryText = currentLang === 'ar' ? 'إعادة المحاولة 🔄' : 'Retry 🔄';
  if (btnUpdateCtaText) btnUpdateCtaText.textContent = retryText;
  if (btnManualUpdateText) btnManualUpdateText.textContent = retryText;

  [btnUpdateCta, btnManualUpdate].forEach(btn => {
    if (btn) {
      btn.disabled = false;
      btn.style.pointerEvents = 'auto';
      btn.style.opacity = '1';
    }
  });

  if (updateStatusHint) {
    updateStatusHint.textContent = (currentLang === 'ar' ? 'خطأ في التحميل: ' : 'Download error: ') + (msg.error || 'Unknown error');
    updateStatusHint.style.color = '#ef4444';
  }
}

// --- Cookies Management ---
function initCookiesManager() {
  const cookiesFileInput = document.getElementById('cookiesFileInput');
  const btnUploadCookies = document.getElementById('btnUploadCookies');
  const btnTogglePasteCookies = document.getElementById('btnTogglePasteCookies');
  const cookiesPasteBox = document.getElementById('cookiesPasteBox');
  const cookiesPasteArea = document.getElementById('cookiesPasteArea');
  const btnSavePastedCookies = document.getElementById('btnSavePastedCookies');
  const btnClearCookies = document.getElementById('btnClearCookies');

  refreshCookiesStatus();

  if (btnUploadCookies && cookiesFileInput) {
    btnUploadCookies.addEventListener('click', () => {
      cookiesFileInput.click();
    });
    cookiesFileInput.addEventListener('change', async () => {
      if (!cookiesFileInput.files || !cookiesFileInput.files[0]) return;
      const file = cookiesFileInput.files[0];
      const formData = new FormData();
      formData.append('file', file);
      try {
        const res = await fetch('/api/cookies/upload', { method: 'POST', body: formData });
        const data = await res.json();
        if (res.ok) {
          playUiSound('success');
          alert(currentLang === 'ar' ? 'تم استيراد الكوكيز بنجاح! جاهز لتجاوز أي حظر في يوتيوب.' : 'Cookies imported successfully!');
          refreshCookiesStatus();
        } else {
          alert(data.detail || 'Failed to upload cookies');
        }
      } catch (e) {
        alert(e.message);
      }
    });
  }

  if (btnTogglePasteCookies && cookiesPasteBox) {
    btnTogglePasteCookies.addEventListener('click', () => {
      cookiesPasteBox.classList.toggle('hidden');
    });
  }

  if (btnSavePastedCookies && cookiesPasteArea) {
    btnSavePastedCookies.addEventListener('click', async () => {
      const text = cookiesPasteArea.value.trim();
      if (!text) {
        alert(currentLang === 'ar' ? 'يرجى لصق نص الكوكيز أولاً.' : 'Please paste cookie text first.');
        return;
      }
      const formData = new FormData();
      formData.append('raw_text', text);
      try {
        const res = await fetch('/api/cookies/upload', { method: 'POST', body: formData });
        const data = await res.json();
        if (res.ok) {
          playUiSound('success');
          alert(currentLang === 'ar' ? 'تم حفظ الكوكيز بنجاح!' : 'Cookies saved successfully!');
          cookiesPasteBox.classList.add('hidden');
          cookiesPasteArea.value = '';
          refreshCookiesStatus();
        } else {
          alert(data.detail || 'Failed to save cookies');
        }
      } catch (e) {
        alert(e.message);
      }
    });
  }

  if (btnClearCookies) {
    btnClearCookies.addEventListener('click', async () => {
      if (!confirm(currentLang === 'ar' ? 'هل أنت متأكد من رغبتك في حذف ملف الكوكيز؟' : 'Are you sure you want to delete cookies?')) return;
      try {
        await fetch('/api/cookies/delete', { method: 'POST' });
        playUiSound('pop');
        refreshCookiesStatus();
      } catch (e) {}
    });
  }
}

async function refreshCookiesStatus() {
  const badge = document.getElementById('cookiesStatusBadge');
  const btnClearCookies = document.getElementById('btnClearCookies');
  try {
    const res = await fetch('/api/cookies/status');
    const data = await res.json();
    if (data.enabled) {
      if (badge) {
        badge.textContent = currentLang === 'ar' ? `مفعلة ✅ (${data.size_kb} KB)` : `Active ✅ (${data.size_kb} KB)`;
        badge.style.background = 'rgba(16, 185, 129, 0.2)';
        badge.style.color = '#10b981';
      }
      if (btnClearCookies) btnClearCookies.classList.remove('hidden');
    } else {
      if (badge) {
        badge.textContent = currentLang === 'ar' ? 'غير مفعلة ⚠️' : 'Inactive ⚠️';
        badge.style.background = 'rgba(245, 158, 11, 0.2)';
        badge.style.color = '#f59e0b';
      }
      if (btnClearCookies) btnClearCookies.classList.add('hidden');
    }
  } catch (e) {}
}

initClipboardMonitor();
initAutoUpdate();
initCookiesManager();

applyTheme();

// Startup
setupWebSocket();

// Setup Custom SVG Flag Language Dropdowns
setupCustomLanguageDropdown(sidebarLangSelect);
setupCustomLanguageDropdown(settingsLangSelect);
// ==========================================
// PRO MEDIA SHORTCUTS & APP TOAST NOTIFICATIONS
// ==========================================

function showAppToast(msg, duration = 3000) {
  let toast = document.getElementById('mazektyAppToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'mazektyAppToast';
    toast.style.cssText = `
      position: fixed;
      bottom: 95px;
      left: 50%;
      transform: translateX(-50%) translateY(20px);
      background: rgba(15, 23, 42, 0.94);
      border: 1px solid rgba(0, 242, 254, 0.4);
      color: #fff;
      padding: 10px 22px;
      border-radius: 9999px;
      font-size: 0.9rem;
      font-weight: 600;
      box-shadow: 0 10px 30px rgba(0,0,0,0.5), 0 0 15px rgba(0, 242, 254, 0.2);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      z-index: 999999;
      opacity: 0;
      transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
      pointer-events: none;
      display: flex;
      align-items: center;
      gap: 10px;
    `;
    document.body.appendChild(toast);
  }

  toast.innerHTML = msg;
  toast.style.opacity = '1';
  toast.style.transform = 'translateX(-50%) translateY(0)';

  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(-50%) translateY(20px)';
  }, duration);
}

// Global Media Keyboard Controls (Space = Play/Pause, Arrows = Seek & Volume, M = Mute, L = Loop)
window.addEventListener('keydown', (e) => {
  const activeEl = document.activeElement;
  const isInput = activeEl && (
    activeEl.tagName === 'INPUT' ||
    activeEl.tagName === 'TEXTAREA' ||
    activeEl.tagName === 'SELECT' ||
    activeEl.isContentEditable
  );
  if (isInput) return;

  if (e.code === 'Space') {
    e.preventDefault();
    if (globalAudioPlayer) {
      if (globalAudioPlayer.paused) {
        if (globalAudioPlayer.src) {
          globalAudioPlayer.play();
          showAppToast('▶ تشغيل (Play)', 1200);
        }
      } else {
        globalAudioPlayer.pause();
        showAppToast('⏸ إيقاف مؤقت (Pause)', 1200);
      }
    }
  } else if (e.code === 'ArrowLeft') {
    if (globalAudioPlayer && globalAudioPlayer.src) {
      e.preventDefault();
      globalAudioPlayer.currentTime = Math.max(0, globalAudioPlayer.currentTime - 5);
      showAppToast('⏪ -5s', 800);
    }
  } else if (e.code === 'ArrowRight') {
    if (globalAudioPlayer && globalAudioPlayer.src) {
      e.preventDefault();
      globalAudioPlayer.currentTime = Math.min(globalAudioPlayer.duration || 99999, globalAudioPlayer.currentTime + 5);
      showAppToast('⏩ +5s', 800);
    }
  } else if (e.code === 'ArrowUp') {
    if (globalAudioPlayer) {
      e.preventDefault();
      globalAudioPlayer.volume = Math.min(1.0, Number((globalAudioPlayer.volume + 0.05).toFixed(2)));
      showAppToast(`🔊 ${Math.round(globalAudioPlayer.volume * 100)}%`, 1000);
    }
  } else if (e.code === 'ArrowDown') {
    if (globalAudioPlayer) {
      e.preventDefault();
      globalAudioPlayer.volume = Math.max(0.0, Number((globalAudioPlayer.volume - 0.05).toFixed(2)));
      showAppToast(`🔉 ${Math.round(globalAudioPlayer.volume * 100)}%`, 1000);
    }
  } else if (e.code === 'KeyM') {
    if (globalAudioPlayer) {
      e.preventDefault();
      globalAudioPlayer.muted = !globalAudioPlayer.muted;
      showAppToast(globalAudioPlayer.muted ? '🔇 كتم الصوت (Muted)' : '🔊 تشغيل الصوت (Unmuted)', 1200);
    }
  } else if (e.code === 'KeyL') {
    if (globalAudioPlayer) {
      e.preventDefault();
      globalAudioPlayer.loop = !globalAudioPlayer.loop;
      showAppToast(globalAudioPlayer.loop ? '🔂 تكرار المقطع: مفعّل (Loop On)' : '➡️ تكرار المقطع: معطّل (Loop Off)', 1500);
    }
  }
});

// ==========================================================================
// VIDEO HUB CONTROLLER (VIEW 3B)
// ==========================================================================
const videosGrid = document.getElementById('videosGrid');
const emptyVideos = document.getElementById('emptyVideos');
const videosCountBadge = document.getElementById('videosCountBadge');
const videoFilterInput = document.getElementById('videoFilterInput');
const videoSortSelect = document.getElementById('videoSortSelect');
const videoToolFileSelect = document.getElementById('videoToolFileSelect');
const videoExtractFormatSelect = document.getElementById('videoExtractFormatSelect');
const btnVideoExtractAudio = document.getElementById('btnVideoExtractAudio');
const btnVideoCompress720 = document.getElementById('btnVideoCompress720');
const videoTrimStart = document.getElementById('videoTrimStart');
const videoTrimEnd = document.getElementById('videoTrimEnd');
const btnVideoTrimNow = document.getElementById('btnVideoTrimNow');
const btnRefreshVideos = document.getElementById('btnRefreshVideos');
const btnOpenVideosFolder = document.getElementById('btnOpenVideosFolder');
const btnVideosSyncUsb = document.getElementById('btnVideosSyncUsb');

function extractVideoResolutionLabel(filename) {
  const m = String(filename).match(/\[(\d{3,4}p|4K|2K|Video)\]/i);
  if (m) {
    const tag = m[1].toUpperCase();
    if (tag === '2160P') return '4K • 2160p';
    if (tag === '1440P') return '2K • 1440p';
    return m[1];
  }
  return 'MP4';
}

function renderVideos() {
  if (!videosGrid) return;
  const filterText = ((videoFilterInput && videoFilterInput.value) || '').toLowerCase();
  const sortMode = (videoSortSelect && videoSortSelect.value) || 'date_desc';

  let videos = cachedLibraryFiles.filter(f => f.is_video);
  if (videosCountBadge) videosCountBadge.textContent = String(videos.length);

  if (videoToolFileSelect) {
    const prev = videoToolFileSelect.value;
    videoToolFileSelect.innerHTML = '';
    videos.forEach(v => {
      const opt = document.createElement('option');
      opt.value = v.name;
      opt.textContent = v.name;
      videoToolFileSelect.appendChild(opt);
    });
    if (prev && videos.some(v => v.name === prev)) videoToolFileSelect.value = prev;
  }

  let filtered = videos.filter(f => f.name.toLowerCase().includes(filterText));
  filtered.sort((a, b) => {
    if (sortMode === 'date_desc') return b.modified - a.modified;
    if (sortMode === 'date_asc') return a.modified - b.modified;
    if (sortMode === 'name_asc') return a.name.localeCompare(b.name);
    if (sortMode === 'size_desc') return b.size_mb - a.size_mb;
    return 0;
  });

  videosGrid.innerHTML = '';
  if (filtered.length === 0) {
    if (emptyVideos) {
      emptyVideos.style.display = 'block';
      videosGrid.appendChild(emptyVideos);
    }
    return;
  }

  filtered.forEach(v => {
    const card = document.createElement('div');
    card.className = 'video-card glass-card';
    const resTag = extractVideoResolutionLabel(v.name);
    const watchLbl = getT('btn_play_video', '🎬 Watch');
    const extractLbl = getT('btn_video_extract_audio', '🎵 Extract Audio');

    card.innerHTML = `
      <div class="video-card-banner" title="${escapeHtml(v.name)}">
        <span class="video-res-badge">${escapeHtml(resTag)}</span>
        <div class="video-card-play-orb">▶</div>
        <span class="video-size-badge">${v.size_mb} MB</span>
      </div>
      <div class="video-card-body">
        <h4 class="video-card-title" title="${escapeHtml(v.name)}">${escapeHtml(v.name)}</h4>
        <div class="video-card-actions">
          <button type="button" class="btn-mini-action btn-play-item">${watchLbl}</button>
          <button type="button" class="btn-mini-action btn-extract-vid">${extractLbl}</button>
          <button type="button" class="btn-mini-action btn-addpl-vid" title="${escapeHtml(getT('btn_add_to_playlist'))}">${getT('btn_add_to_playlist_short')}</button>
          <button type="button" class="btn-mini-action btn-usb-vid" title="${escapeHtml(getT('btn_sync_car_usb', 'Sync to Car USB'))}">🚗</button>
          <button type="button" class="btn-mini-action btn-rename-item">${getT('btn_rename')}</button>
          <button type="button" class="btn-mini-action btn-delete-item">${getT('btn_delete')}</button>
        </div>
      </div>
    `;
    card.querySelector('.video-card-banner')?.addEventListener('click', () => openVideoModal(v.name));
    card.querySelector('.btn-play-item')?.addEventListener('click', () => openVideoModal(v.name));
    card.querySelector('.btn-extract-vid')?.addEventListener('click', () => runExtractAudioFromVideo(v.name));
    card.querySelector('.btn-addpl-vid')?.addEventListener('click', () => openAddToPlaylist(v.name));
    card.querySelector('.btn-rename-item').addEventListener('click', () => renameLibraryFile(v.name));
    card.querySelector('.btn-delete-item').addEventListener('click', () => deleteLibraryFile(v.name));
    card.querySelector('.btn-usb-vid')?.addEventListener('click', () => {
      switchView('sync');
      const cardEl = document.getElementById('carUsbSyncCard');
      if (cardEl) cardEl.scrollIntoView({ behavior: 'smooth' });
    });
    videosGrid.appendChild(card);
  });
}

async function runExtractAudioFromVideo(filename) {
  if (!filename) return;
  const fmt = (videoExtractFormatSelect && videoExtractFormatSelect.value) || 'mp3';
  playUiSound('pop');
  showAppToast(currentLang === 'ar' ? '⏳ جاري استخراج الصوت...' : '⏳ Extracting audio...', 2500);
  try {
    const res = await fetch('/api/video/extract-audio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: filename,
        target_format: fmt,
        bitrate: '320',
        folder: topFolderLabel.title || null
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || 'Extract failed');
    playUiSound('success');
    triggerConfetti();
    showAppToast(`✓ ${data.filename}`, 3500);
    fetchLibrary();
  } catch (e) {
    alert(e.message);
  }
}

if (videoFilterInput) videoFilterInput.addEventListener('input', renderVideos);
if (videoSortSelect) videoSortSelect.addEventListener('change', renderVideos);
if (btnRefreshVideos) btnRefreshVideos.addEventListener('click', () => { playUiSound('pop'); fetchLibrary(); });
if (btnOpenVideosFolder) btnOpenVideosFolder.addEventListener('click', openCurrentFolder);
if (btnVideosSyncUsb) {
  btnVideosSyncUsb.addEventListener('click', () => {
    playUiSound('pop');
    switchView('sync');
    setTimeout(() => document.getElementById('carUsbSyncCard')?.scrollIntoView({ behavior: 'smooth' }), 150);
  });
}
if (btnVideoExtractAudio) {
  btnVideoExtractAudio.addEventListener('click', () => {
    if (videoToolFileSelect && videoToolFileSelect.value) runExtractAudioFromVideo(videoToolFileSelect.value);
  });
}
if (btnVideoCompress720) {
  btnVideoCompress720.addEventListener('click', async () => {
    const fname = videoToolFileSelect && videoToolFileSelect.value;
    if (!fname) return;
    playUiSound('pop');
    btnVideoCompress720.disabled = true;
    try {
      const res = await fetch('/api/video/compress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: fname, max_height: 720, folder: topFolderLabel.title || null })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Compress failed');
      playUiSound('success');
      triggerConfetti();
      alert(`📦 ${data.filename}`);
      fetchLibrary();
    } catch (e) {
      alert(e.message);
    } finally {
      btnVideoCompress720.disabled = false;
    }
  });
}
if (btnVideoTrimNow) {
  btnVideoTrimNow.addEventListener('click', async () => {
    const fname = videoToolFileSelect && videoToolFileSelect.value;
    if (!fname) return;
    playUiSound('pop');
    btnVideoTrimNow.disabled = true;
    try {
      const res = await fetch('/api/video/trim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: fname,
          start: parseFloat(videoTrimStart?.value || '0') || 0,
          end: parseFloat(videoTrimEnd?.value || '30') || 30,
          folder: topFolderLabel.title || null
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Trim failed');
      playUiSound('success');
      triggerConfetti();
      alert(`✂️ ${data.filename}`);
      fetchLibrary();
    } catch (e) {
      alert(e.message);
    } finally {
      btnVideoTrimNow.disabled = false;
    }
  });
}

// ==========================================================================
// PLAYLISTS MANAGER & SEQUENTIAL PLAYBACK CONTROLLER (VIEW 3C)
// ==========================================================================
const newPlaylistNameInput = document.getElementById('newPlaylistNameInput');
const btnCreatePlaylist = document.getElementById('btnCreatePlaylist');
const playlistsListEl = document.getElementById('playlistsList');
const activePlaylistTitle = document.getElementById('activePlaylistTitle');
const activePlaylistCount = document.getElementById('activePlaylistCount');
const btnAddTrackToPlaylist = document.getElementById('btnAddTrackToPlaylist');
const playlistTracksList = document.getElementById('playlistTracksList');
const btnPlayPlaylistAll = document.getElementById('btnPlayPlaylistAll');
const btnShufflePlaylist = document.getElementById('btnShufflePlaylist');
const btnExportPlaylistM3U = document.getElementById('btnExportPlaylistM3U');
const btnDownloadPlaylistZip = document.getElementById('btnDownloadPlaylistZip');
const btnSyncPlaylistCarUsb = document.getElementById('btnSyncPlaylistCarUsb');
const btnDeletePlaylist = document.getElementById('btnDeletePlaylist');

let cachedPlaylists = [];
let activePlaylistId = null;
let playbackQueue = [];
let playbackQueueIdx = -1;

function fmt(key, vars) {
  return getT(key).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}

function checkRow(label, value, checked) {
  const row = document.createElement('label');
  row.className = 'check-row';
  row.innerHTML = '<input type="checkbox" /><span class="check-row-name" dir="auto"></span>';
  const box = row.querySelector('input');
  box.value = value;
  box.checked = checked;
  const name = row.querySelector('span');
  name.textContent = label;
  name.title = label;
  return row;
}

function setPlaylists(playlists) {
  cachedPlaylists = playlists || [];
  if (!cachedPlaylists.some(p => p.id === activePlaylistId)) {
    activePlaylistId = cachedPlaylists.length > 0 ? cachedPlaylists[0].id : null;
  }
  renderPlaylists();
  renderUsbSources();
}

async function playlistRequest(path, method, body) {
  const res = await fetch(`/api/playlists${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  if (!res.ok) {
    showAppToast(`⚠️ ${data.detail || res.status}`);
    return null;
  }
  setPlaylists(data.playlists);
  return data;
}

async function loadPlaylists() {
  try {
    const res = await fetch('/api/playlists');
    const data = await res.json();
    setPlaylists(data.playlists);
  } catch (e) {}
}

// --- Track picker: add many library files to the open playlist at once ---
const trackPicker = document.getElementById('trackPicker');
const pickerList = document.getElementById('pickerList');
const pickerFilter = document.getElementById('pickerFilter');
const pickerCount = document.getElementById('pickerCount');
const pickerChosen = new Set();

function updatePickerCount() {
  pickerCount.textContent = `(${pickerChosen.size})`;
  btnAddTrackToPlaylist.disabled = pickerChosen.size === 0;
}

function renderTrackPicker() {
  const pl = cachedPlaylists.find(p => p.id === activePlaylistId);
  trackPicker.classList.toggle('hidden', !pl);
  const inPlaylist = new Set(pl ? pl.tracks : []);
  const available = cachedLibraryFiles.filter(f => !inPlaylist.has(f.name));
  const names = new Set(available.map(f => f.name));
  [...pickerChosen].forEach(n => { if (!names.has(n)) pickerChosen.delete(n); });

  const q = pickerFilter.value.trim().toLowerCase();
  pickerList.innerHTML = '';
  available.filter(f => f.name.toLowerCase().includes(q)).forEach(f => {
    pickerList.appendChild(checkRow(`${f.is_video ? '🎬' : '🎵'} ${f.name}`, f.name, pickerChosen.has(f.name)));
  });
  if (available.length === 0) {
    pickerList.innerHTML = `<div class="empty-state"><p>${getT('picker_empty')}</p></div>`;
  }
  updatePickerCount();
}

pickerFilter.addEventListener('input', renderTrackPicker);
pickerList.addEventListener('change', (e) => {
  if (e.target.checked) pickerChosen.add(e.target.value);
  else pickerChosen.delete(e.target.value);
  updatePickerCount();
});
document.getElementById('btnPickerAll').addEventListener('click', () => {
  const boxes = [...pickerList.querySelectorAll('input')];
  const turnOn = boxes.some(b => !b.checked);
  boxes.forEach(b => {
    b.checked = turnOn;
    if (turnOn) pickerChosen.add(b.value);
    else pickerChosen.delete(b.value);
  });
  updatePickerCount();
});

// --- Add one file to any number of playlists, from the library and video pages ---
const addToPlaylistOverlay = document.getElementById('addToPlaylistOverlay');
const addToPlaylistList = document.getElementById('addToPlaylistList');
const addToPlaylistNewName = document.getElementById('addToPlaylistNewName');
let addToPlaylistTrack = '';

function renderAddToPlaylist() {
  addToPlaylistList.innerHTML = '';
  cachedPlaylists.forEach(pl => {
    addToPlaylistList.appendChild(
      checkRow(`🎶 ${pl.name} (${pl.tracks.length})`, pl.id, pl.tracks.includes(addToPlaylistTrack))
    );
  });
  addToPlaylistList.classList.toggle('hidden', cachedPlaylists.length === 0);
}

async function openAddToPlaylist(filename) {
  playUiSound('pop');
  addToPlaylistTrack = filename;
  document.getElementById('addToPlaylistFile').textContent = filename;
  addToPlaylistNewName.value = '';
  await loadPlaylists();
  renderAddToPlaylist();
  addToPlaylistOverlay.classList.remove('hidden');
}

addToPlaylistList.addEventListener('change', async (e) => {
  const pl = cachedPlaylists.find(p => p.id === e.target.value);
  if (!pl) return;
  if (e.target.checked) {
    await playlistRequest(`/${pl.id}/tracks`, 'POST', { tracks: [addToPlaylistTrack] });
  } else {
    await playlistRequest(`/${pl.id}/tracks`, 'PUT', { tracks: pl.tracks.filter(t => t !== addToPlaylistTrack) });
  }
  renderAddToPlaylist();
});
document.getElementById('btnAddToNewPlaylist').addEventListener('click', async () => {
  const name = addToPlaylistNewName.value.trim();
  if (!name) return;
  const data = await playlistRequest('', 'POST', { name });
  if (data) await playlistRequest(`/${data.playlist.id}/tracks`, 'POST', { tracks: [addToPlaylistTrack] });
  addToPlaylistNewName.value = '';
  renderAddToPlaylist();
});
document.getElementById('btnCloseAddToPlaylist').addEventListener('click', () => addToPlaylistOverlay.classList.add('hidden'));
addToPlaylistOverlay.addEventListener('click', (e) => {
  if (e.target === addToPlaylistOverlay) addToPlaylistOverlay.classList.add('hidden');
});

function renderPlaylists() {
  if (!playlistsListEl) return;
  playlistsListEl.innerHTML = '';
  if (cachedPlaylists.length === 0) {
    playlistsListEl.innerHTML = `<div class="empty-state"><p>${getT('empty_playlists', 'Create a playlist')}</p></div>`;
  } else {
    cachedPlaylists.forEach(pl => {
      const card = document.createElement('div');
      card.className = `playlist-row-card ${pl.id === activePlaylistId ? 'active' : ''}`;
      card.innerHTML = `
        <span class="playlist-row-name">🎶 ${escapeHtml(pl.name)}</span>
        <span class="playlist-row-count">${(pl.tracks || []).length}</span>
      `;
      card.addEventListener('click', () => {
        playUiSound('pop');
        activePlaylistId = pl.id;
        renderPlaylists();
      });
      playlistsListEl.appendChild(card);
    });
  }
  renderActivePlaylistTracks();
  renderTrackPicker();
}

function renderActivePlaylistTracks() {
  if (!playlistTracksList) return;
  const pl = cachedPlaylists.find(p => p.id === activePlaylistId);
  if (!pl) {
    if (activePlaylistTitle) activePlaylistTitle.textContent = getT('select_playlist_prompt', 'Select a Playlist');
    if (activePlaylistCount) activePlaylistCount.textContent = '0';
    playlistTracksList.innerHTML = `<div class="empty-state"><p>${getT('empty_playlist_tracks', 'Select a playlist or add files.')}</p></div>`;
    return;
  }

  if (activePlaylistTitle) activePlaylistTitle.textContent = `🎶 ${pl.name}`;
  const tracks = pl.tracks || [];
  if (activePlaylistCount) activePlaylistCount.textContent = String(tracks.length);

  playlistTracksList.innerHTML = '';
  if (tracks.length === 0) {
    playlistTracksList.innerHTML = `<div class="empty-state"><p>${getT('empty_playlist_tracks', 'No tracks in this playlist yet.')}</p></div>`;
    return;
  }

  tracks.forEach((fname, idx) => {
    const isVid = fname.toLowerCase().endsWith('.mp4');
    const row = document.createElement('div');
    row.className = 'library-item-card glass-card';
    row.innerHTML = `
      <div class="library-item-left">
        <span class="preview-index-tag">#${idx + 1}</span>
        <span class="file-type-icon ${isVid ? 'is-video' : ''}">${isVid ? '🎬' : '🎵'}</span>
        <div class="file-details">
          <span class="file-name" title="${escapeHtml(fname)}">${escapeHtml(fname)}</span>
        </div>
      </div>
      <div class="track-actions-cell">
        <button type="button" class="btn-mini-action btn-play-item">▶️</button>
        <button type="button" class="btn-mini-action btn-move-up" title="Up">⬆️</button>
        <button type="button" class="btn-mini-action btn-move-down" title="Down">⬇️</button>
        <button type="button" class="btn-mini-action btn-remove-pl" title="Remove">✕</button>
      </div>
    `;
    row.querySelector('.btn-play-item')?.addEventListener('click', () => {
      const active = cachedPlaylists.find(p => p.id === activePlaylistId);
      if (isVid) openVideoModal(fname);
      else playFromList(active ? active.tracks : [fname], fname);
    });
    row.querySelector('.btn-move-up')?.addEventListener('click', () => reorderActivePlaylist(idx, -1));
    row.querySelector('.btn-move-down')?.addEventListener('click', () => reorderActivePlaylist(idx, 1));
    row.querySelector('.btn-remove-pl')?.addEventListener('click', () => removeTrackFromActivePlaylist(idx));
    playlistTracksList.appendChild(row);
  });
}

async function saveActivePlaylistTracks(newTracks) {
  if (!activePlaylistId) return;
  await playlistRequest(`/${activePlaylistId}/tracks`, 'PUT', { tracks: newTracks });
}

async function reorderActivePlaylist(index, delta) {
  const pl = cachedPlaylists.find(p => p.id === activePlaylistId);
  if (!pl) return;
  const arr = [...(pl.tracks || [])];
  const target = index + delta;
  if (target < 0 || target >= arr.length) return;
  [arr[index], arr[target]] = [arr[target], arr[index]];
  playUiSound('pop');
  await saveActivePlaylistTracks(arr);
}

async function removeTrackFromActivePlaylist(index) {
  const pl = cachedPlaylists.find(p => p.id === activePlaylistId);
  if (!pl) return;
  const arr = [...(pl.tracks || [])];
  arr.splice(index, 1);
  playUiSound('pop');
  await saveActivePlaylistTracks(arr);
}

if (btnCreatePlaylist) {
  const createPlaylist = async () => {
    const name = newPlaylistNameInput.value.trim();
    if (!name) return;
    playUiSound('pop');
    const data = await playlistRequest('', 'POST', { name });
    if (!data) return;
    newPlaylistNameInput.value = '';
    activePlaylistId = data.playlist.id;
    renderPlaylists();
  };
  btnCreatePlaylist.addEventListener('click', createPlaylist);
  newPlaylistNameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') createPlaylist(); });
}

if (btnAddTrackToPlaylist) {
  btnAddTrackToPlaylist.addEventListener('click', async () => {
    if (!activePlaylistId || pickerChosen.size === 0) return;
    playUiSound('pop');
    // Library order, so the playlist does not depend on the order boxes were ticked in.
    const tracks = cachedLibraryFiles.map(f => f.name).filter(n => pickerChosen.has(n));
    await playlistRequest(`/${activePlaylistId}/tracks`, 'POST', { tracks });
  });
}

if (btnDeletePlaylist) {
  btnDeletePlaylist.addEventListener('click', async () => {
    if (!activePlaylistId) return;
    if (!confirm(currentLang === 'ar' ? 'حذف قائمة التشغيل المحددة؟' : 'Delete this playlist?')) return;
    await playlistRequest(`/${activePlaylistId}`, 'DELETE');
  });
}

const renamePlaylistInput = document.getElementById('renamePlaylistInput');
function endPlaylistRename(save) {
  if (renamePlaylistInput.classList.contains('hidden')) return;
  renamePlaylistInput.classList.add('hidden');
  activePlaylistTitle.classList.remove('hidden');
  const name = renamePlaylistInput.value.trim();
  const id = renamePlaylistInput.dataset.playlistId;
  const pl = cachedPlaylists.find(p => p.id === id);
  if (save && pl && name && name !== pl.name) playlistRequest(`/${id}`, 'PATCH', { name });
}
document.getElementById('btnRenamePlaylist').addEventListener('click', () => {
  const pl = cachedPlaylists.find(p => p.id === activePlaylistId);
  if (!pl) return;
  renamePlaylistInput.value = pl.name;
  renamePlaylistInput.dataset.playlistId = pl.id;
  activePlaylistTitle.classList.add('hidden');
  renamePlaylistInput.classList.remove('hidden');
  renamePlaylistInput.select();
});
renamePlaylistInput.addEventListener('blur', () => endPlaylistRename(true));
renamePlaylistInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') endPlaylistRename(true);
  if (e.key === 'Escape') endPlaylistRename(false);
});

function startPlaylistPlayback(shuffle = false) {
  const pl = cachedPlaylists.find(p => p.id === activePlaylistId);
  if (!pl || !pl.tracks || pl.tracks.length === 0) return;
  const audioTracks = pl.tracks.filter(t => !t.toLowerCase().endsWith('.mp4'));
  const list = audioTracks.length > 0 ? [...audioTracks] : [...pl.tracks];
  if (shuffle) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
  }
  playbackQueue = list;
  playbackQueueIdx = 0;
  playAudioTrack(playbackQueue[0]);
  showAppToast(`🎶 ${pl.name} (${playbackQueue.length})`, 2000);
}

if (globalAudioPlayer) {
  globalAudioPlayer.addEventListener('ended', () => stepQueue(1));
}

const btnPlayerPrev = document.getElementById('btnPlayerPrev');
const btnPlayerNext = document.getElementById('btnPlayerNext');

// Playing from any list makes that list the queue, so "next" follows what is on screen.
function playFromList(list, filename) {
  playbackQueue = list.filter(name => !name.toLowerCase().endsWith('.mp4'));
  playbackQueueIdx = playbackQueue.indexOf(filename);
  playAudioTrack(filename);
}

function stepQueue(delta) {
  const next = playbackQueue[playbackQueueIdx + delta];
  if (!next) return false;
  playbackQueueIdx += delta;
  playAudioTrack(next);
  return true;
}

function previousTrack() {
  if (globalAudioPlayer.currentTime > 3 || !stepQueue(-1)) globalAudioPlayer.currentTime = 0;
}

function updateQueueButtons() {
  btnPlayerNext.disabled = !playbackQueue[playbackQueueIdx + 1];
}

btnPlayerPrev.addEventListener('click', previousTrack);
btnPlayerNext.addEventListener('click', () => stepQueue(1));
if ('mediaSession' in navigator) {
  navigator.mediaSession.setActionHandler('previoustrack', previousTrack);
  navigator.mediaSession.setActionHandler('nexttrack', () => stepQueue(1));
}

if (btnPlayPlaylistAll) btnPlayPlaylistAll.addEventListener('click', () => startPlaylistPlayback(false));
if (btnShufflePlaylist) btnShufflePlaylist.addEventListener('click', () => startPlaylistPlayback(true));
if (btnExportPlaylistM3U) {
  btnExportPlaylistM3U.addEventListener('click', async () => {
    if (!activePlaylistId) return;
    const res = await fetch(`/api/playlists/${activePlaylistId}/export-m3u?folder=${encodeURIComponent(topFolderLabel.title || '')}`, { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      playUiSound('success');
      triggerConfetti();
      alert(`📜 ${data.file}`);
    }
  });
}
if (btnDownloadPlaylistZip) {
  btnDownloadPlaylistZip.addEventListener('click', () => {
    if (!activePlaylistId) return;
    window.location.href = `/api/playlists/${activePlaylistId}/download-zip?folder=${encodeURIComponent(topFolderLabel.title || '')}`;
  });
}
if (btnSyncPlaylistCarUsb) {
  btnSyncPlaylistCarUsb.addEventListener('click', () => {
    if (!activePlaylistId) return;
    saveUsbSettings({ sources: [activePlaylistId] });
    renderUsbSources();
    switchView('sync');
    setTimeout(() => document.getElementById('carUsbSyncCard')?.scrollIntoView({ behavior: 'smooth' }), 150);
  });
}

// ==========================================================================
// CAR USB FLASH DRIVE SYNC CONTROLLER
// ==========================================================================
const usbDriveSelect = document.getElementById('usbDriveSelect');
const btnRefreshUsbDrives = document.getElementById('btnRefreshUsbDrives');
const btnBrowseUsbDrive = document.getElementById('btnBrowseUsbDrive');
const usbTargetFolderName = document.getElementById('usbTargetFolderName');
const usbIncludeAudio = document.getElementById('usbIncludeAudio');
const usbIncludeVideos = document.getElementById('usbIncludeVideos');
const usbCreateM3u = document.getElementById('usbCreateM3u');
const usbPreserveOrder = document.getElementById('usbPreserveOrder');
const btnSyncToCarUsb = document.getElementById('btnSyncToCarUsb');
const usbSyncFeedback = document.getElementById('usbSyncFeedback');
const usbSourceList = document.getElementById('usbSourceList');
const usbMirror = document.getElementById('usbMirror');
const btnCancelUsbSync = document.getElementById('btnCancelUsbSync');
const usbSyncProgress = document.getElementById('usbSyncProgress');
const usbProgressBar = document.getElementById('usbProgressBar');
const usbProgressText = document.getElementById('usbProgressText');
const USB_LIBRARY = '__library__';
let usbManualFolder = '';

// The chosen playlists and options are saved on the server (the desktop window does not keep
// localStorage between runs), so the next sync is one click.
let usbSettings = {};

function saveUsbSettings(changes) {
  usbSettings = { ...usbSettings, ...changes };
  saveConfigToServer({ usb_sync: usbSettings });
}

function selectedUsbSources() {
  return [...usbSourceList.querySelectorAll('input:checked')].map(b => b.value);
}

function renderUsbSources() {
  const chosen = new Set(usbSettings.sources || cachedPlaylists.map(p => p.id));
  usbSourceList.innerHTML = '';
  cachedPlaylists.forEach(pl => {
    usbSourceList.appendChild(checkRow(`🎶 ${pl.name} (${pl.tracks.length})`, pl.id, chosen.has(pl.id)));
  });
  usbSourceList.appendChild(checkRow(getT('car_usb_all_library'), USB_LIBRARY, chosen.has(USB_LIBRARY)));
}

usbSourceList.addEventListener('change', () => saveUsbSettings({ sources: selectedUsbSources() }));

const usbOptionInputs = {
  mirror: usbMirror, audio: usbIncludeAudio, videos: usbIncludeVideos, m3u: usbCreateM3u, order: usbPreserveOrder
};
Object.entries(usbOptionInputs).forEach(([key, box]) => {
  box.addEventListener('change', () => saveUsbSettings({ [key]: box.checked }));
});
usbTargetFolderName.addEventListener('change', () => saveUsbSettings({ folder: usbTargetFolderName.value.trim() }));

function applyUsbSettings(saved) {
  usbSettings = saved;
  Object.entries(usbOptionInputs).forEach(([key, box]) => {
    if (typeof saved[key] === 'boolean') box.checked = saved[key];
  });
  if (saved.folder) usbTargetFolderName.value = saved.folder;
  renderUsbSources();
}

async function refreshUsbDrives() {
  if (!usbDriveSelect) return;
  try {
    const res = await fetch('/api/sync/usb-drives');
    const data = await res.json();
    const drives = data.drives || [];
    const prev = usbDriveSelect.value;
    usbDriveSelect.innerHTML = '';
    if (usbManualFolder) {
      const opt = document.createElement('option');
      opt.value = usbManualFolder;
      opt.textContent = `📂 ${usbManualFolder}`;
      usbDriveSelect.appendChild(opt);
    }
    if (drives.length === 0 && !usbManualFolder) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = currentLang === 'ar'
        ? '⚠️ لم يتم العثور على فلاشة USB (أدخل الفلاشة أو اختر مجلداً يدوياً)'
        : '⚠️ No USB Flash Drive detected (insert drive or choose folder)';
      usbDriveSelect.appendChild(opt);
    } else {
      drives.forEach(d => {
        const opt = document.createElement('option');
        opt.value = d.path;
        opt.textContent = `💾 ${d.letter} — ${d.name} (${d.free_gb} GB free • ${d.filesystem})`;
        usbDriveSelect.appendChild(opt);
      });
    }
    if (prev && [...usbDriveSelect.options].some(o => o.value === prev)) usbDriveSelect.value = prev;
  } catch (e) {}
}

if (btnRefreshUsbDrives) {
  btnRefreshUsbDrives.addEventListener('click', () => {
    playUiSound('pop');
    refreshUsbDrives();
  });
}

if (btnBrowseUsbDrive) {
  btnBrowseUsbDrive.addEventListener('click', async () => {
    playUiSound('pop');
    try {
      const res = await fetch('/api/select-folder?save=false', { method: 'POST' });
      const data = await res.json();
      if (data.folder && usbDriveSelect) {
        usbManualFolder = data.folder;
        await refreshUsbDrives();
        usbDriveSelect.value = data.folder;
      }
    } catch (e) {}
  });
}

const toMb = (bytes) => (bytes / 1048576).toFixed(1);

function showUsbFeedback(text, isError = false) {
  usbSyncFeedback.className = `sync-feedback-box usb-feedback${isError ? ' error' : ''}`;
  usbSyncFeedback.textContent = text;
}

function shortList(names, max = 5) {
  const shown = names.slice(0, max).join(currentLang === 'ar' ? '، ' : ', ');
  return names.length > max ? `${shown} ${fmt('usb_and_more', { n: names.length - max })}` : shown;
}

function setUsbSyncBusy(busy) {
  btnSyncToCarUsb.disabled = busy;
  btnCancelUsbSync.classList.toggle('hidden', !busy);
  btnCancelUsbSync.disabled = false;
  usbSyncProgress.classList.toggle('hidden', !busy);
}

function describeUsbResult(r) {
  const lines = [fmt(r.cancelled ? 'usb_cancelled' : 'usb_done', { ...r, mb: toMb(r.copied_bytes) })];
  if (r.failed.length) {
    lines.push(fmt('usb_failed_files', { n: r.failed.length, names: shortList(r.failed.map(f => `${f.name} (${f.error})`)) }));
  }
  if (r.missing.length) lines.push(fmt('usb_missing_files', { n: r.missing.length, names: shortList(r.missing) }));
  if (r.orphans.length) lines.push(fmt('usb_orphans', { names: shortList(r.orphans) }));
  return lines.join('\n');
}

async function followUsbSync() {
  setUsbSyncBusy(true);
  try {
    for (;;) {
      const job = await (await fetch('/api/sync/usb-drive/status')).json();
      if (job.state === 'running') {
        usbProgressBar.value = job.total_bytes ? job.done_bytes / job.total_bytes : 0;
        usbProgressText.textContent = job.total_files
          ? fmt('usb_copying', {
              done: Math.min(job.done_files + 1, job.total_files), total: job.total_files,
              mb: toMb(job.done_bytes), total_mb: toMb(job.total_bytes), file: job.current
            })
          : getT('usb_checking');
        await new Promise(resolve => setTimeout(resolve, 400));
        continue;
      }
      if (job.state === 'error') throw new Error(job.message);
      if (job.result) {
        const clean = job.state === 'done' && job.result.failed.length === 0;
        showUsbFeedback(describeUsbResult(job.result), job.result.failed.length > 0);
        if (clean) {
          playUiSound('success');
          triggerConfetti();
        }
      }
      return;
    }
  } catch (e) {
    playUiSound('error');
    showUsbFeedback(`⚠️ ${e.message}`, true);
  } finally {
    setUsbSyncBusy(false);
    refreshUsbDrives();
  }
}

async function postUsbSync(path, body) {
  const res = await fetch(`/api/sync/usb-drive${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.detail || 'USB sync failed');
  return data;
}

function confirmUsbDeletes(plan) {
  if (plan.delete === 0) return true;
  const names = plan.delete_names.slice(0, 10).map(n => `• ${n}`);
  if (plan.delete > 10) names.push(fmt('usb_and_more', { n: plan.delete - 10 }));
  return confirm([fmt('usb_confirm_delete', { n: plan.delete }), ...names, '', getT('usb_confirm_continue')].join('\n'));
}

if (btnSyncToCarUsb) {
  btnSyncToCarUsb.addEventListener('click', async () => {
    const sources = selectedUsbSources();
    if (!usbDriveSelect.value) return showUsbFeedback(`⚠️ ${getT('usb_pick_drive')}`, true);
    if (sources.length === 0) return showUsbFeedback(`⚠️ ${getT('usb_pick_source')}`, true);

    playUiSound('pop');
    usbSyncFeedback.classList.add('hidden');
    btnSyncToCarUsb.disabled = true;
    const request = {
      drive_path: usbDriveSelect.value,
      folder_name: usbTargetFolderName.value.trim() || 'Mazekty',
      include_library: sources.includes(USB_LIBRARY),
      playlist_ids: sources.filter(id => id !== USB_LIBRARY),
      include_audio: usbIncludeAudio.checked,
      include_videos: usbIncludeVideos.checked,
      create_m3u: usbCreateM3u.checked,
      preserve_order: usbPreserveOrder.checked,
      mirror: usbMirror.checked,
      folder: topFolderLabel.title || null
    };
    try {
      const plan = await postUsbSync('/plan', request);
      if (!plan.fits) {
        throw new Error(fmt('usb_no_space', { need: toMb(plan.copy_bytes), free: toMb(plan.free_bytes + plan.delete_bytes) }));
      }
      if (!confirmUsbDeletes(plan)) return;
      await postUsbSync('', { ...request, confirm_deletes: plan.delete > 0 });
      await followUsbSync();
    } catch (e) {
      playUiSound('error');
      showUsbFeedback(`⚠️ ${e.message}`, true);
    } finally {
      btnSyncToCarUsb.disabled = false;
    }
  });

  btnCancelUsbSync.addEventListener('click', () => {
    btnCancelUsbSync.disabled = true;
    fetch('/api/sync/usb-drive/cancel', { method: 'POST' });
  });
}

// ==========================================================================
// DIALOG, FILE ACTIONS AND PRO SERIAL
// ==========================================================================

// FastAPI sends a list as "detail" when a field is wrong; only show texts meant for people.
function errorText(data) {
  return data && typeof data.detail === 'string' ? data.detail : getT('tool_failed');
}

// Shows a small form. submit(value) runs on OK; if it throws, the message stays in the dialog.
function askDialog({ title, text, value = null, multiline = false, okLabel, submit }) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <form class="modal-dialog glass-card" role="dialog" aria-modal="true" aria-labelledby="askDialogTitle">
      <div class="modal-header"><h3 class="modal-title" id="askDialogTitle"></h3></div>
      <p class="card-subtitle" dir="auto"></p>
      ${value === null ? '' : multiline
        ? '<textarea class="text-control ask-field mt-3" rows="4" dir="ltr" spellcheck="false"></textarea>'
        : '<input type="text" class="text-control ask-field mt-3" dir="auto" spellcheck="false" />'}
      <p class="ask-error hidden" role="alert"></p>
      <div class="modal-footer">
        <button type="button" class="tool-btn ask-cancel"></button>
        <button type="submit" class="tool-btn highlight"></button>
      </div>
    </form>`;
  const find = sel => overlay.querySelector(sel);
  const field = find('.ask-field');
  const ok = find('[type=submit]');
  const error = find('.ask-error');
  const previousFocus = document.activeElement;
  const close = () => {
    overlay.remove();
    previousFocus?.focus?.();
  };

  find('.modal-title').textContent = title;
  find('.card-subtitle').textContent = text;
  find('.ask-cancel').textContent = getT('btn_cancel');
  ok.textContent = okLabel;
  if (field) {
    field.value = value;
    field.setAttribute('aria-label', title);
  }
  find('.ask-cancel').addEventListener('click', close);
  overlay.addEventListener('mousedown', e => { if (e.target === overlay) close(); });
  overlay.addEventListener('keydown', e => {
    e.stopPropagation(); // Keeps the player shortcuts out of the dialog.
    if (e.key === 'Escape') close();
  });
  find('form').addEventListener('submit', async e => {
    e.preventDefault();
    ok.disabled = true;
    error.classList.add('hidden');
    try {
      await submit(field ? field.value : null);
      close();
    } catch (err) {
      error.textContent = err.message || getT('tool_failed');
      error.classList.remove('hidden');
    } finally {
      ok.disabled = false;
    }
  });
  document.body.appendChild(overlay);
  (field || ok).focus();
  if (field) field.select();
}

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(errorText(data));
  return data;
}

// Windows cannot rename or delete a file while the player holds it.
function releaseFile(filename) {
  const playing = cachedLibraryFiles.find(f => f.name === currentlyPlayingFile);
  if (currentlyPlayingFile !== filename && !(playing && playing.parent === filename)) return;
  globalAudioPlayer.pause();
  globalAudioPlayer.removeAttribute('src');
  globalAudioPlayer.load();
  playerWidget.classList.add('hidden');
  currentlyPlayingFile = null;
}

function renameLibraryFile(filename) {
  askDialog({
    title: getT('btn_rename'),
    text: getT('rename_desc'),
    value: filename.replace(/\.[^.]+$/, ''),
    okLabel: getT('btn_rename'),
    submit: async (name) => {
      releaseFile(filename);
      const data = await postJson('/api/library/rename', {
        filename, new_name: name, folder: topFolderLabel.title || null
      });
      playbackQueue = playbackQueue.map(t => data.renamed[t] || t);
      if (openVersions.delete(filename)) openVersions.add(data.filename);
      await Promise.all([fetchLibrary(), loadPlaylists()]);
    }
  });
}

function deleteLibraryFile(filename) {
  askDialog({
    title: getT('btn_delete'),
    text: fmt('delete_desc', { name: filename }),
    okLabel: getT('btn_delete'),
    submit: async () => {
      releaseFile(filename);
      await postJson('/api/library/delete', { filename, folder: topFolderLabel.title || null });
      const at = playbackQueue.indexOf(filename);
      if (at >= 0) {
        playbackQueue.splice(at, 1);
        if (at <= playbackQueueIdx) playbackQueueIdx -= 1;
        updateQueueButtons();
      }
      showAppToast(getT('delete_done'));
      await Promise.all([fetchLibrary(), loadPlaylists()]);
    }
  });
}

function renderLicense() {
  document.body.classList.toggle('is-pro', isPro === true);
  const status = document.getElementById('licenseStatus');
  status.textContent = isPro ? fmt('license_active', { id: licenseId }) : getT('license_inactive');
  status.classList.toggle('is-off', !isPro);
  document.getElementById('btnEnterSerial').classList.toggle('hidden', isPro === true);
}

function setProState(active, id) {
  isPro = active;
  licenseId = id;
  renderLicense();
}

function openLicenseDialog(text, then) {
  askDialog({
    title: getT('license_dialog_title'),
    text,
    value: '',
    multiline: true,
    okLabel: getT('btn_activate'),
    submit: async (serial) => {
      const data = await postJson('/api/license/activate', { serial });
      setProState(data.is_pro, data.license_id);
      playUiSound('success');
      showAppToast(getT('license_done'));
      if (then) then();
    }
  });
}

// Returns true when Pro is on. Otherwise asks for the serial, then runs "then".
function requirePro(then) {
  if (isPro !== false) return true;
  openLicenseDialog(getT('license_needed'), then);
  return false;
}

document.getElementById('btnEnterSerial').addEventListener('click', () => openLicenseDialog(getT('license_dialog_desc')));

// Runs last: these render every view, so all the elements above must be initialized first.
setLanguage(localStorage.getItem('mazekty_lang') || 'ar');
fetchLibrary();
loadPlaylists();
