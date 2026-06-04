# Plantillas de reporte

Estas plantillas son las referencias activas para probar estilos de informe.

Formatos disponibles:
- `svg`: ideal para probar colores y tipografias. Debe declarar atributos `data-template-*`.
- `json`: ideal para cargar solo tokens de marca sin disenar una portada.

Plantillas incluidas:
- `plantilla-vision-nocturna.svg`: estilo tech oscuro, sans geometrica.
- `plantilla-real-talent.svg`: identidad Real Talent / Estudio Creativo.

Cada SVG declara referencias de fuente y color con:
- `data-template-font-heading`
- `data-template-font-body`
- `data-template-font-label`
- `data-template-bg-start`
- `data-template-bg-end`
- `data-template-accent`
- `data-template-text`
- `data-template-muted`

Si no cargas plantilla, el informe usa `Vision Nocturna` por defecto.
Si cargas plantilla, el informe conserva la misma estructura y aplica colores/tipografias a todas las laminas.
