# Arma index.html a partir de app/ (python3 build.py)
import pathlib, datetime
r = pathlib.Path(__file__).parent; s = r / 'app'
h = (s / 'app.html').read_text()
js = '\n'.join((s / f).read_text() for f in sorted(p.name for p in s.glob('[0-9]*.js')))
v = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3))).strftime('%Y-%m-%d %H:%M')
h = h.replace('/*CSS*/', (s / 'app.css').read_text()).replace('/*JS*/', js).replace('/*VERSION*/', v)
(r / 'index.html').write_text(h)
(r / 'version.txt').write_text(v + '\n')
print('index.html', len(h), v)

# Lista de precios instalable aparte (su propio ícono en el teléfono): lista.html = la misma app en modo lista
hl = (h.replace('<link rel="manifest" href="manifest.webmanifest">', '<link rel="manifest" href="lista.webmanifest">')
        .replace('<title>Navicam · Repuestos Rosario</title>', '<title>Lista de precios · Navicam</title><meta name="apple-mobile-web-app-title" content="Lista Navicam">')
        .replace('<link rel="apple-touch-icon" href="icons/icono-192.png">', '<link rel="apple-touch-icon" href="icons/lista-192.png">')
        .replace('<meta name="viewport" content="width=device-width, initial-scale=1">', '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">'))
assert 'lista.webmanifest' in hl and 'lista-192.png' in hl
(r / 'lista.html').write_text(hl)
print('lista.html', len(hl))

# Lista de precios para clientes (link propio): cliente.html
hc = (s / 'cliente' / 'cliente.html').read_text()
hc = hc.replace('/*CSS*/', (s / 'app.css').read_text()).replace('/*JS*/', (s / 'cliente' / 'cliente.js').read_text())
(r / 'cliente.html').write_text(hc)
print('cliente.html', len(hc))
