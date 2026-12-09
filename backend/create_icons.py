import os
from PIL import Image, ImageDraw, ImageFont
import math

os.makedirs("backend/static/icons", exist_ok=True)


def create_nova_icon(size: int, is_maskable: bool = False) -> Image.Image:
    # 32-bit RGBA image
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Safe margin for maskable icon vs standard icon
    margin = int(size * 0.1) if is_maskable else int(size * 0.04)
    cx, cy = size / 2, size / 2
    radius = (size / 2) - margin

    # Draw gradient-like background circle
    # Layered concentric glowing circles
    for r in range(int(radius), 0, -2):
        ratio = r / radius
        # Interpolate between deep dark purple (#0b0f19) to dark blue (#131c31)
        red = int(11 * (1 - ratio) + 20 * ratio)
        green = int(15 * (1 - ratio) + 28 * ratio)
        blue = int(25 * (1 - ratio) + 55 * ratio)
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(red, green, blue, 255))

    # Outer neon glowing ring (cyan to violet)
    ring_thickness = max(2, int(size * 0.035))
    ring_radius = radius - ring_thickness
    for angle in range(360):
        rad = math.radians(angle)
        t = angle / 360.0
        # Color transition from cyan (0, 245, 255) to purple (168, 85, 247) to indigo
        r_col = int(20 + 200 * math.sin(t * math.pi))
        g_col = int(180 * math.cos(t * math.pi * 0.8) ** 2 + 50)
        b_col = 255
        x = cx + ring_radius * math.cos(rad)
        y = cy + ring_radius * math.sin(rad)
        draw.ellipse([x - ring_thickness, y - ring_thickness, x + ring_thickness, y + ring_thickness], fill=(r_col, g_col, b_col, 200))

    # Center NOVA Spark / Star symbol
    spark_len = int(radius * 0.55)
    spark_thick = max(3, int(size * 0.045))

    # Draw 4-point glowing star
    star_points = [
        (cx, cy - spark_len),
        (cx + spark_thick * 1.5, cy - spark_thick * 1.5),
        (cx + spark_len, cy),
        (cx + spark_thick * 1.5, cy + spark_thick * 1.5),
        (cx, cy + spark_len),
        (cx - spark_thick * 1.5, cy + spark_thick * 1.5),
        (cx - spark_len, cy),
        (cx - spark_thick * 1.5, cy - spark_thick * 1.5),
    ]
    draw.polygon(star_points, fill=(0, 240, 255, 240))

    # Inner bright core
    core_r = int(spark_thick * 1.8)
    draw.ellipse([cx - core_r, cy - core_r, cx + core_r, cy + core_r], fill=(255, 255, 255, 255))

    return img


# Generate standard icons
icon_192 = create_nova_icon(192)
icon_192.save("backend/static/icons/icon-192.png", "PNG")

icon_512 = create_nova_icon(512)
icon_512.save("backend/static/icons/icon-512.png", "PNG")

icon_maskable = create_nova_icon(512, is_maskable=True)
icon_maskable.save("backend/static/icons/icon-maskable.png", "PNG")

favicon = create_nova_icon(64)
favicon.save("backend/static/icons/favicon.png", "PNG")

print("Generated all icons successfully!")
