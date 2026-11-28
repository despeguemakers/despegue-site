#!/usr/bin/env bash
# Servidor del MVP en Madrid (plan Blaze): APIs de Cloud Functions 2.ª gen., permisos mínimos y Storage con reglas
# que consultan Firestore. Idempotente: se puede ejecutar varias veces.
set -uo pipefail
P=despegue-labs
NUM=$(gcloud projects describe $P --format='value(projectNumber)')
CI=github-publicar@$P.iam.gserviceaccount.com
CALC=$NUM-compute@developer.gserviceaccount.com
rol(){ gcloud projects add-iam-policy-binding $P --member="serviceAccount:$1" --role="$2" --condition=None -q >/dev/null 2>&1 && echo "  $2 → ${1%%@*}" || echo "  (aviso) no se pudo dar $2 a ${1%%@*}"; }

echo "→ APIs del servidor"
gcloud services enable cloudfunctions.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  eventarc.googleapis.com pubsub.googleapis.com secretmanager.googleapis.com firebasehosting.googleapis.com firebaseextensions.googleapis.com cloudbilling.googleapis.com \
  storage.googleapis.com firebasestorage.googleapis.com cloudscheduler.googleapis.com --project $P -q && echo "  activadas"

echo "→ Agentes de servicio"
gcloud beta services identity create --service=firebasestorage.googleapis.com --project $P -q >/dev/null 2>&1
gcloud beta services identity create --service=pubsub.googleapis.com --project $P -q >/dev/null 2>&1
gcloud beta services identity create --service=eventarc.googleapis.com --project $P -q >/dev/null 2>&1
# Storage puede comprobar en Firestore si quien sube es miembro de la inmobiliaria.
rol service-$NUM@gcp-sa-firebasestorage.iam.gserviceaccount.com roles/firebaserules.firestoreServiceAgent

echo "→ Cuenta con la que se ejecutan las funciones"
for R in roles/cloudbuild.builds.builder roles/datastore.user roles/firebasehosting.admin roles/storage.objectAdmin roles/logging.logWriter \
         roles/secretmanager.secretAccessor roles/eventarc.eventReceiver roles/run.invoker; do rol $CALC $R; done
# Disparadores de Firestore (Eventarc) y tareas programadas
rol service-$NUM@gcp-sa-pubsub.iam.gserviceaccount.com roles/iam.serviceAccountTokenCreator

echo "→ Publicación automática (GitHub) también despliega funciones"
for R in roles/cloudfunctions.admin roles/run.admin roles/iam.serviceAccountUser roles/artifactregistry.admin roles/cloudbuild.builds.editor \
         roles/serviceusage.serviceUsageViewer roles/firebaseextensions.viewer roles/eventarc.admin roles/secretmanager.viewer roles/firebasestorage.admin \
         roles/cloudscheduler.admin roles/iam.securityReviewer roles/pubsub.admin; do rol $CI $R; done
echo "✔ FIN"
