import pypdf
import os

# Lista de PDFs (ajusta los nombres si son diferentes)
PDFS = ["G050.pdf", "Manual_SUNAFIL.pdf", "Directiva_SUNAFIL.pdf"]
TEXTO_SALIDA = "conocimiento_normativo.txt"

def extraer_texto(archivo):
    texto = ""
    try:
        with open(archivo, "rb") as f:
            lector = pypdf.PdfReader(f)
            for pagina in lector.pages:
                texto += pagina.extract_text() + "\n"
        print(f"✅ Leído: {archivo} ({len(texto)} caracteres)")
    except Exception as e:
        print(f"❌ Error leyendo {archivo}: {e}")
    return texto

if __name__ == "__main__":
    texto_total = ""
    for pdf in PDFS:
        if os.path.exists(pdf):
            texto_total += extraer_texto(pdf) + "\n\n"
        else:
            print(f"⚠️ No se encontró {pdf}")
    
    # Guardamos todo el texto en un archivo
    with open(TEXTO_SALIDA, "w", encoding="utf-8") as f:
        f.write(texto_total)
    
    print(f"✅ ¡Conocimiento guardado en {TEXTO_SALIDA}!")
    print(f"Total de caracteres: {len(texto_total)}")