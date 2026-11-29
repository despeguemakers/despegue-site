#!/usr/bin/env bash
# Guarda las claves de Stripe o Brevo en Secret Manager. La clave se escribe oculta en el terminal:
# no queda en el historial, ni en el código, ni en el chat.
#   bash herramientas/configurar-claves.sh brevo    → correos automáticos
#   bash herramientas/configurar-claves.sh stripe   → cobros (también crea el webhook en Stripe)
#   Despegue Aduana (rastreo por BL):
#   bash herramientas/configurar-claves.sh aisstream   → posición AIS en vivo (aisstream.io, gratis)
#   bash herramientas/configurar-claves.sh terminal49  → rastreo de cualquier naviera (gratis hasta 100 contenedores)
#   bash herramientas/configurar-claves.sh maersk|cmacgm|hapag → API directa de la naviera (estándar DCSA)
set -euo pipefail
P=despegue-labs
guardar(){ printf %s "$2" | gcloud secrets create "$1" --data-file=- --replication-policy=user-managed --locations=europe-southwest1 --project $P -q >/dev/null 2>&1 \
  || printf %s "$2" | gcloud secrets versions add "$1" --data-file=- --project $P -q >/dev/null; echo "  ✔ $1 guardada"; }
case "${1:-}" in
  brevo)
    read -rsp "Pega la clave de API de Brevo (xkeysib-…) y pulsa Enter: " K; echo
    [[ "$K" == xkeysib-* ]] || { echo "No parece una clave de Brevo."; exit 1; }
    guardar BREVO_KEY "$K"
    read -rp "Correo remitente (dominio autenticado en Brevo) [avisos@mail.despegue.io]: " R; guardar BREVO_REMITENTE "${R:-avisos@mail.despegue.io}"
    echo "Listo: los correos automáticos se activan en menos de 5 minutos." ;;
  stripe)
    read -rsp "Pega la clave restringida de Stripe (rk_live_…) y pulsa Enter: " K; echo
    [[ "$K" == rk_* || "$K" == sk_* ]] || { echo "No parece una clave de Stripe."; exit 1; }
    guardar STRIPE_KEY "$K"
    URL=$(gcloud functions describe stripeWebhook --region europe-southwest1 --project $P --format='value(serviceConfig.uri)')
    echo "→ Creando el webhook en Stripe: $URL"
    WH=$(curl -fsS https://api.stripe.com/v1/webhook_endpoints -u "$K:" -d url="$URL" -d description="Despegue Inmobiliario" \
      -d "enabled_events[]=checkout.session.completed" -d "enabled_events[]=customer.subscription.created" -d "enabled_events[]=customer.subscription.updated" \
      -d "enabled_events[]=customer.subscription.deleted" -d "enabled_events[]=customer.subscription.trial_will_end" -d "enabled_events[]=invoice.payment_failed" -d "enabled_events[]=invoice.paid" \
      | python3 -c "import sys,json;print(json.load(sys.stdin)['secret'])")
    guardar STRIPE_WEBHOOK "$WH"
    echo "Listo: los botones de pago del panel ya cobran con Stripe." ;;
  aisstream)
    read -rsp "Pega la clave de API de aisstream.io y pulsa Enter: " K; echo
    [ ${#K} -ge 20 ] || { echo "La clave parece incompleta."; exit 1; }
    guardar AISSTREAM_KEY "$K"; echo "Listo: la posición AIS aparece en la siguiente pasada (cada 15 minutos)." ;;
  terminal49)
    read -rsp "Pega la clave de API de Terminal49 y pulsa Enter: " K; echo
    [ ${#K} -ge 16 ] || { echo "La clave parece incompleta."; exit 1; }
    guardar T49_KEY "$K"; echo "Listo: los BL de navieras sin API propia se rastrean por Terminal49." ;;
  maersk)
    read -rsp "Pega la Consumer Key de developer.maersk.com y pulsa Enter: " K; echo
    guardar MAERSK_KEY "$K"; echo "Listo: los BL de Maersk se consultan directo a la naviera." ;;
  cmacgm)
    read -rsp "Pega la clave de API de CMA CGM (api-portal.cma-cgm.com) y pulsa Enter: " K; echo
    guardar CMACGM_KEY "$K"; echo "Listo: los BL de CMA CGM, APL y ANL se consultan directo a la naviera." ;;
  hapag)
    read -rp "Client ID de Hapag-Lloyd (api-portal.hlag.com): " I
    read -rsp "Client Secret: " K; echo
    guardar HLAG_KEY "$I:$K"; echo "Listo: los BL de Hapag-Lloyd se consultan directo a la naviera." ;;
  *) echo "Uso: bash herramientas/configurar-claves.sh brevo|stripe|aisstream|terminal49|maersk|cmacgm|hapag"; exit 1 ;;
esac
