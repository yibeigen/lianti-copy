"""从 icons/icon.svg 生成浏览器扩展所需的 PNG 图标。"""
from pathlib import Path
from PIL import Image, ImageDraw
import io
import math

ROOT = Path(__file__).resolve().parent.parent
ICON_DIR = ROOT / "icons"


def hex_rgba(value):
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


def mix(a, b, t):
    return tuple(round(a[i] * (1 - t) + b[i] * t) for i in range(4))


def draw_icon(size):
    scale = size / 128
    im = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    blue_a, blue_b = hex_rgba("3568ff"), hex_rgba("5146d9")
    for y in range(size):
        for x in range(size):
            im.putpixel((x, y), mix(blue_a, blue_b, (x + y) / (2 * max(1, size - 1))))
    mask = Image.new("L", (size, size), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle((4*scale, 4*scale, 124*scale, 124*scale), radius=29*scale, fill=255)
    im.putalpha(mask)
    d = ImageDraw.Draw(im)
    d.line((21*scale, 21*scale, 61*scale, 21*scale), fill=(255,255,255,33), width=max(1,round(4*scale)))

    # 链接：在同一坐标系绘制后旋转，粗线条保证小尺寸辨识度。
    layer = Image.new("RGBA", (size, size), (0,0,0,0))
    ld = ImageDraw.Draw(layer)
    w = max(2, round(9*scale))
    r = 17*scale
    # 左半环与右半环
    ld.arc((21*scale,50*scale,55*scale,84*scale), 90, 270, fill="white", width=w)
    ld.arc((52*scale,50*scale,86*scale,84*scale), -90, 90, fill="white", width=w)
    ld.line((44*scale,67*scale,64*scale,67*scale), fill="white", width=w)
    layer = layer.rotate(42, resample=Image.Resampling.BICUBIC, center=(58*scale,58*scale))
    im.alpha_composite(layer, (round(1*scale), round(-3*scale)))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((69*scale,69*scale,112*scale,112*scale), radius=11*scale, fill=(36,58,155,64))
    d.rounded_rectangle((66*scale,65*scale,109*scale,108*scale), radius=11*scale, fill="white")
    d.rounded_rectangle((75*scale,75*scale,100*scale,99*scale), radius=5*scale, fill="#3157dc")
    sw=max(1,round(3*scale))
    for yy, length in [(82,13),(88,13),(94,8)]:
        d.line((81*scale,yy*scale,(81+length)*scale,yy*scale),fill="white",width=sw)
    return im


def main():
    for size in (16, 32, 48, 128, 300):
        # 先以 4 倍尺寸绘制再缩小，减少小图标的锯齿。
        large = draw_icon(size * 4)
        large.resize((size,size), Image.Resampling.LANCZOS).save(ICON_DIR / f"brand-{size}.png")
    draw_icon(1024).save(ICON_DIR / "brand-preview.png")
    print("已生成 brand-16/32/48/128/300.png 与 brand-preview.png")


if __name__ == "__main__":
    main()
