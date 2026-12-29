# Cuota Clara

Pronósticos de tarjetas, córners, goles y remates (de equipos y de jugadores) en 12 ligas europeas, con la cuota mínima para jugarlos. También busca cuotas de Bet365 que paguen de más.

Todo se calcula solo con datos abiertos de football-data.co.uk, fixturedownload.com y [open-matchday](https://github.com/oladeeayo/open-matchday) (remates por jugador y cuotas diarias de Bet365, uso no comercial). No hace falta registrarse en nada.

## Abrirla en este ordenador
Doble clic en **Abrir app.bat**. Se abre en el navegador. Cierra la ventana negra para apagarla. Necesita Node 22 o superior.

## Compartirla con los amigos (GitHub Pages, gratis)
1. Crea un repositorio público y vacío en GitHub y sube esta carpeta (el `.env` no se sube).
2. En *Settings > Pages*, elige *GitHub Actions* como origen.
3. En *Actions*, abre "Actualizar cuotas y publicar" y pulsa *Run workflow*. Después se actualiza sola dos veces al día.

La página es pública para quien tenga el enlace.

## Comandos
- `npm run actualizar`: fuerza una actualización.
- `npm run backtest`: repite la prueba histórica.
- `npm test`: comprueba los cálculos.
