# despegue.io

Sitio corporativo de Despegue Labs y landing del software inmobiliario.

- `/` Home: líneas de software (Inmobiliario, Crecimiento y marketing, Ventas y CRM, Cobranza, Importadoras)
- `/inmobiliaria/` Landing comercial del software inmobiliario
- `/inmobiliaria/app/` Demo navegable del producto (API simulada en el navegador, datos ficticios)
- `/inmobiliaria/demo/` Landing de inmueble de ejemplo (recorrido al hacer scroll, video, 360°)
- `/marketing/` Landing de auditorías de Google Ads (copia exacta de la anterior, la genera `deploy.sh`)

## Publicar (Google Cloud Shell)

```bash
git clone https://github.com/despeguemakers/despegue-site.git && cd despegue-site && ./deploy.sh
```

Firebase conserva el historial de versiones: cualquier publicación se puede revertir desde la consola (Hosting → Historial).
