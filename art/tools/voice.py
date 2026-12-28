"""The narrator's recordings: from one long recording to public/voice.

  python voice.py cut <recording> <folder>       every sentence becomes a clean file: 01.wav, 02.wav ...
  python voice.py cut <recording> <folder> 0.14-1.59 1.84-2.94       the same, when you know where they are (in seconds)
  python voice.py use <folder> save=1,2 close=4  those become the lines of the game, the other lines stay as they are

cut: the hum and the hiss are taken out, silence is where one sentence ends, and all of them are made equally loud.
The names of the moments are in LINES in public/js/voice.js. Needs ffmpeg, numpy and scipy."""
import json, os, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfiltfilt, stft, istft

SR = 44100
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/voice')
GAP, SHORTEST = 0.45, 0.25          # s of silence between two sentences, and what is too short to be one
LOUD, PEAK = 0.17, 0.89             # how loud a sentence is on average, and at most


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def write(path, x, *how):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', *how, path],
                   input=x.astype(np.float32).tobytes(), check=True)


def level(x, win=0.02):
    n = int(SR * win)
    return np.sqrt(np.add.reduceat(x * x, np.arange(0, len(x), n)) / n + 1e-14), n


def quiet(x):
    """What is always there, also between the sentences, is noise: take that much out of every frequency."""
    x = sosfiltfilt(butter(3, 80, 'high', fs=SR, output='sos'), x)
    _, _, Z = stft(x, SR, nperseg=2048, noverlap=1536)
    mag = np.abs(Z)
    power = mag.sum(0)
    floor = np.median(mag[:, power <= np.quantile(power, 0.15)], axis=1, keepdims=True)
    gain = np.clip(1 - (1.8 * floor / np.maximum(mag, 1e-12)) ** 2, 0.06, 1)
    gain = (gain + np.roll(gain, 1, 1) + np.roll(gain, -1, 1)) / 3       # no sudden jumps, they sound like water
    return istft(Z * gain, SR, nperseg=2048, noverlap=1536)[1][:len(x)]


def sentences(x):
    e, n = level(x)
    db = 20 * np.log10(e)
    top, low = np.quantile(db, 0.97), np.quantile(db, 0.1)
    on = np.flatnonzero(db > max(top - 32, low + 0.3 * (top - low)))
    if not len(on):
        return []
    breaks = np.flatnonzero(np.diff(on) * n > GAP * SR)
    starts, ends = np.r_[on[0], on[breaks + 1]], np.r_[on[breaks], on[-1]]
    return [(max(0, int(a * n - 0.03 * SR)), min(len(x), int((b + 1) * n + 0.09 * SR)))
            for a, b in zip(starts, ends) if (b - a) * n > SHORTEST * SR]


def finish(x):
    """Equally loud, with the loudest moments pressed a little so that it is heard over the game."""
    e, _ = level(x)
    x = x * LOUD / np.sqrt(np.mean(e[e > e.max() * 0.1] ** 2))
    knee = 0.45
    big = np.abs(x) > knee
    x[big] = np.sign(x[big]) * (knee + (PEAK - knee) * np.tanh((np.abs(x[big]) - knee) / (PEAK - knee)))
    a, b = int(0.008 * SR), int(0.07 * SR)
    x[:a] *= np.linspace(0, 1, a)
    x[-b:] *= np.linspace(1, 0, b)
    return x


def cut(src, folder, *times):
    os.makedirs(folder, exist_ok=True)
    x = quiet(read(src))
    known = [[float(t) for t in time.split('-')] for time in times]
    pieces = [(max(0, int((a - 0.03) * SR)), int((b + 0.09) * SR)) for a, b in known] or sentences(x)
    for i, (a, b) in enumerate(pieces, 1):
        write(f'{folder}/{i:02d}.wav', finish(x[a:b].copy()))
        print(f'{i:02d}  {a / SR:6.2f} s, {(b - a) / SR:.2f} s long')


def use(folder, picks):
    os.makedirs(OUT, exist_ok=True)
    index = os.path.join(OUT, 'lines.json')
    lines = json.load(open(index)) if os.path.exists(index) else {}
    for pick in picks:
        kind, takes = pick.split('=')
        for old in lines.get(kind, []):
            os.remove(os.path.join(OUT, old))
        lines[kind] = []
        for i, take in enumerate(takes.split(','), 1):
            name = f'{kind}-{i}.mp3'
            write(os.path.join(OUT, name), read(f'{folder}/{int(take):02d}.wav'), '-b:a', '96k')
            lines[kind].append(name)
    json.dump(lines, open(index, 'w'), indent=1)


if __name__ == '__main__':
    if len(sys.argv) > 3 and sys.argv[1] == 'cut':
        cut(*sys.argv[2:])
    elif len(sys.argv) > 3 and sys.argv[1] == 'use':
        use(sys.argv[2], sys.argv[3:])
    else:
        sys.exit(__doc__)
