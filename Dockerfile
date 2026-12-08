FROM node:22-alpine
WORKDIR /app
COPY . /app
RUN npm run build
ENV FRAMEFORGE_STATIC_DIR=/app/dist
EXPOSE 3000
CMD ["node", "server.js"]
