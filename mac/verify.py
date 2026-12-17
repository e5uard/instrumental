"""Verify the archive layout, sealed resources and ad hoc Mach-O code hashes."""

import hashlib
import plistlib
import struct
import sys
import zipfile


def sha(data):
    return hashlib.sha256(data).digest()


def verify_slice(data, info, resources):
    commands = struct.unpack_from("<I", data, 16)[0]
    offset = 32
    signature = None
    for _ in range(commands):
        cmd, size = struct.unpack_from("<II", data, offset)
        if cmd == 0x1D:
            start, length = struct.unpack_from("<II", data, offset + 8)
            signature = data[start : start + length]
        offset += size
    assert signature and signature[:4] == bytes.fromhex("fade0cc0")
    count = struct.unpack_from(">I", signature, 8)[0]
    slots = {}
    for i in range(count):
        slot, pos = struct.unpack_from(">II", signature, 12 + i * 8)
        length = struct.unpack_from(">I", signature, pos + 4)[0]
        slots[slot] = signature[pos : pos + length]
    directory = slots[0]
    assert directory[:4] == bytes.fromhex("fade0c02")
    flags, hashes, ident, special, pages, limit = struct.unpack_from(
        ">6I", directory, 12
    )
    assert flags & 2 and special >= 3 and limit == start
    assert directory[ident:].split(b"\0")[0] == b"app.instrumental.studio"
    assert directory[36:38] == bytes([32, 2])
    page_size = 1 << directory[39]
    expected = [sha(resources), sha(slots[2]), sha(info)]
    expected += [
        sha(data[i : min(limit, i + page_size)]) for i in range(0, limit, page_size)
    ]
    assert len(expected) == pages + 3
    assert directory[hashes - 96 : hashes + 32 * pages] == b"".join(expected)


def check(path):
    with zipfile.ZipFile(path) as archive:
        assert archive.testzip() is None
        root = "Instrumental.app/Contents/"
        executable = root + "MacOS/Instrumental"
        assert archive.getinfo(executable).external_attr >> 16 & 0o111
        data = archive.read(executable)
        info = archive.read(root + "Info.plist")
        resources = archive.read(root + "_CodeSignature/CodeResources")
        assert plistlib.loads(info)["CFBundleExecutable"] == "Instrumental"
        for name, fields in plistlib.loads(resources)["files2"].items():
            assert fields["hash2"] == sha(archive.read(root + name))
        assert archive.read(root + "Resources/Instrumental.html") == archive.read(
            "Instrumental Offline.html"
        )
        assert struct.unpack_from(">II", data) == (0xCAFEBABE, 2)
        archs = set()
        for i in range(2):
            cpu, _, pos, size, align = struct.unpack_from(">5I", data, 8 + i * 20)
            assert pos % (1 << align) == 0
            assert struct.unpack_from("<II", data, pos) == (0xFEEDFACF, cpu)
            archs.add(cpu)
            verify_slice(data[pos : pos + size], info, resources)
        assert archs == {0x1000007, 0x100000C}
        print(
            "Universal Mach-O, ad hoc page hashes, sealed resources and ZIP integrity verified."
        )


if __name__ == "__main__":
    check(sys.argv[1])
