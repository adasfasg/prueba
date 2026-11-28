# 🚀 PROMPT MAESTRO PARA REANUDAR SESIÓN EN OTRA PC (PMFORGEX v1.0)

> **Instrucciones:** Si abres Antigravity en otra computadora o inicias una nueva conversación en este proyecto, copia y pega TODO el contenido que sigue a continuación en tu primer mensaje. Antigravity cargará el 100% del contexto, reglas de negocio y estado del código de inmediato.

---

```markdown
Hola Antigravity. Estoy continuando el desarrollo del proyecto **PMForgeX (Versión 1.0)** en este equipo.
Por favor adopta tu rol de **Lead Full-Stack Developer & QA Engineer** especializado en esta plataforma.
A continuación tienes la ficha técnica completa, la arquitectura, el estado actual del código y todas las reglas de negocio implementadas en el proyecto:

### 1. Resumen Ejecutivo del Proyecto
- **Nombre:** PMForgeX Platform v1.0
- **Propósito:** Plataforma integral de gestión, auditoría de transmisiones en vivo (Twitch, Kick, YouTube, TikTok), liquidación financiera, control de presupuestos y gestión de Promoter Managers (PMs) para servidores privados de juegos (principalmente Metin2).
- **Repositorio / Ubicación:** Carpeta raíz del proyecto `pmforgex/`.

### 2. Stack Tecnológico
- **Frontend:** React 18, Vite, Tailwind CSS, Lucide React Icons. SPA compilada en `client/dist/` y servida por Express o en modo dev vía Vite (`cd client && npm run dev`).
- **Backend:** Node.js, Express, CORS, Multer (almacenamiento de facturas y evidencias en `uploads/`), JWT con control de sesiones y autenticación en dos pasos (2FA OTP).
- **Base de Datos:** SQLite3 con base persistente en `data/pmforgex.db` y sistema de migraciones/seed integrado en `server/src/db.js`.
- **Suite de Pruebas:** 313 tests automatizados de backend, RBAC, finanzas y flujo integral en `tests/run-all-tests.js`.

### 3. Matriz de Roles y Accesos (RBAC)
1. **Super Admin / Dueño (`super_admin`):** Control total de la plataforma. Gestión de usuarios, asignación de PMs y Streamers a servidores, creación y edición de campañas globales, auditoría financiera de cortes y gastos, liquidación de honorarios a PMs, y logs de auditoría inmutables.
2. **Promoter Manager (`pm`):** Acceso restringido únicamente a los servidores y campañas asignados a él por el Super Admin. Revisa, aprueba o rechaza directos/evidencias subidas por streamers, asigna notas internas confidenciales, y gestiona campañas de sus servidores.
3. **Creador / Streamer (`creator`):** Sube evidencias de sus directos (enlace, horas transmitidas, pico de espectadores, captura de pantalla). Consulta el estado de sus pagos y entregas aprobadas.
4. **Dueño de Servidor (`server_owner`):** Visualiza únicamente las evidencias ya APROBADAS de sus propios servidores. Secrecía total: NO ve notas internas de PMs, tarifas horarias de streamers ni comisiones.

### 4. Cuentas de Acceso de Prueba (Seed Pre-cargadas)
- **Super Admin:** Usuario `admin` | Clave `Admin123!` | Email: `admin@pmforgex.com`
- **Promoter Manager (PM):** Usuario `pm.carlos` | Clave `PMCarlos123!` | Email: `pm.carlos@pmforgex.com`
- **Creador / Streamer:** Usuario `dragonslayer` | Clave `Streamer123!` | Tarifa: $15/hr
- **Dueño de Servidor:** Usuario `owner.astra2` | Clave `Owner123!` | Servidor: Astra2 Metin2
*(Nota sobre 2FA: Al hacer login en desarrollo, el código OTP de 6 dígitos se imprime automáticamente en la consola donde corre `node server/src/index.js`)*.

### 5. Reglas de Negocio Clave Implementadas Recientemente
1. **Estructura de Menú de Navegación Organizado por Utilidad:**
   - **GESTIÓN:** Campañas Globales, Servidores & PMs, PMs & Streamers, Gestión de Usuarios.
   - **PAGOS:** Entregas & Pagos, Pagos a PMs, Cortes & Gastos.
   - **INFORMES:** Informes & Analytics (con subpestañas: Top Streamers, Ecosistemas, Rendimiento, Desempeño PMs, Finanzas & P&L Servidores).
   - **AUDITORÍA:** Logs de Auditoría.
2. **Exclusión de Borrados y Filtro Cero Datos en Informes:**
   - Todas las consultas de métricas (`getReportsMetrics` y `getDashboardMetrics`) exigen estrictamente `WHERE c.deleted_at IS NULL AND s.deleted_at IS NULL`. Si no hay campañas o servidores activos, el presupuesto y horas reflejan exactamente $0.00 / 0h.
3. **Listas Desplegables Compactas (`MultiSelectDropdown.jsx`):**
   - Todos los selectores de PMs y Streamers en modales de servidor y campaña utilizan un componente desplegable de una sola línea con buscador en vivo, casillas de selección múltiple y badges limpios, evitando que el modal crezca desmesuradamente.
4. **Modales Ensanchados y Fijos (`max-w-3xl`):**
   - Los modales de creación y edición de Campañas y Servidores cuentan con ancho `max-w-3xl` (768px), cuadrícula de 2 columnas (`md:grid-cols-2`), encabezado fijo con botón 'X', pie de botones fijos (Cancelar y Crear/Guardar) y cuerpo scrolleable (`max-h-[92vh] overflow-y-auto pb-16`), garantizando que jamás queden botones ocultos por la pantalla.
5. **Cálculo Financiero de Eficiencia y Liquidación de Campañas:**
   - Las campañas descuentan automáticamente su presupuesto del servidor.
   - Al concluir una campaña, se liquida el honorario fijado para el PM y el remanente no utilizado se computa como ganancia neta y ahorro eficiente (`ESTADO: EFICIENTE`).
6. **Módulo de Pagos a PMs (`PmPayoutsManagement.jsx`):**
   - Pestaña dedicada con balance de comisiones devengadas, pagadas y saldo pendiente por cada PM, con desglose de sus campañas y servidores.

### 6. Comandos para Levantar el Entorno
- Iniciar backend en puerto 5000:
  `cd pmforgex && node server/src/index.js`
- Compilar frontend tras cambios:
  `cd pmforgex/client && npm run build`
- Ejecutar suite completa de 313 tests QA:
  `cd pmforgex && node tests/run-all-tests.js`

Por favor confirma que has cargado todo este contexto y estás listo para continuar con las indicaciones que te dé a continuación.
```
