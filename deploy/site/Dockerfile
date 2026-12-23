# The site's image: the page (site/) built by Vite, then served by nginx, which also redirects the
# app's former address (nginx.conf). Built from the repository root, which Dockerfile.dockerignore
# narrows down to site/, deploy/site/ and the app's colours:
#   docker build -f deploy/site/Dockerfile -t sibylle-site .

# The Node of frontend/.nvmrc, as for the web image (deploy/nginx/Dockerfile).
FROM node:26.13.0-slim AS build
# The repository's own folders: site/src/main.js imports the app's colours from ../frontend.
WORKDIR /src/site
# The dependencies first, in their own layer: it only changes with package-lock.json.
COPY site/package.json site/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY frontend/src/styles/tokens.css /src/frontend/src/styles/
COPY site/ ./
RUN npm run build

FROM nginx:1.30-alpine
# nginx's own site and pages go, and its `user` directive: it already runs as that user
# (deploy/k8s/site.yaml), and the directive would only warn.
RUN rm /etc/nginx/conf.d/default.conf \
    && rm -r /usr/share/nginx/html/* \
    && sed -i '/^user /d' /etc/nginx/nginx.conf
COPY deploy/site/nginx.conf /etc/nginx/conf.d/site.conf
COPY deploy/site/sw.js /usr/share/nginx/former/
COPY --from=build /src/site/dist/ /usr/share/nginx/html/
# Plain HTTP: Traefik terminates TLS in front of it (deploy/k8s/ingress.yaml).
EXPOSE 8080
