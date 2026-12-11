"""把用户生成的图标图片接入扩展：自动裁边、导出全部尺寸。"""
import sys
from pathlib import Path
from PIL import Image, ImageChops

ROOT = Path(__file__).resolve().parent.parent
ICON_DIR = ROOT / "icons"


def trim_borders(im):
    """裁掉四周纯色边（白边或透明边）。"""
    if im.mode != "RGBA":
        im = im.convert("RGBA")
    # 用左上角颜色作为背景色
    bg_color = im.getpixel((0, 0))
    bg = Image.new("RGBA", im.size, bg_color)
    diff = ImageChops.difference(im, bg)
    bbox = diff.getbbox()
    if bbox:
        im = im.crop(bbox)
    return im


def main():
    if len(sys.argv) < 2:
        print("用法: python tools/apply_icon.py <图片路径>")
        sys.exit(1)
    src = Path(sys.argv[1])
    if not src.exists():
        print(f"文件不存在: {src}")
        sys.exit(1)

    im = Image.open(src).convert("RGBA")
    im = trim_borders(im)

    # 居中放到正方形画布
    side = max(im.size)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(im, ((side - im.width) // 2, (side - im.height) // 2), im)

    for size in (16, 32, 48, 128, 300):
        canvas.resize((size, size), Image.Resampling.LANCZOS).save(ICON_DIR / f"brand-{size}.png")
        print(f"✓ brand-{size}.png")

    print("\n完成。请在扩展管理页点“重新加载”查看新图标。")


if __name__ == "__main__":
    main()
