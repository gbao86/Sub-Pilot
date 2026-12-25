# Subtitle Fonts

Place Vietnamese-compatible Unicode `.ttf` font files here, for example:
- `BeVietnamPro-Bold.ttf`
- `BeVietnamPro-SemiBold.ttf`
- `Montserrat-Bold.ttf`

When deployed on Modal or Docker, this directory is copied into `/usr/share/fonts/custom` and registered via `fc-cache -f -v`.
On local runs, `editor.py` passes `fontsdir` to FFmpeg's `ass` filter when font files are present in this folder.
