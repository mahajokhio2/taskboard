# ---- Build the React app into static files ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---- Serve them with Nginx, which also forwards /api to the API container ----
FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
# 127.0.0.1, not "localhost": where Docker gives containers IPv6, localhost resolves to ::1 first,
# but Nginx listens on IPv4 only, so the check failed and the container showed "unhealthy".
HEALTHCHECK --interval=15s --timeout=5s CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
