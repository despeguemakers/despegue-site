#!/usr/bin/env bash
# Conecta GitHub Actions con Firebase Hosting sin claves guardadas (Workload Identity Federation).
# Solo el repositorio despeguemakers/despegue-site, rama main, puede publicar. Idempotente: se puede repetir.
set -euo pipefail
P=despegue-labs
REPO=despeguemakers/despegue-site
POOL=github
PROV=despegue-site
SA_NAME=github-publicar
SA=$SA_NAME@$P.iam.gserviceaccount.com
PN=$(gcloud projects describe $P --format='value(projectNumber)')
echo "→ Proyecto $P ($PN)"
gcloud services enable iamcredentials.googleapis.com sts.googleapis.com iam.googleapis.com --project $P -q
gcloud iam service-accounts describe $SA --project $P >/dev/null 2>&1 || \
  gcloud iam service-accounts create $SA_NAME --project $P --display-name="GitHub Actions: publicar" -q
for R in roles/firebasehosting.admin roles/firebase.viewer roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding $P --member="serviceAccount:$SA" --role=$R --condition=None -q >/dev/null
  echo "  rol $R"
done
gcloud iam workload-identity-pools describe $POOL --project $P --location=global >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools create $POOL --project $P --location=global --display-name="GitHub" -q
gcloud iam workload-identity-pools providers describe $PROV --project $P --location=global --workload-identity-pool=$POOL >/dev/null 2>&1 || \
  gcloud iam workload-identity-pools providers create-oidc $PROV --project $P --location=global --workload-identity-pool=$POOL \
    --display-name="despegue-site" --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
    --attribute-condition="assertion.repository=='$REPO' && assertion.ref=='refs/heads/main'" -q
gcloud iam service-accounts add-iam-policy-binding $SA --project $P --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PN/locations/global/workloadIdentityPools/$POOL/attribute.repository/$REPO" -q >/dev/null
echo "✔ LISTO"
echo "PROVEEDOR=projects/$PN/locations/global/workloadIdentityPools/$POOL/providers/$PROV"
echo "CUENTA=$SA"
