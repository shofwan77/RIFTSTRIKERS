"""Bikin semua MP3 dialog. Jalankan di folder game (sebelah index.html):
     pip install edge-tts
     python buat_suara.py
File yang sudah ada dilewati. Hapus file-nya kalau mau dibuat ulang."""
import asyncio, pathlib, re
import edge_tts

ROOT = pathlib.Path(__file__).parent
OUT = ROOT / "assets" / "voices" / "dialog"

# karakter: (suara, kecepatan %, nada Hz)  <- ubah di sini kalau kurang pas
CAST = {
    "narator":    ("id-ID-ArdiNeural",                 -14, -12),
    "ch06":       ("en-US-AndrewMultilingualNeural",    +8,  +8),   # semangat
    "ch24":       ("en-US-BrianMultilingualNeural",     -4,  -8),   # jalanan, santai
    "ch25":       ("ko-KR-HyunsuMultilingualNeural",   +16, +18),   # jahil
    "kachujin":   ("id-ID-ArdiNeural",                 -10,  -4),   # bijak
    "eve":        ("en-US-AvaMultilingualNeural",       -6,  -4),   # dingin
    "maria":      ("id-ID-GadisNeural",                 -6,  -6),   # berwibawa
    "nightshade": ("it-IT-GiuseppeMultilingualNeural", -16, -20),   # pelan, misterius
    "medea":      ("fr-FR-VivienneMultilingualNeural", -12,  +4),   # anggun
    "ganfaul":    ("de-DE-FlorianMultilingualNeural",  -22, -22),   # tua
    "knight":     ("en-AU-WilliamMultilingualNeural",  -18, -28),   # berat, tegas
    "warrok":     ("en-US-AndrewMultilingualNeural",   -12, -34),   # buas, berat
    "mutant":     ("en-US-BrianMultilingualNeural",     +4, -30),   # liar
    "vampire":    ("fr-FR-RemyMultilingualNeural",     -14, -12),   # bangsawan
    "maw":        ("en-US-BrianMultilingualNeural",    -20, -42),   # raja iblis
}
# tambahan per jenis kalimat: (kecepatan %, nada Hz, volume %)
MOOD = {"intro": (0, 0, 0), "reply": (+10, +4, +15), "victory": (-4, +2, +8), "prolog": (0, 0, 0)}

def lines():
    src = (ROOT / "voice-dialogues.js").read_text(encoding="utf-8")
    head, rest = src.split("export const CHARACTERS", 1)
    for lang in ("en", "id"):
        block = re.search(lang + r": \[(.*?)\]", head, re.S).group(1)
        for i, text in enumerate(re.findall(r"'([^']*)'", block)):
            yield lang, "narator", "prolog", f"narator_{i}", text
    body = rest.split("export const VOICE_STYLE")[0]
    for row in re.finditer(r"^ (\w+):\{(.*)\},?$", body, re.M):
        who, data = row.groups()
        for lang, intro, reply, victory in re.findall(
                r'(en|id):\{intro:\[(.*?)\],reply:\[(.*?)\],victory:"(.*?)"\}', data):
            for kind, raw in (("intro", intro), ("reply", reply)):
                for i, text in enumerate(re.findall(r'"([^"]*)"', raw)):
                    yield lang, who, kind, f"{who}_{kind}{i}", text
            yield lang, who, "victory", f"{who}_victory", victory

async def main():
    failed = 0
    for lang, who, kind, name, text in lines():
        path = OUT / lang / f"{name}.mp3"
        if path.exists() and path.stat().st_size:
            continue
        path.parent.mkdir(parents=True, exist_ok=True)
        voice, rate, pitch = CAST[who]
        if who == "narator" and lang == "en":
            voice = "en-US-AndrewMultilingualNeural"
        r, p, v = MOOD[kind]
        # huruf besar semua kadang dieja per huruf
        spoken = text.capitalize() if text.isupper() else text
        tmp = path.with_suffix(".tmp")
        try:
            await edge_tts.Communicate(spoken, voice, rate=f"{rate + r:+d}%",
                                       pitch=f"{pitch + p:+d}Hz", volume=f"{v:+d}%").save(str(tmp))
            tmp.replace(path)
            print("ok   ", lang, name)
        except Exception as e:
            failed += 1
            tmp.unlink(missing_ok=True)
            print("GAGAL", lang, name, e)
    print("Selesai." if not failed else f"{failed} gagal, jalankan lagi.")

if __name__ == "__main__":
    asyncio.run(main())