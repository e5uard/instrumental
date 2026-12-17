"""Cross-link two Darwin slices. No copies of system libraries ship in the app."""

from pathlib import Path
import struct
import os
import subprocess


def cross(build, binary):
    os.environ["ZIG_GLOBAL_CACHE_DIR"] = str(build / "zig-cache")
    os.environ["ZIG_LOCAL_CACHE_DIR"] = str(build / "zig-local")
    targets = "[ x86_64-macos, arm64-macos ]"
    for name, version, classes, symbols in [
        ("AppKit", "C", "NSApplication NSMenu NSWindow NSOpenPanel NSSavePanel", ""),
        ("WebKit", "A", "WKWebView WKWebViewConfiguration", ""),
        ("Foundation", "C", "NSBundle NSString NSData", ""),
        ("CoreFoundation", "A", "", "___CFConstantStringClassReference"),
        (
            "objc",
            "",
            "NSObject",
            "_objc_msgSend _objc_retain _objc_release _objc_retainAutorelease _objc_retainAutoreleasedReturnValue _objc_storeStrong _objc_autoreleasePoolPush _objc_autoreleasePoolPop _objc_retainBlock _objc_retainAutoreleaseReturnValue _objc_autoreleaseReturnValue _objc_unsafeClaimAutoreleasedReturnValue _objc_alloc _objc_alloc_init _objc_opt_new _objc_opt_isKindOfClass _objc_opt_class __objc_empty_cache",
        ),
    ]:
        lib = (
            f"/System/Library/Frameworks/{name}.framework/Versions/{version}/{name}"
            if version
            else "/usr/lib/libobjc.A.dylib"
        )
        stub = f"--- !tapi-tbd\ntbd-version: 4\ntargets: {targets}\ninstall-name: '{lib}'\nexports:\n  - targets: {targets}\n"
        if classes:
            stub += "    objc-classes: [ " + ", ".join(classes.split()) + " ]\n"
        if symbols:
            stub += "    symbols: [ " + ", ".join(sorted(set(symbols.split()))) + " ]\n"
        (build / f"lib{name}.tbd").write_text(stub + "...\n")
    data = bytearray(16384)
    struct.pack_into(">II", data, 0, 0xCAFEBABE, 2)
    for i, arch in enumerate(("x86_64", "aarch64")):
        dest = build / arch
        subprocess.run(
            [
                "zig",
                "cc",
                "-target",
                arch + "-macos.13.0",
                "-DCROSS_LINK",
                "-fobjc-arc",
                "-fblocks",
                "-Os",
                "-Wl,-headerpad,0x800",
                "mac/Instrumental.m",
                "-L" + str(build),
                "-lAppKit",
                "-lWebKit",
                "-lFoundation",
                "-lCoreFoundation",
                "-lobjc",
                "-o",
                str(dest),
            ],
            check=True,
        )
        chunk = dest.read_bytes()
        cpu, sub = struct.unpack_from("<II", chunk, 4)
        data += bytes(-len(data) % 16384)
        struct.pack_into(
            ">IIIII", data, 8 + i * 20, cpu, sub, len(data), len(chunk), 14
        )
        data.extend(chunk)
    binary.write_bytes(data)
    binary.chmod(0o755)
