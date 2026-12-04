ARG NODE_VERSION=25.1.0
FROM node:${NODE_VERSION}-alpine

WORKDIR /app

COPY Frontend/package.json Frontend/package-lock.json ./Frontend/

RUN cd Frontend && npm ci

COPY Frontend/ ./Frontend/
COPY TrafficBackend/city_files/2026_base.txt ./TrafficBackend/city_files/2026_base.txt

WORKDIR /app/Frontend
EXPOSE 5173

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]
