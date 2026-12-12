"""Genera la voz del video (8 segmentos) con edge-tts y guarda video/build/audio/voz.json.
Uso: video/.venv/bin/python video/scripts/voz.py"""
import asyncio, json, re, subprocess, sys
from pathlib import Path
import edge_tts

OUT = Path(__file__).resolve().parents[1] / "build" / "audio"
VOCES = ["es-PE-AlexNeural", "es-PE-CamilaNeural"]
RATES = ["+4%", "+6%", "+8%", "+10%"]
AIRE, E8_MIN, LIMITE = 0.3, 4.0, 115.0
GUION = {
 "V1": "Doña Rosmeri vende jugos en un mercado de Arequipa. Publica en Facebook casi todos los días y muy pocos le escriben.",
 "V2": "Con Pulso le toma una foto a su jugo, pone el precio y su distrito, y toca un botón. No hay chat de por medio.",
 "V3": "Desde ahí trabajan los agentes. La investigadora revisa precios y reseñas de la competencia, y con eso se arma un jurado de compradores, como una universitaria con quince soles o un taxista que desayuna a las seis. Tres creativos proponen seis campañas y el jurado las enfrenta de dos en dos, explicando cada voto. Las más débiles salen, las demás se corrigen, y el revisor rechaza la pieza en la que el precio no se leía.",
 "V4": "En unos minutos tiene su post, su historia, un volante para imprimir y un reporte que le explica por qué ganó esa campaña. Lo manda por WhatsApp desde ahí.",
 "V5": "Lo que sirve para una juguería sirve igual para una empresa. Un equipo de marketing prueba una campaña entera con su marca, y una agencia simula doscientos usuarios para ver qué segmento rechaza cada idea antes de pagar publicidad.",
 "V6": "Los equipos de software lo usan dentro de Deska. Ahí, agentes con roles de frontend, backend o usuario evalúan cada opción con sus skills y se ponen de acuerdo sobre qué construir.",
 "V7": "Somos Dibujit OS, cuatro personas de Arequipa. Buscamos diez negocios para un piloto de un mes.",
 "V8": "Pulso: lanza solo lo que ya ganó.",
}

def norm(s): return re.sub(r"[^\wáéíóúñü]+", "", s.lower())

async def tts(sid, texto, voz, rate):
    archivo = OUT / f"{sid}.mp3"
    palabras = []
    with open(archivo, "wb") as f:
        async for c in edge_tts.Communicate(texto, voz, rate=rate, boundary="WordBoundary").stream():
            if c["type"] == "audio": f.write(c["data"])
            elif c["type"] == "WordBoundary":
                ini = c["offset"] / 1e7
                palabras.append({"texto": c["text"], "inicio": round(ini, 3), "fin": round(ini + c["duration"] / 1e7, 3)})
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(archivo)]))
    assert dur > 0, sid
    # Las palabras deben cubrir el texto completo (sin puntuación).
    assert norm("".join(p["texto"] for p in palabras)) == norm(texto), (sid, [p["texto"] for p in palabras])
    sil = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(archivo), "-af", "silencedetect=n=-45dB:d=0.9", "-f", "null", "-"], capture_output=True, text=True).stderr
    largos = [float(x) for x in re.findall(r"silence_duration: ([\d.]+)", sil)]
    return {"id": sid, "texto": texto, "archivo": archivo.name, "duracion": round(dur, 3), "palabras": palabras, "silencios_largos": largos}

def escena(seg):
    d = seg["duracion"] + AIRE
    return round(max(d, E8_MIN) if seg["id"] == "V8" else d, 3)

async def main():
    for voz in VOCES:
        try:
            for rate in RATES:
                segs = [await tts(k, t, voz, rate) for k, t in GUION.items()]
                for s in segs: s["escena"] = escena(s)
                total = round(sum(s["escena"] for s in segs), 3)
                print(f"{voz} {rate}: total {total:.2f} s")
                if total <= LIMITE: break
            else:
                print(f"NO ENTRA en {LIMITE}s ni a +10%: cortar la frase del taxista en V3", file=sys.stderr)
            (OUT / "voz.json").write_text(json.dumps({"rate": rate, "voz": voz, "aire": AIRE, "total": total, "segmentos": segs}, ensure_ascii=False, indent=1))
            for s in segs: print(f'{s["id"]} voz {s["duracion"]:6.2f}  escena {s["escena"]:6.2f}  silencios>0.9s {s["silencios_largos"]}')
            return
        except Exception as e:
            print(f"falló {voz}: {e!r}", file=sys.stderr)
    sys.exit("ninguna voz funcionó")

asyncio.run(main())
