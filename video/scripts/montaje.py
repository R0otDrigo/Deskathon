#!/usr/bin/env python3
"""Montaje del video de Pulso: regenera todo desde build/raw + build/audio.

Uso (desde video/):  .venv/bin/python scripts/montaje.py [escenas E3 E5 ...] [final]
  sin argumentos  → renderiza las 8 escenas y arma la entrega completa.
  escenas E3 ...  → solo esas escenas (build/montaje/escenas/E3.mp4).
  prueba          → une las escenas con subtítulos quemados (build/montaje/prueba.mp4), sin audio final.
  final           → une escenas existentes + audio + versión subtitulada (video/salida/).
Variables: APP_URL (link para probarlo; provisional).
"""
import json, math, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

VID = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO = os.path.dirname(VID)
RAW, AUD = f"{VID}/build/raw", f"{VID}/build/audio"
OUT = f"{VID}/build/montaje"
ESC = f"{OUT}/escenas"
SAL = f"{VID}/salida"
FONTS = f"{REPO}/assets/fonts"
APP_URL = os.environ.get("APP_URL", "pulso-deskathon.vercel.app")  # provisional: aún no hay URL de Vercel
REPO_URL = "github.com/R0otDrigo/Deskathon"
W, H, FPS = 1920, 1080, 30
XF = 0.4  # crossfade entre escenas (va dentro de la escena entrante)
CORAL = (255, 90, 78)
ENC = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
       "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-r", str(FPS)]


def font(peso, px):
    return ImageFont.truetype(f"{FONTS}/Inter-{peso}.ttf", px)


def ease(p):  # ease-in-out (smoothstep cúbico)
    p = min(1.0, max(0.0, p))
    return p * p * (3 - 2 * p)


def interp(keys, t):
    """Lineal por tramos con extrapolación por la última pendiente (para la extensión del crossfade)."""
    for (t0, v0), (t1, v1) in zip(keys, keys[1:]):
        if t <= t1 or (t1, v1) == keys[-1]:
            return v0 + (v1 - v0) * (t - t0) / (t1 - t0)


# ---------- fuentes de imagen ----------
class Clip:
    """Lee cuadros de un mp4 en orden (los mapas de tiempo son crecientes)."""
    def __init__(self, nombre):
        self.ruta, self.p, self.last = f"{RAW}/{nombre}.mp4", None, None

    def at(self, tc):
        if self.p is None:
            self.t0, self.i = max(0.0, tc), -1
            self.p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{self.t0:.3f}", "-i", self.ruta,
                                       "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
        want = round((tc - self.t0) * FPS)
        while self.i < want:
            b = self.p.stdout.read(W * H * 3)
            if len(b) < W * H * 3:
                break  # fin del clip: se queda el último cuadro
            self.last, self.i = Image.frombuffer("RGB", (W, H), b), self.i + 1
        return self.last

    def close(self):
        if self.p:
            self.p.kill()


def zoom_box(keys, t):
    """keys: [(t, (cx, cy, w))]; ease-in-out entre llaves consecutivas."""
    if t <= keys[0][0]:
        v = keys[0][1]
    elif t >= keys[-1][0]:
        v = keys[-1][1]
    else:
        for (t0, a), (t1, b) in zip(keys, keys[1:]):
            if t0 <= t <= t1:
                e = ease((t - t0) / (t1 - t0))
                v = tuple(x + (y - x) * e for x, y in zip(a, b))
                break
    cx, cy, w = v
    h = w * H / W
    x0 = min(max(cx - w / 2, 0), W - w)
    y0 = min(max(cy - h / 2, 0), H - h)
    return (x0, y0, x0 + w, y0 + h)


def desplazar(im, ox, oy):
    """Mueve la imagen (ox, oy) px dentro de 1920×1080 rellenando con el borde replicado (mismo fondo)."""
    P = 400
    big = np.pad(im, ((P, P), (P, P), (0, 0)), mode="edge")
    return np.ascontiguousarray(big[P - oy:P - oy + H, P - ox:P - ox + W])


def layout(img, modo):
    if modo == "celular":  # celular más chico y a la derecha: deja lugar a la tarjeta y a los subtítulos
        s, cx_dest, top = 0.88, 1080, 22
        im = np.asarray(img.resize((round(W * s), round(H * s)), Image.LANCZOS))
        ox, oy = round(cx_dest - 960 * s), round(top - 58 * s)
        return Image.fromarray(desplazar(im, ox, oy))
    if modo == "empresa":  # E5a: página al 86 %, arriba y a la derecha, lejos de la tarjeta y los subtítulos
        s = 0.86
        im = np.asarray(img.resize((round(W * s), round(H * s)), Image.LANCZOS))
        return Image.fromarray(desplazar(im, round(1200 - 962 * s), 0))
    return img


class Seg:
    """Un tramo de una escena: fuente + mapa de tiempo (escena→clip) + diseño + zoom."""
    def __init__(self, t0, t1, src, mapa=None, modo=None, zoom=None):
        self.t0, self.t1, self.src, self.mapa, self.modo, self.zoom = t0, t1, src, mapa, modo, zoom

    def frame(self, t):
        if callable(self.src):
            img = self.src(t)
        elif isinstance(self.src, Image.Image):
            img = self.src
        else:
            img = self.src.at(interp(self.mapa, t))
        img = layout(img, self.modo)
        if self.zoom:
            img = img.resize((W, H), Image.BICUBIC, box=zoom_box(self.zoom, t))
        return img


# ---------- tarjetas ----------
def wrap(texto, f, ancho):
    lineas, cur = [], ""
    for w in texto.split():
        prueba = (cur + " " + w).strip()
        if f.getlength(prueba) <= ancho or not cur:
            cur = prueba
        else:
            lineas.append(cur)
            cur = w
    return lineas + [cur]


def tarjeta(etiqueta, texto):
    """PNG RGBA: fondo #101014 al 88 %, esquinas 22 px, barra coral, etiqueta + texto (máx 2 líneas)."""
    ANCHO_MAX, PADL, PADR, PADV, BAR = 780, 46, 40, 30, 8
    fe = font("Bold", 28)
    etiqueta = etiqueta.upper()
    for px in range(44, 31, -2):  # 44 px si entra en 2 líneas; si no, se achica
        ft = font("SemiBold", px)
        lineas = wrap(texto, ft, ANCHO_MAX - PADL - PADR)
        if len(lineas) <= 2:
            break
    lh = round(px * 1.22)
    tw = max([ft.getlength(l) for l in lineas] + [fe.getlength(etiqueta) + 2 * len(etiqueta)])
    w = math.ceil(min(ANCHO_MAX, tw + PADL + PADR))
    h = PADV + 34 + 12 + lh * len(lineas) + PADV - 6
    S = 2  # superposición x2 para bordes suaves
    big = Image.new("RGBA", (w * S, h * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    d.rounded_rectangle((0, 0, w * S - 1, h * S - 1), 22 * S, fill=(16, 16, 20, 224))
    m = Image.new("L", big.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w * S - 1, h * S - 1), 22 * S, fill=255)
    barra = Image.new("RGBA", big.size, (0, 0, 0, 0))
    ImageDraw.Draw(barra).rectangle((0, 0, BAR * S, h * S), fill=CORAL + (255,))
    big = Image.alpha_composite(big, Image.composite(barra, Image.new("RGBA", big.size, (0, 0, 0, 0)), m))
    img = big.resize((w, h), Image.LANCZOS)
    d = ImageDraw.Draw(img)
    x = PADL - 6 + BAR
    d.text((x, PADV), etiqueta, font=fe, fill=CORAL, spacing=0)
    for i, l in enumerate(lineas):
        d.text((x, PADV + 46 + i * lh), l, font=ft, fill=(255, 255, 255))
    return img, px, len(lineas)


class Carta:
    def __init__(self, etiqueta, texto, t0, t1, arriba=False):
        self.img, self.px, self.n = tarjeta(etiqueta, texto)
        self.t0, self.t1, self.arriba = t0, t1, arriba
        self.a = np.asarray(self.img).astype(np.float32)

    def pintar(self, frame, t):
        if not (self.t0 <= t <= self.t1):
            return frame
        D = 0.35
        a_in, a_out = ease((t - self.t0) / D), ease((self.t1 - t) / D)
        alpha = min(a_in, a_out)
        dy = 40 * (1 - a_in)  # entra deslizándose 40 px desde abajo
        h, w = self.a.shape[:2]
        x, y = 80, (80 if self.arriba else H - 80 - h) + round(dy)
        arr = self.a.copy()
        arr[..., 3] *= alpha
        lay = Image.fromarray(arr.astype(np.uint8), "RGBA")
        out = frame.convert("RGBA")
        out.alpha_composite(lay, (x, y))
        return out.convert("RGB")


# ---------- tarjetas de título (E1, E7) y cierre (E8) ----------
def fondo_calido():
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    r = np.sqrt(((xx - 1400) / W) ** 2 + ((yy - 500) / H) ** 2)
    k = np.clip(1 - r * 1.3, 0, 1)[..., None]
    a, b = np.array([14, 11, 11], np.float32), np.array([52, 32, 24], np.float32)
    return Image.fromarray((a + (b - a) * k).astype(np.uint8))


def carta_e1():
    img = fondo_calido()
    foto = Image.open(f"{VID}/assets/jugo-provisional.jpg").convert("RGB").resize((700, 700), Image.LANCZOS)
    m = Image.new("L", (700, 700), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, 699, 699), 32, fill=255)
    sombra = Image.new("L", (W, H), 0)
    ImageDraw.Draw(sombra).rounded_rectangle((1110, 150, 1810, 850), 32, fill=170)
    sombra = sombra.filter(ImageFilter.GaussianBlur(30))
    img = Image.composite(Image.new("RGB", (W, H), (0, 0, 0)), img, sombra)
    img.paste(foto, (1100, 130), m)
    d = ImageDraw.Draw(img)
    d.text((170, 300), "Doña Rosmeri", font=font("ExtraBold", 120), fill=(255, 255, 255))
    d.rectangle((174, 470, 174 + 90, 476), fill=CORAL)
    d.text((170, 500), "Mercado de Arequipa", font=font("SemiBold", 58), fill=(255, 196, 168))
    return img


def carta_e7():
    img = Image.new("RGB", (W, H), (14, 14, 18))
    d = ImageDraw.Draw(img)
    f1, f2 = font("ExtraBold", 150), font("SemiBold", 60)
    t1, t2 = "Dibujit OS", "Arequipa · Perú"
    d.text(((W - f1.getlength(t1)) / 2, 250), t1, font=f1, fill=(255, 255, 255))
    d.rectangle((W / 2 - 60, 450, W / 2 + 60, 457), fill=CORAL)
    d.text(((W - f2.getlength(t2)) / 2, 490), t2, font=f2, fill=(255, 196, 168))
    return img


def ecg_puntos():
    x0, x1, y = 400, 1520, 575
    base = [(0, 0), (0.30, 0), (0.34, -18), (0.38, 0), (0.43, 0), (0.45, 24), (0.49, -115), (0.53, 55),
            (0.56, 0), (0.62, 0), (0.67, -34), (0.72, 0), (1.0, 0)]
    return [(x0 + (x1 - x0) * u, y + v) for u, v in base]


def e8_frame(t):
    S = 2
    img = Image.new("RGB", (W * S, H * S), (14, 14, 18))
    d = ImageDraw.Draw(img, "RGBA")

    def texto(s, f, y, a, color=(255, 255, 255)):
        if a <= 0:
            return
        d.text(((W * S - f.getlength(s)) / 2, y * S), s, font=f, fill=color + (round(255 * a),))

    a_logo = ease((t - 0.25) / 0.5)
    texto("Pulso", font("Bold", 200 * S), 190 + 20 * (1 - a_logo), a_logo)
    # trazo tipo ECG que se dibuja de izquierda a derecha
    p = ease((t - 0.25) / 1.5)
    pts = ecg_puntos()
    segs = [math.dist(a, b) for a, b in zip(pts, pts[1:])]
    total, falta, linea = sum(segs), sum(segs) * p, [pts[0]]
    for (a, b), L in zip(zip(pts, pts[1:]), segs):
        if falta <= 0:
            break
        u = min(1, falta / L)
        linea.append((a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u))
        falta -= L
    if p > 0:
        d.line([(x * S, y * S) for x, y in linea], fill=CORAL + (255,), width=8 * S, joint="curve")
        hx, hy = linea[-1]
        for r, al in ((22, 60), (12, 255)):
            d.ellipse(((hx - r) * S, (hy - r) * S, (hx + r) * S, (hy + r) * S), fill=CORAL + (al,))
    texto("Lanza solo lo que ya ganó", font("SemiBold", 66 * S), 675, ease((t - 0.9) / 0.5))
    a_l = ease((t - 1.7) / 0.5)
    texto(f"Pruébalo: {APP_URL}", font("SemiBold", 40 * S), 805, a_l, (255, 196, 168))
    texto(f"Código: {REPO_URL}", font("Regular", 36 * S), 863, a_l, (190, 190, 205))
    return img.resize((W, H), Image.LANCZOS)


# ---------- escenas ----------
def escenas():
    voz = json.load(open(f"{AUD}/voz.json"))
    durs = [s["escena"] for s in voz["segmentos"]]
    assert abs(sum(durs) - voz["total"]) < 1e-6
    T = dict(zip([f"E{i}" for i in range(1, 9)], durs))
    e1, e7 = carta_e1(), carta_e7()
    full = (960, 540, W)

    def E1():
        return [Seg(0, T["E1"] + XF, e1, zoom=[(0, full), (T["E1"] + XF, (1000, 520, W / 1.05))])], \
               [Carta("Problema", "Los negocios publican a ojo y no saben qué mensaje vende", 4.0, 8.6)]

    def E2():
        c1, c2 = Clip("E2"), Clip("E2")
        return [Seg(0, 2.2, c1, [(0, 0.8), (2.2, 4.4)], "celular"),
                Seg(1.8, T["E2"] + XF, c2, [(1.8, 17.4), (3.0, 19.8), (4.0, 24.3), (4.8, 28.6), (5.4, 30.9),
                                             (T["E2"], 33.4)], "celular")], \
               [Carta("Solución", "Agentes que simulan a tu público y te entregan la opción que gana", 0.6, 8.5)]

    def E3():
        base, a1, a2 = (960, 500, 1600), (750, 420, 1120), (1140, 400, 1180)
        b, c = (930, 480, 1300), (926, 466, 860)
        z = [(0, base), (2.6, base), (4.0, a1), (6.8, a1), (8.2, a2), (12.8, a2), (14.4, base), (16.4, base),
             (17.8, b), (22.4, b), (23.4, base), (24.8, base), (25.7, c), (28.6, c), (29.9, base)]
        d = T["E3"]
        return [Seg(0, 23.0, Clip("E3"), [(0, 0.3), (7.6, 8.6), (15.0, 12.5), (16.6, 14.2), (20.9, 28.5),
                                          (23.0, 30.7)], zoom=z),
                Seg(22.6, 25.0, Clip("E3"), [(22.6, 33.8), (25.0, 36.6)], zoom=z),
                Seg(24.6, d + XF, Clip("E3"), [(24.6, 46.8), (25.9, 48.64), (28.2, 50.7), (d, 52.2)], zoom=z)], \
               [Carta("8 agentes", "Investigan, votan, eliminan, corrigen y diseñan", 1.3, 8.0)]

    def E4():
        return [Seg(0, T["E4"] + XF, Clip("E4"), [(0, 2.3), (1.4, 4.4), (2.3, 6.3), (3.4, 10.6), (4.6, 12.3),
                                                  (10.0, 17.34), (T["E4"], 18.2)], "celular")], \
               [Carta("Entrega", "Post, historia, volante y el porqué de la ganadora", 1.3, 10.9)]

    def E5():
        enj = (1140, 340, 1160)
        return [Seg(0, 8.1, Clip("E5a"), [(0, 57.6), (8.1, 69.3)], "empresa"),
                Seg(7.7, T["E5"] + XF, Clip("E5b"), [(7.7, 110.6), (9.0, 111.92), (12.8, 115.68), (T["E5"], 118.5)],
                    zoom=[(7.7, full), (8.4, full), (9.6, enj)])], \
               [Carta("Cliente", "Desde quien vende jugos hasta equipos de marketing y agencias", 1.0, 7.6),
                Carta("Cómo ganamos dinero", "S/ 49 al mes para negocios · Planes Empresa y Agencia", 8.3, 15.1)]

    def E6():
        return [Seg(0, 3.0, Clip("E6"), [(0, 2.2), (3.0, 8.6)]),
                Seg(2.6, T["E6"] + XF, Clip("E6"), [(2.6, 19.0), (4.4, 21.8), (8.0, 31.1), (10.2, 37.5),
                                                     (T["E6"], 40.5)])], \
               [Carta("Integrado a Deska", "Equipos de software deciden qué construir con un consejo de agentes",
                      2.3, 9.4)]

    def E7():
        return [Seg(0, T["E7"] + XF, e7, zoom=[(0, full), (T["E7"] + XF, (960, 420, W / 1.05))])], \
               [Carta("Equipo · Lo que pedimos",
                      "Dibujit OS, Arequipa · 10 negocios para un piloto y contactos con gremios MYPE", 0.6, 7.65)]

    def E8():
        return [Seg(0, T["E8"], e8_frame)], []

    return T, {"E1": E1, "E2": E2, "E3": E3, "E4": E4, "E5": E5, "E6": E6, "E7": E7, "E8": E8}


def contenido(segs, t):
    act = [s for s in segs if s.t0 <= t <= s.t1] or [min(segs, key=lambda s: abs(s.t1 - t))]
    if len(act) == 1:
        return act[0].frame(t)
    a, b = act[0], act[1]
    k = ease((t - b.t0) / (a.t1 - b.t0))
    return Image.blend(a.frame(t), b.frame(t), k)


def render_escena(nombre, T, fab):
    orden = list(fab)
    i = orden.index(nombre)
    inicio = sum(T[n] for n in orden[:i])
    f0, f1 = round(inicio * FPS), round((inicio + T[nombre]) * FPS)
    segs, cartas = fab[nombre]()
    prev = fab[orden[i - 1]]()[0] if i else None
    tmp, dst = f"{ESC}/{nombre}.tmp.mp4", f"{ESC}/{nombre}.mp4"
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                            "-r", str(FPS), "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv"] + ENC + [tmp],
                           stdin=subprocess.PIPE)
    for f in range(f0, f1):
        t = f / FPS - inicio
        img = contenido(segs, t)
        if prev and t < XF:  # crossfade: el final de la escena anterior se funde dentro de esta
            img = Image.blend(contenido(prev, T[orden[i - 1]] + t), img, ease(t / XF))
        for c in cartas:
            img = c.pintar(img, t)
        enc.stdin.write(img.tobytes())
    enc.stdin.close()
    for s in segs + (prev or []):
        if isinstance(s.src, Clip):
            s.src.close()
    if enc.wait() != 0:
        sys.exit(f"ffmpeg falló en {nombre}")
    os.replace(tmp, dst)
    print(f"{nombre}: {f1 - f0} cuadros ({(f1 - f0) / FPS:.3f} s)", flush=True)


def ff(args, dst):
    tmp = dst[:-4] + ".tmp.mp4"
    if subprocess.run(["ffmpeg", "-v", "error", "-y"] + args + [tmp]).returncode != 0:
        sys.exit(f"ffmpeg falló: {dst}")
    os.replace(tmp, dst)


def unir(orden, dst):
    lista = f"{OUT}/lista.txt"
    with open(lista, "w") as fh:
        fh.writelines(f"file '{ESC}/{n}.mp4'\n" for n in orden)
    ff(["-f", "concat", "-safe", "0", "-i", lista, "-c", "copy"], dst)


SUBS = f"subtitles={AUD}/subtitulos.ass:fontsdir={FONTS}"


def final(orden):
    os.makedirs(SAL, exist_ok=True)
    unir(orden, f"{OUT}/video.mp4")
    ff(["-i", f"{OUT}/video.mp4", "-i", f"{AUD}/mezcla.wav", "-map", "0:v", "-map", "1:a", "-c:v", "copy",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart"], f"{SAL}/pulso_final.mp4")
    ff(["-i", f"{SAL}/pulso_final.mp4", "-vf", SUBS] + ENC + ["-c:a", "copy", "-movflags", "+faststart"],
       f"{SAL}/pulso_final_subtitulado.mp4")


if __name__ == "__main__":
    os.makedirs(ESC, exist_ok=True)
    T, fab = escenas()
    args = sys.argv[1:]
    if not args or args[0] == "escenas":
        for n in (args[1:] or list(fab)):
            render_escena(n, T, fab)
    if args[:1] == ["prueba"]:
        unir(list(fab), f"{OUT}/video.mp4")
        ff(["-i", f"{OUT}/video.mp4", "-vf", SUBS] + ENC, f"{OUT}/prueba.mp4")
    if not args or args[:1] == ["final"]:
        final(list(fab))
