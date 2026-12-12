"""Línea de tiempo de audio: voz_completa.wav, musica.wav, mezcla.wav, subtítulos (.srt y .ass).
Requiere haber corrido voz.py. Uso: video/.venv/bin/python video/scripts/audio.py"""
import json, re, subprocess, wave
from pathlib import Path
import numpy as np

VIDEO = Path(__file__).resolve().parents[1]
OUT = VIDEO / "build" / "audio"
SR = 48000
ARRANQUE = 0.15  # la voz entra 0.15 s después del inicio de la escena

voz = json.loads((OUT / "voz.json").read_text())
segs = voz["segmentos"]
inicios = np.concatenate([[0], np.cumsum([s["escena"] for s in segs])[:-1]])
TOTAL = round(sum(s["escena"] for s in segs), 3)
E8 = float(inicios[-1])

def ff(*args): return subprocess.run(["ffmpeg", "-hide_banner", "-y", *args], capture_output=True, text=True, check=True).stderr

def guardar(path, x):  # x: (n, 2) float en [-1, 1]
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())

# ---------- voz_completa.wav ----------
def leer(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, "<f4").reshape(-1, 2)

pista = np.zeros((int(TOTAL * SR), 2))
for s, t0 in zip(segs, inicios):
    a = leer(OUT / s["archivo"]); i = int((t0 + ARRANQUE) * SR)
    assert i + len(a) <= len(pista), s["id"]  # la voz nunca se sale de su escena
    pista[i:i + len(a)] += a
guardar(OUT / "voz_completa.wav", pista)

# ---------- musica.wav (original, numpy) ----------
def hz(m): return 440 * 2 ** ((m - 69) / 12)

def musica(dur):
    n = int(dur * SR); t = np.arange(n) / SR; x = np.zeros((n, 2))
    bpm = 96; beat = 60 / bpm; compas = 4 * beat
    acordes = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]  # Am F C G
    rng = np.random.default_rng(7)

    def nota(f, ini, largo, env, timbre, pan, amp):
        i0 = int(ini * SR); m = min(int(largo * SR), n - i0)
        if m <= 0: return
        tt = np.arange(m) / SR
        y = timbre(f, tt) * env(tt, largo)[:m] * amp
        x[i0:i0 + m, 0] += y * np.cos(pan * np.pi / 2); x[i0:i0 + m, 1] += y * np.sin(pan * np.pi / 2)

    def saw_lp(f, tt, fc=900):  # sierra aditiva con paso bajo de un polo aplicado por armónico
        y = np.zeros_like(tt)
        for k in range(1, int(min(4000, SR / 2) / f)):
            y += np.sin(2 * np.pi * k * f * tt) / k / np.sqrt(1 + (k * f / fc) ** 2)
        return y
    def suave(f, tt): return np.sin(2 * np.pi * f * tt) + 0.15 * np.sin(6 * np.pi * f * tt)
    def seno(f, tt): return np.sin(2 * np.pi * f * tt)
    def env_pad(tt, L): return np.clip(tt / 0.6, 0, 1) * np.clip((L - tt) / 0.9, 0, 1)
    def env_arp(tt, L): return np.minimum(tt / 0.005, 1) * np.exp(-tt / 0.14)
    def env_bajo(tt, L): return np.minimum(tt / 0.03, 1) * np.exp(-tt / 0.9) * np.clip((L - tt) / 0.1, 0, 1)

    for b in range(int(dur / compas) + 1):
        c0 = b * compas; acorde = acordes[b % 4]
        # pads: 3 voces x 2 desafinadas, un acorde por compás con cola que se cruza
        for j, m in enumerate(acorde):
            for det, pan in ((-0.06, 0.25), (0.06, 0.75)):
                nota(hz(m + det), c0, compas + 0.9, env_pad, saw_lp, pan, 0.05)
        # bajo en la fundamental, tiempos 1 y 3
        for k in (0, 2):
            nota(hz(acorde[0] - 24), c0 + k * beat, 2 * beat, env_bajo, seno, 0.5, 0.32)
        # latido: lub (tiempo 1) y dub más suave 0.22 s después
        for off, a in ((0, 0.9), (0.22, 0.6)):
            i0 = int((c0 + off) * SR); m = min(int(0.35 * SR), n - i0)
            if m > 0:
                tt = np.arange(m) / SR
                fase = 2 * np.pi * np.cumsum(45 + 65 * np.exp(-tt / 0.03)) / SR
                y = np.sin(fase) * np.exp(-tt / 0.09) * np.minimum(tt / 0.002, 1) * a
                x[i0:i0 + m] += y[:, None] * 0.7
        # arpegio liviano en corcheas desde el compás 3
        if b >= 2:
            notas = [acorde[0] + 12, acorde[1] + 12, acorde[2] + 12, acorde[1] + 12] * 2
            for k, m in enumerate(notas):
                nota(hz(m), c0 + k * beat / 2, 0.6, env_arp, suave, 0.3 if k % 2 else 0.7, 0.05 * (0.8 + 0.2 * rng.random()))
    x *= np.clip(t / 2, 0, 1)[:, None] * np.clip((dur - t) / 4, 0, 1)[:, None]  # fade in 2 s, fade out 4 s
    return x / np.abs(x).max() * 10 ** (-1 / 20)  # pico a -1 dBFS

if (VIDEO / "assets" / "musica.mp3").exists():
    MUSICA = VIDEO / "assets" / "musica.mp3"
else:
    MUSICA = OUT / "musica.wav"; guardar(MUSICA, musica(TOTAL + 5))

# ---------- mezcla ----------
def lufs(path):
    s = ff("-i", str(path), "-af", "ebur128", "-f", "null", "-")
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", s)[-1])
gan_musica = lufs(OUT / "voz_completa.wav") - 8 - lufs(MUSICA)  # sin voz: música 8 dB bajo la voz; con el ducking queda ~18 dB bajo
grafo = (
    f"[1:a]aresample={SR},volume={gan_musica:.2f}dB,"
    f"volume='if(lt(t,{E8:.3f}),1,1+0.6*min((t-{E8:.3f})/1.5,1))':eval=frame,"  # sube ~4 dB en E8
    f"atrim=0:{TOTAL},afade=t=out:st={TOTAL - 4:.3f}:d=4[m];"
    f"[0:a]asplit[v][sc];"
    f"[m][sc]sidechaincompress=threshold=0.015:ratio=4:attack=15:release=450:makeup=1[d];"
    f"[v][d]amix=inputs=2:normalize=0,atrim=0:{TOTAL}"
)
ent = ["-i", str(OUT / "voz_completa.wav"), "-i", str(MUSICA)]
med = ff(*ent, "-filter_complex", grafo + ",loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-")
p = json.loads(med[med.rindex("{"):med.rindex("}") + 1])
ln = (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={p['input_i']}:measured_TP={p['input_tp']}:measured_LRA={p['input_lra']}"
      f":measured_thresh={p['input_thresh']}:offset={p['target_offset']}:linear=true")
ff(*ent, "-filter_complex", grafo + f",{ln},aresample={SR}", "-ar", str(SR), "-c:a", "pcm_s16le", str(OUT / "mezcla.wav"))

# ---------- subtítulos ----------
MAX_LINEA = 42
DEBILES = {"de", "un", "una", "el", "la", "los", "las", "y", "o", "con", "sus", "su", "que", "en", "a", "para", "por", "se", "qué"}
def cues():
    for s, t0 in zip(segs, inicios):
        texto = s["texto"]; ws = s["palabras"]; pos = 0; idx = []
        for w in ws:  # ubica cada palabra en el texto original para recuperar la puntuación
            pos = texto.index(w["texto"], pos); idx.append(pos); pos += len(w["texto"])
        idx.append(len(texto))
        tok = [dict(w, show=texto[idx[i]:idx[i + 1]].strip(), t0=t0 + ARRANQUE) for i, w in enumerate(ws)]
        # 1) frases cortadas en puntuación; las comas cortas se juntan con lo que sigue
        frases, g = [], []
        for i, w in enumerate(tok):
            g.append(w); txt = " ".join(x["show"] for x in g)
            if i + 1 == len(tok) or w["show"][-1] in ".?!" or (w["show"][-1] in ",;:" and len(txt) >= 28):
                frases.append(g); g = []
        # 2) la frase que no cabe en 2 líneas se parte en k trozos parejos (sin palabras huérfanas)
        for g in frases:
            k = 1
            while True:
                n = len(g); cortes = [round(n * j / k) for j in range(k + 1)]
                for j in range(1, k):  # corre el corte hasta 2 palabras para no terminar en "de", "un", "sus"...
                    cortes[j] = min((c for c in range(cortes[j] - 2, cortes[j] + 3) if cortes[j - 1] < c < n),
                                    key=lambda c: abs(c - cortes[j]) + (5 if g[c - 1]["show"].lower() in DEBILES else 0))
                trozos = [g[cortes[j]:cortes[j + 1]] for j in range(k)]
                if all(partir(" ".join(x["show"] for x in t)) for t in trozos): break
                k += 1
            for t in trozos:
                yield t[0]["t0"] + t[0]["inicio"], t[-1]["t0"] + t[-1]["fin"], " ".join(x["show"] for x in t)

def partir(txt):
    if len(txt) <= MAX_LINEA: return [txt]
    pal = txt.split(); mejor = None
    for k in range(1, len(pal)):
        a, b = " ".join(pal[:k]), " ".join(pal[k:])
        if len(a) <= MAX_LINEA and len(b) <= MAX_LINEA:
            costo = abs(len(a) - len(b)) - (8 if a[-1] in ",;:" else 0) + (10 if pal[k - 1].lower() in DEBILES else 0)
            if mejor is None or costo < mejor[0]: mejor = (costo, [a, b])
    return mejor and mejor[1]  # None si no cabe en 2 líneas

lista = list(cues())
for i, (a, b, t) in enumerate(lista):  # se mantiene hasta 0.25 s más, sin pisar el siguiente
    nb = min(b + 0.25, lista[i + 1][0] - 0.05) if i + 1 < len(lista) else b + 0.25
    lista[i] = (a, max(nb, b), partir(t))

def srt_t(x): ms = round(x * 1000); return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"
def ass_t(x): cs = round(x * 100); return f"{cs // 360000}:{cs // 6000 % 60:02}:{cs // 100 % 60:02}.{cs % 100:02}"
(VIDEO / "salida").mkdir(exist_ok=True)
(VIDEO / "salida" / "subtitulos.srt").write_text("\n".join(f"{i}\n{srt_t(a)} --> {srt_t(b)}\n" + "\n".join(l) + "\n" for i, (a, b, l) in enumerate(lista, 1)))
# 1920x1080. Tarjetas abajo a la izquierda (80 px de margen, ~230 px de alto): los subtítulos van
# centrados en la franja derecha (MarginL 900, MarginR 80), pegados abajo (MarginV 60), sin chocar.
ASS = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Voz,Inter SemiBold,42,&H00FFFFFF,&H00FFFFFF,&H00140F0B,&H96000000,0,0,0,0,100,100,0,0,1,3,1,2,900,80,60,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
(OUT / "subtitulos.ass").write_text(ASS + "".join(f"Dialogue: 0,{ass_t(a)},{ass_t(b)},Voz,,0,0,0,," + r"\N".join(l) + "\n" for a, b, l in lista))

# ---------- verificación ----------
dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(OUT / "mezcla.wav")]))
s = ff("-i", str(OUT / "mezcla.wav"), "-af", "ebur128=peak=true", "-f", "null", "-")
I = re.findall(r"I:\s+(-?[\d.]+) LUFS", s)[-1]; TP = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", s)[-1]
print(f"total escenas {TOTAL:.3f} s | mezcla {dur:.3f} s | {I} LUFS | true peak {TP} dBTP | ganancia música {gan_musica:+.1f} dB | {len(lista)} subtítulos")
assert abs(dur - TOTAL) < 0.05
