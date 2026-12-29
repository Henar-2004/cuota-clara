# Cuota Clara

Pronósticos de tarjetas, córners, goles y remates (de equipos y de jugadores) en 12 ligas europeas, con la cuota mínima para jugarlos. También busca cuotas de Bet365 que paguen de más.

Todo se calcula solo con datos abiertos de football-data.co.uk, fixturedownload.com y [open-matchday](https://github.com/oladeeayo/open-matchday) (remates por jugador, uso no comercial). No hace falta registrarse en nada.

## Abrirla en este ordenador
Doble clic en **Abrir app.bat**. Se abre en el navegador. Cierra la ventana negra para apagarla. Necesita Node 22 o superior.

## Cuotas más frescas de otras casas (opcional; no incluye Bet365)
Sin clave, la app usa football-data.co.uk, que se renueva un par de veces por semana y no siempre trae todas las ligas.

1. Crea una clave gratuita en https://the-odds-api.com (500 créditos al mes; la app gasta como mucho 12 al día).
2. Copia `.env.example` como `.env` y pega la clave detrás de `ODDS_API_KEY=`.
3. Vuelve a abrir la app. No compartas ese archivo.

**Si solo jugáis en Bet365, no la actives por ahora:** la API no trae Bet365 y en esas ligas tendríais que comprobar su cuota a mano en Partidos. Además, algunas cuotas son de la versión francesa o alemana de la casa. Comprueba siempre la cuota en la tuya.

## Compartirla con los amigos (GitHub Pages, gratis)
1. Crea un repositorio público y vacío en GitHub y sube esta carpeta (el `.env` no se sube).
2. En *Settings > Pages*, elige *GitHub Actions* como origen.
3. En *Actions*, abre "Actualizar cuotas y publicar" y pulsa *Run workflow*. Después se actualiza sola dos veces al día.

La página es pública para quien tenga el enlace.

## Comandos
- `npm run actualizar`: fuerza una actualización.
- `npm run backtest`: repite la prueba histórica.
- `npm test`: comprueba los cálculos.
