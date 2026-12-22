# MonApp sur un hébergeur gratuit comme Render (voir serveur/LISEZMOI.txt, section « Render »).
# Le serveur est du Node.js pur : aucune installation de paquets.
FROM node:24-slim
WORKDIR /app
COPY serveur/ ./
RUN mkdir -p data web && chown -R node:node /app
USER node
ENV NODE_ENV=production
EXPOSE 10000
CMD ["node", "outils/render.js"]
