import os
from PIL import Image

assets_dir = os.path.expanduser("~/gelut/assets")
source_path = os.path.join(assets_dir, "icon_aplikasi.webp")

img = Image.open(source_path).convert("RGBA")

img.resize((1024, 1024), Image.Resampling.LANCZOS).save(
    os.path.join(assets_dir, "icon-1024.png"), "PNG"
)
img.resize((512, 512), Image.Resampling.LANCZOS).save(
    os.path.join(assets_dir, "icon-512.png"), "PNG"
)
img.resize((192, 192), Image.Resampling.LANCZOS).save(
    os.path.join(assets_dir, "icon-192.png"), "PNG"
)

print("Berhasil membuat icon-1024.png, icon-512.png, dan icon-192.png!")
