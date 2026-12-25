# FactuBro

Facturación a partir de la foto de un ticket, y descarga de invoices de infraestructura. Multi-tenant por email, con uno o más RFC (negocio y persona física).

Hoy el criterio fiscal usa zona `America/Chihuahua`.

## Piezas

| Carpeta | Stack | Dónde corre |
| --- | --- | --- |
| `frontend/` | SvelteKit | Vercel |
| `mobile/` | Flutter Android | Celular |
| `backend/` | Node.js + API | Servidor persistente |
| worker | Playwright + Chromium | El mismo servidor, **no** Vercel |

El worker entra a los portales. En desarrollo el API lo arranca solo (`WORKER_INLINE=true`). En producción:

```bash
# API
WORKER_INLINE=false npm start

# Worker
npm run worker
```

## Arranque local

```bash
cd backend
cp .env.example .env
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

```bash
cd mobile
flutter pub get
flutter run --dart-define=API_URL=http://TU_IP:3001
```

En `backend/.env` pega tu `MONGODB_URI` de Atlas y, si vas a leer tickets con IA, `GEMINI_API_KEY` o `OPENAI_API_KEY`. Sin la llave de visión el ticket queda en revisión manual.

En Atlas: crea el cluster, un usuario de base de datos, y en Network Access permite la IP del servidor (o `0.0.0.0/0` solo en desarrollo). La URI debe incluir la base `factubro`.

## Uso

1. Crea cuenta con tu email.
2. Da de alta tus RFC (CFDI 4.0: nombre, régimen y CP de la constancia).
3. En el celular: abre, toma foto, listo.
4. Guarda credenciales de DigitalOcean, Vercel, etc. y pide sacar invoices.

Las credenciales de cada usuario se cifran. `CREDENTIALS_JSON` en `.env` solo importa un diccionario inicial si esa cuenta aún no tiene ninguna.

Los portales cambian y a veces piden captcha o 2FA. Si el worker no puede terminar, deja captura y el ticket en revisión.
