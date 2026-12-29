FROM mcr.microsoft.com/playwright:v1.66.1-noble

WORKDIR /app

ENV NODE_ENV=production
ENV PLAYWRIGHT_HEADLESS=true
ENV DATA_DIR=/app/data
ENV HOST=0.0.0.0

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src

RUN mkdir -p /app/data/uploads /app/data/invoices /app/data/screenshots

EXPOSE 3001

CMD ["node", "src/index.js"]
