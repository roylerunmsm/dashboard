# DASHBOARD — Venta de autos usados y predicciones

Dashboard web conectado a una base de datos PostgreSQL en **Supabase**, desplegado como sitio estático en **Render**.

## Funciones
- Dashboard con KPI, gráficos y 5 predicciones para el próximo año, calculadas con los datos de la base.
- Filtros por combustible, transmisión, segmento, marca, sucursal, vendedor y tipo de venta.
- Gestión de **ventas**, **inventario de vehículos**, **clientes**, **catálogos** (marcas, modelos, sucursales, vendedores) y **usuarios**.
- Importación masiva desde CSV/Excel y exportación a Excel.
- **Papelera** (borrado lógico, restaurable) y **auditoría** de todos los cambios.

## Seguridad
- Inicio de sesión con correo y contraseña (Supabase Auth).
- Roles: `admin`, `editor`, `lector` y `pendiente` (cuentas nuevas sin acceso hasta que un admin les asigne rol).
- Las reglas viven en la base de datos (Row Level Security + triggers), no solo en la pantalla.
- La llave del archivo `js/config.js` es la llave pública (publishable); no da acceso sin sesión ni rol.

## Estructura
```
index.html        Página única (login, navegación, dashboard, secciones)
css/estilos.css   Estilos del dashboard original
css/app.css       Estilos de login, tablas y formularios
js/config.js      URL y llave pública de Supabase
js/motor.js       Lectura de CSV y motor de análisis/predicciones
js/dashboard.js   Dibujo del dashboard con datos de la base
js/crud.js        Ventas, inventario, clientes, catálogos, usuarios, papelera, auditoría, importar/exportar
js/app.js         Sesión, roles y navegación
render.yaml       Despliegue en Render (sitio estático)
```

## Base de datos
Proyecto Supabase `dashboard-autos` (región São Paulo). El esquema, las reglas RLS y los triggers están en las migraciones del proyecto (Supabase → Database → Migrations). Tablas principales: `marcas`, `modelos`, `segmentos`, `combustibles`, `transmisiones`,
`sucursales`, `vendedores`, `clientes`, `vehiculos`, `ventas`, `perfiles`, `auditoria`.

## Datos históricos
Se cargaron 10,781 ventas de BMW usados (Reino Unido, 2025), convertidas a soles (S/ 4.55 por £) y de millas a km, con fecha de venta 31/12/2025 y marcadas como históricas.
