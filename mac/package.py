"""Bundle the production site and a universal offline macOS application."""

from pathlib import Path
import base64
import plistlib
import re
import struct
import subprocess
import sys
import tempfile
from zipfile import ZipFile, ZIP_DEFLATED

dist = Path("dist")
icons = {
    16: "icp4",
    32: "icp5",
    64: "icp6",
    128: "ic07",
    256: "ic08",
    512: "ic09",
    1024: "ic10",
}


def inline():
    html = (dist / "index.html").read_text()
    css = next((dist / "assets").glob("index-*.css")).read_text()
    js = next((dist / "assets").glob("index-*.js")).read_text()

    def datauri(path, mime):
        return (
            "data:" + mime + ";base64," + base64.b64encode(path.read_bytes()).decode()
        )

    logo = datauri(dist / "mark.svg", "image/svg+xml")
    css = re.sub(
        r"/assets/[^)]+\.woff2?",
        lambda m: datauri(dist / m[0][1:], "font/" + m[0].split(".")[-1]),
        css,
    )
    js = js.replace("/mark.svg", logo)
    html = re.sub(r'<script type="module".*?</script>', "", html)
    html = re.sub(
        r'<link rel="stylesheet".*?>', lambda _: f"<style>{css}</style>", html
    )
    html = html.replace("/mark.svg", logo)
    html = html.replace(
        "</body>",
        '<script type="module">'
        + js.replace("</script", "<\\/script")
        + "</script></body>",
    )
    policy = "default-src 'none'; script-src 'unsafe-inline'; worker-src blob: data:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:"
    return html.replace(
        "<head>",
        f'<head><meta http-equiv="Content-Security-Policy" content="{policy}">',
    )


def icon(build):
    parts = bytearray()
    for size, name in icons.items():
        dest = build / f"icon-{size}.png"
        subprocess.run(
            [
                "inkscape",
                "public/mark.svg",
                f"--export-width={size}",
                f"--export-filename={dest}",
            ],
            check=True,
        )
        chunk = dest.read_bytes()
        parts += struct.pack(">4sI", name.encode(), len(chunk) + 8) + chunk
    return struct.pack(">4sI", b"icns", len(parts) + 8) + parts


def bundle(build):
    app = build / "Instrumental.app"
    contents = app / "Contents"
    resources = contents / "Resources"
    binary = contents / "MacOS" / "Instrumental"
    binary.parent.mkdir(parents=True)
    resources.mkdir(parents=True)
    cfg = dict(
        CFBundleName="Instrumental",
        CFBundleDisplayName="Instrumental",
        CFBundleIdentifier="app.instrumental.studio",
        CFBundleExecutable="Instrumental",
        CFBundlePackageType="APPL",
        CFBundleVersion="2",
        CFBundleShortVersionString="1.1.0",
        CFBundleIconFile="Instrumental.icns",
        LSMinimumSystemVersion="13.3",
        NSHighResolutionCapable=True,
        NSPrincipalClass="NSApplication",
    )
    (contents / "Info.plist").write_bytes(plistlib.dumps(cfg))
    (resources / "Instrumental.icns").write_bytes(icon(build))
    (resources / "Instrumental.html").write_text(inline())
    notices = []
    for name in [
        "@fontsource/anton",
        "@fontsource/space-mono",
        "@fontsource/bodoni-moda",
        "@fontsource-variable/inter",
        "@fontsource-variable/open-sans",
        "react",
        "react-dom",
        "scheduler",
        "idb-keyval",
        "lucide-react",
    ]:
        notice = next((Path("node_modules") / name).glob("LICEN*"))
        notices.extend([name, notice.read_text()])
    (resources / "Notices.txt").write_text("\n\n".join(notices))
    if sys.platform == "darwin":
        subprocess.run(
            [
                "xcrun",
                "clang",
                "-arch",
                "x86_64",
                "-arch",
                "arm64",
                "-mmacosx-version-min=13.3",
                "-fobjc-arc",
                "-fblocks",
                "-Os",
                "mac/Instrumental.m",
                "-framework",
                "Cocoa",
                "-framework",
                "WebKit",
                "-o",
                str(binary),
            ],
            check=True,
        )
        subprocess.run(["codesign", "--sign", "-", "--force", str(app)], check=True)
        subprocess.run(["codesign", "--verify", "--strict", str(app)], check=True)
    else:
        from cross import cross

        cross(build, binary)
        subprocess.run(["rcodesign", "sign", str(app)], check=True)
    with ZipFile(dist / "Instrumental-Mac.zip", "w", ZIP_DEFLATED) as z:
        for path in sorted(app.rglob("*")):
            if path.is_file():
                z.write(path, path.relative_to(build))
        z.write(resources / "Instrumental.html", "Instrumental Offline.html")
        z.write("mac/Read Me.txt", "Read Me.txt")


with tempfile.TemporaryDirectory() as tmp:
    bundle(Path(tmp).resolve())
