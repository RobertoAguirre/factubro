# FactuBro

Facturación a partir de la foto de un ticket, y descarga de invoices de infraestructura. Multi-tenant por email, con uno o más RFC.

Zona fiscal: `America/Chihuahua`.

## Piezas

| Pieza | Stack | Hospedaje |
| --- | --- | --- |
| Web | SvelteKit | Vercel |
| API + jobs Playwright | Node.js + Chromium | Render (Docker) |
| App | Flutter Android | Celular |
| Datos | MongoDB Atlas | Atlas |

Playwright necesita un proceso vivo y Chromium. Por eso el API y los jobs van juntos en **un** servicio Docker de Render, con disco persistente. Vercel solo sirve la web.

Plan mínimo recomendado en Render: `1c-2g` (Chromium usa bastante RAM). El plan free se duerme y corta los jobs.

## Arranque local

```bash
cd backend
cp .env.example .env
# pega MONGODB_URI, JWT_SECRET, APP_KEY y una llave de visión
npm install
npx playwright install chromium
npm run dev
```

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

## Render (API + Playwright)

1. Sube el repo a GitHub.
2. En Render: New → Blueprint → elige el repo (`render.yaml`).
3. Completa los secretos: `MONGODB_URI`, `JWT_SECRET`, `APP_KEY`, `CORS_ORIGIN`, y `GEMINI_API_KEY` o `OPENAI_API_KEY`.
4. `CORS_ORIGIN` debe ser la URL de Vercel, por ejemplo `https://factubro.vercel.app`.
5. En Atlas → Network Access permite `0.0.0.0/0` (Render no tiene IP fija en planes normales).

El disco queda en `/app/data` para fotos, XML y PDF.

## Vercel (web)

1. Importa el repo, root `frontend`.
2. Variable `API_URL=https://factubro-api.onrender.com`.

## Flutter

```bash
flutter run --dart-define=API_URL=https://factubro-api.onrender.com
```

## Uso

1. Crea cuenta con tu email.
2. Da de alta tus RFC.
3. Sube la foto del ticket.
4. En Infra guarda credenciales de DigitalOcean, Vercel, etc.

Las credenciales de portales se cifran y viven en Atlas. En `.env` solo van secretos de la app.
