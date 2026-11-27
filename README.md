# devops-eval — API en Docker, Artifact Registry, Cloud Run y Secret Manager

API Node.js (Express) empaquetada con Docker multi-stage, publicada en Artifact Registry y desplegada en Cloud Run, leyendo su secreto desde Secret Manager.

- **URL del servicio:** https://devops-eval-svc-ljncuko3wq-uc.a.run.app
- **Imagen:** `us-central1-docker.pkg.dev/ev-sprint-03-gerald/devops-eval-repo/devops-eval:1.0.0`
- **Proyecto GCP:** `ev-sprint-03-gerald` · **Región:** `us-central1`

## Endpoints

| Endpoint | Respuesta |
| --- | --- |
| `GET /health` | `{"status":"ok"}` |
| `GET /info` | `{"app":"devops-eval","version":"1.0.0","hostname":"<id del contenedor>"}` |
| `GET /secret-check` | `{"secret_loaded":true,"length":<largo>}` (nunca devuelve el valor) |

La API escucha en el puerto de la variable `PORT` (8080 por defecto) y lee el secreto desde `API_KEY`.

## Archivos

- `server.js`, `package.json`: la API.
- `Dockerfile`: multi-stage. La etapa `deps` (`node:20-alpine`) instala dependencias de producción; la etapa final parte de `alpine:3.20` con solo Node (sin npm ni yarn) y corre con un usuario no root (`app`).
- `.dockerignore`: excluye `node_modules`, `.git`, `.env`, logs y documentación del contexto de build.
- `compose.yaml`: entorno local con la API y Redis, en la red `app-net` y con el volumen nombrado `redis-data`.

## Tamaño de la imagen

```
$ docker images devops-eval:1.0.0
IMAGE               ID             DISK USAGE   CONTENT SIZE
devops-eval:1.0.0   44f682b63adc       94.9MB         25.2MB
```

25,2 MB comprimida (lo que se sube al registro). La primera versión, basada en `node:20-alpine` también en la etapa final, pesaba 49 MB comprimida.

## Comandos usados

### Variables

```bash
export PROJECT_ID="$(gcloud config get-value project)"
export REGION="us-central1"
export REPO_NAME="devops-eval-repo"
export IMAGE_NAME="devops-eval"
export IMAGE_TAG="1.0.0"
export SERVICE_NAME="devops-eval-svc"
export SECRET_NAME="api-key"
export SA_NAME="sa-devops-eval"
export SA_EMAIL="${SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
export IMAGE_URI="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO_NAME}/${IMAGE_NAME}:${IMAGE_TAG}"
```

### APIs

```bash
gcloud services enable artifactregistry.googleapis.com run.googleapis.com secretmanager.googleapis.com cloudbuild.googleapis.com
```

### Entorno local con Compose

```bash
docker compose up -d --build
curl -s localhost:8080/health
curl -s localhost:8080/info
curl -s localhost:8080/secret-check
docker compose down
```

### Artifact Registry

```bash
gcloud artifacts repositories create "${REPO_NAME}" --repository-format=docker --location="${REGION}"
gcloud auth configure-docker "${REGION}-docker.pkg.dev" --quiet
gcloud builds submit --region="${REGION}" --tag "${IMAGE_URI}" .
gcloud artifacts docker images list "${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO_NAME}" --include-tags
```

La imagen se construyó y publicó con Cloud Build: el `docker push` desde Cloud Shell falla por la red del daemon de Docker.

### Secret Manager y service account

```bash
gcloud secrets create "${SECRET_NAME}" --replication-policy="automatic"
printf '%s' "<VALOR_DEL_SECRETO>" | gcloud secrets versions add "${SECRET_NAME}" --data-file=-
gcloud iam service-accounts create "${SA_NAME}" --display-name="Service Account para devops-eval en Cloud Run"
gcloud secrets add-iam-policy-binding "${SECRET_NAME}" --member="serviceAccount:${SA_EMAIL}" --role="roles/secretmanager.secretAccessor"
```

### Cloud Run

```bash
gcloud run deploy "${SERVICE_NAME}" \
  --image="${IMAGE_URI}" \
  --region="${REGION}" \
  --service-account="${SA_EMAIL}" \
  --set-secrets="API_KEY=${SECRET_NAME}:1" \
  --cpu=1 \
  --memory=256Mi \
  --max-instances=3 \
  --port=8080 \
  --allow-unauthenticated
```

### Verificación

```bash
SERVICE_URL="$(gcloud run services describe "${SERVICE_NAME}" --region="${REGION}" --format='value(status.url)')"
curl -s "$SERVICE_URL/health"
curl -s "$SERVICE_URL/info"
curl -s "$SERVICE_URL/secret-check"
gcloud run services describe "${SERVICE_NAME}" --region="${REGION}" --format=yaml
```

## Decisiones

- **Versión fija de imagen (`1.0.0`)** en vez de `latest`, para saber qué corre y poder volver atrás.
- **Versión fija del secreto (`api-key:1`)**: un cambio de clave se hace agregando una versión y desplegando apuntando a ella.
- **Service account dedicada** con `roles/secretmanager.secretAccessor` solo sobre `api-key` (mínimo privilegio), en lugar de la cuenta por defecto de Compute Engine.
- **Límites:** 1 CPU, 256 MiB y como máximo 3 instancias, para acotar costos y abuso.
- **Acceso público:** es una API de demostración que el evaluador debe poder probar, y ningún endpoint expone datos sensibles. En producción, para una API interna, se usaría `--no-allow-unauthenticated` y `roles/run.invoker` solo para quien deba llamarla.
