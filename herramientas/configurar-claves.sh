#!/usr/bin/env bash
# Guarda las claves de Stripe o Brevo en Secret Manager. La clave se escribe oculta en el terminal:
# no queda en el historial, ni en el código, ni en el chat.
#   bash herramientas/configurar-claves.sh brevo    → correos automáticos
#   bash herramientas/configurar-claves.sh stripe   → cobros (también crea el webhook en Stripe)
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
  *) echo "Uso: bash herramientas/configurar-claves.sh brevo|stripe"; exit 1 ;;
esac
