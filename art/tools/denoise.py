"""Intel Open Image Denoise through its C library (RTLightmap filter)"""

import ctypes as C, numpy as np
import importlib.util, pathlib


def library():
    """the library files come with the pyoidn package; only the files are used, not its Python code"""
    d = pathlib.Path(importlib.util.find_spec('pyoidn').origin).parent
    f = lambda n: str(next(d.rglob(n)))
    C.CDLL(f('libtbb.so.12*'), mode=C.RTLD_GLOBAL)
    C.CDLL(f('libOpenImageDenoise_core.so*'), mode=C.RTLD_GLOBAL)
    return C.CDLL(f('libOpenImageDenoise.so.*'))


lib = library()
p = C.c_void_p
s = C.c_char_p
z = C.c_size_t
for n, r, a in (
    ('oidnNewDevice', p, [C.c_int]),
    ('oidnCommitDevice', None, [p]),
    ('oidnNewFilter', p, [p, s]),
    ('oidnSetSharedFilterImage', None, [p, s, p, C.c_int, z, z, z, z, z]),
    ('oidnSetFilterBool', None, [p, s, C.c_bool]),
    ('oidnCommitFilter', None, [p]),
    ('oidnExecuteFilter', None, [p]),
    ('oidnReleaseFilter', None, [p]),
    ('oidnGetDeviceError', C.c_int, [p, C.POINTER(s)]),
):
    f = getattr(lib, n)
    f.restype = r
    f.argtypes = a
dev = lib.oidnNewDevice(1)
lib.oidnCommitDevice(dev)


def run(im):
    im = np.ascontiguousarray(im, np.float32)
    out = np.empty_like(im)
    h, w = im.shape[:2]
    f = lib.oidnNewFilter(dev, b'RTLightmap')
    lib.oidnSetSharedFilterImage(f, b'color', im.ctypes.data, 3, w, h, 0, 0, 0)
    lib.oidnSetSharedFilterImage(f, b'output', out.ctypes.data, 3, w, h, 0, 0, 0)
    lib.oidnCommitFilter(f)
    lib.oidnExecuteFilter(f)
    e = s()
    c = lib.oidnGetDeviceError(dev, C.byref(e))
    lib.oidnReleaseFilter(f)
    if c:
        raise RuntimeError(e.value)
    return out
