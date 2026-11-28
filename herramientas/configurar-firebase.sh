#!/usr/bin/env bash
# Infraestructura del servidor (opción A) en Madrid: Firestore, Storage, Firebase Auth y app web.
# Idempotente: si algo ya existe, lo deja como está y lo informa.
set -uo pipefail
P=despegue-labs
LOC=europe-southwest1
BUCKET=$P-media
TOKEN=$(gcloud auth print-access-token)
api(){ curl -sS -H "Authorization: Bearer $TOKEN" -H "x-goog-user-project: $P" -H "Content-Type: application/json" "$@"; }
echo "→ APIs"
gcloud services enable firestore.googleapis.com firebasestorage.googleapis.com identitytoolkit.googleapis.com firebaserules.googleapis.com --project $P -q
FACTURACION=1
gcloud services enable storage.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com --project $P -q >/dev/null 2>&1 || { FACTURACION=0; echo "  (aviso) sin cuenta de facturación: Storage y Cloud Run quedan pendientes (plan Blaze)"; }
echo "→ Firestore"
if gcloud firestore databases describe --quiet --database='(default)' --project $P >/dev/null 2>&1; then
  echo "  ya existe: $(gcloud firestore databases describe --quiet --database='(default)' --project $P --format='value(locationId,type)')"
else
  gcloud firestore databases create --database='(default)' --location=$LOC --type=firestore-native --project $P -q && echo "  creada en $LOC"
fi
echo "→ Storage"
if [ "$FACTURACION" = 0 ]; then echo "  pendiente: necesita el plan Blaze"; elif gcloud storage buckets describe gs://$BUCKET >/dev/null 2>&1; then echo "  ya existe gs://$BUCKET"; else
  gcloud storage buckets create gs://$BUCKET --project $P --location=$LOC --uniform-bucket-level-access --public-access-prevention -q && echo "  creado gs://$BUCKET"; fi
[ "$FACTURACION" = 1 ] && api -X POST "https://firebasestorage.googleapis.com/v1beta/projects/$P/buckets/$BUCKET:addFirebase" -d '{}' | grep -E '"name"|"message"' | head -2
echo "→ Firebase Auth (correo + contraseña, dominios autorizados)"
api -X POST "https://identitytoolkit.googleapis.com/v2/projects/$P/identityPlatform:initializeAuth" -d '{}' >/dev/null 2>&1
api -X PATCH "https://identitytoolkit.googleapis.com/admin/v2/projects/$P/config?updateMask=signIn.email,authorizedDomains" \
  -d '{"signIn":{"email":{"enabled":true,"passwordRequired":true}},"authorizedDomains":["localhost","despegue-labs.firebaseapp.com","despegue-labs.web.app","despegue.io","inmobiliaria.despegue.io","despegue-inmobiliaria.web.app"]}' \
  | grep -E '"enabled"|"message"' | head -3
echo "→ App web"
APP=$(firebase apps:list WEB --project $P --json 2>/dev/null | python3 -c "import sys,json;a=[x for x in json.load(sys.stdin).get('result',[]) if x.get('displayName')=='despegue-inmobiliaria'];print(a[0]['appId'] if a else '')")
[ -n "$APP" ] || APP=$(firebase apps:create WEB despegue-inmobiliaria --project $P --json 2>/dev/null | python3 -c "import sys,json;print(json.load(sys.stdin)['result']['appId'])")
echo "  appId=$APP"
firebase apps:sdkconfig WEB "$APP" --project $P --json 2>/dev/null | python3 -c "import sys,json;c=json.load(sys.stdin)['result'].get('sdkConfig',{});print('CONFIG='+json.dumps(c))"
echo "→ Permisos de la publicación automática para reglas de seguridad"
SA=github-publicar@$P.iam.gserviceaccount.com
for R in roles/firebaserules.admin roles/datastore.indexAdmin roles/firebasestorage.admin; do
  gcloud projects add-iam-policy-binding $P --member="serviceAccount:$SA" --role=$R --condition=None -q >/dev/null && echo "  rol $R"
done
echo "✔ FIN"
