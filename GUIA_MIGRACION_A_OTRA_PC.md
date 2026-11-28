# 📦 Guía Definitiva: Cómo Migrar y Abrir PMForgeX y este Chat en Otra PC

Esta guía te explica paso a paso **cómo llevarte todo el proyecto PMForgeX v1.0 y este chat a otra computadora**, ya sea para continuar programando con Antigravity o para consultar y presentar el sistema en cualquier equipo.

---

## 📑 Índice de Contenidos
1. [Archivos Exportados del Chat](#1-archivos-exportados-del-chat)
2. [Método A: Abrir el Chat Directamente en Antigravity en la Nueva PC](#2-método-a-abrir-el-chat-directamente-en-antigravity-en-la-nueva-pc)
3. [Método B: Reanudar con el Prompt Maestro en una Nueva Sesión](#3-método-b-reanudar-con-el-prompt-maestro-en-una-nueva-sesión)
4. [Cómo Instalar y Ejecutar el Proyecto en la Nueva PC](#4-cómo-instalar-y-ejecutar-el-proyecto-en-la-nueva-pc)
5. [Cuentas de Acceso y Manejo del 2FA](#5-cuentas-de-acceso-y-manejo-del-2fa)
6. [Cómo Empaquetar Todo en un Archivo ZIP](#6-cómo-empaquetar-todo-en-un-archivo-zip)

---

## 1. Archivos Exportados del Chat

Hemos creado una carpeta especial dentro del proyecto:
📁 `pmforgex/export_chat/`

En ella tienes disponible:
- **`HISTORIAL_CHAT_PMFORGEX.html`**: Puedes hacerle **doble clic en cualquier PC** y se abrirá en tu navegador favorito (Chrome, Edge, Brave, Firefox). Cuenta con interfaz moderna modo oscuro, buscador de turnos en tiempo real, índice lateral y todo el diálogo completo de las 58 interacciones con preguntas, respuestas y códigos formateados. ¡No requiere instalar nada!
- **`HISTORIAL_CHAT_PMFORGEX.md`**: El historial en formato Markdown estándar para leer en VS Code, Notion, Obsidian o GitHub.
- **`PROMPT_REANUDAR_SESION_OTRA_PC.md`**: El texto maestro listo para copiar y pegar si abres una nueva sesión de Antigravity en otra máquina.

---

## 2. Método A: Abrir el Chat Directamente en Antigravity en la Nueva PC

Si en la nueva computadora instalas Antigravity y quieres que aparezca exactamente **esta misma conversación con todo su historial nativo**, sigue estos pasos:

### Paso 1: Copiar la carpeta del "Cerebro" (Brain) de esta sesión
En tu PC actual, ve a la siguiente ruta:
```text
C:\Users\LENOVO\.gemini\antigravity\brain\0a0dfd6b-4515-4d73-98d6-81c7eaa7310a
```
*(Copia la carpeta entera `0a0dfd6b-4515-4d73-98d6-81c7eaa7310a` a una memoria USB o nube).*

### Paso 2: Pegar en la Nueva PC
En la nueva computadora, una vez instalado Antigravity, ve a:
```text
C:\Users\<TU_USUARIO_NUEVO>\.gemini\antigravity\brain\
```
Pega allí la carpeta `0a0dfd6b-4515-4d73-98d6-81c7eaa7310a`.

### Paso 3: Abrir Antigravity
Al abrir Antigravity en la nueva PC, el sistema detectará el identificador de la conversación y tendrás acceso a este mismo hilo de chat.

---

## 3. Método B: Reanudar con el Prompt Maestro en una Nueva Sesión (Recomendado)

Si prefieres iniciar una conversación limpia en la nueva PC para no arrastrar gigabytes de logs antiguos:

1. Abre Antigravity en la nueva PC.
2. Abre la carpeta del proyecto `pmforgex`.
3. Inicia un nuevo chat con Antigravity.
4. Abre el archivo:
   `pmforgex/export_chat/PROMPT_REANUDAR_SESION_OTRA_PC.md`
5. Copia todo su contenido y pégalo como tu **primer mensaje**.
6. Antigravity responderá confirmando que ha cargado el 100% de la arquitectura, roles, reglas de negocio, base de datos y diseño, listo para seguir programando donde lo dejamos.

---

## 4. Cómo Instalar y Ejecutar el Proyecto en la Nueva PC

Para que la web y el servidor funcionen en la nueva PC:

### Paso 1: Requisitos Previos
- Descargar e instalar **Node.js** (versión 18 o 20 LTS recomendada) desde [nodejs.org](https://nodejs.org/).

### Paso 2: Copiar la Carpeta del Proyecto
Copia la carpeta `pmforgex` a tu ubicación preferida en la nueva PC (por ejemplo, en `C:\Proyectos\pmforgex` o en el directorio de usuario).

> [!IMPORTANT]
> La base de datos ya contiene todos tus servidores, streamers, entregas y finanzas guardados en `pmforgex/data/pmforgex.db`. No la borres al copiar.

### Paso 3: Instalar Dependencias
Abre una terminal (PowerShell o CMD) dentro de la carpeta `pmforgex` y ejecuta:
```bash
# 1. Instalar dependencias del servidor backend
npm install

# 2. Instalar dependencias y compilar el frontend cliente
cd client
npm install
npm run build
cd ..
```

### Paso 4: Iniciar el Servidor
En la raíz de `pmforgex`, ejecuta:
```bash
node server/src/index.js
```
Verás el mensaje:
```text
🚀 Servidor PMForgeX v1.0 Activo y Escuchando en http://localhost:5000
```
¡Listo! Ya puedes abrir tu navegador en:
👉 **`http://localhost:5000`**

---

## 5. Cuentas de Acceso y Manejo del 2FA

El sistema cuenta con autenticación en dos pasos (2FA OTP) por seguridad:

| Rol | Usuario | Contraseña | Email |
| :--- | :--- | :--- | :--- |
| **Super Admin / Dueño** | `admin` | `Admin123!` | admin@pmforgex.com |
| **Promoter Manager (PM)** | `pm.carlos` | `PMCarlos123!` | pm.carlos@pmforgex.com |
| **Streamer / Creador** | `dragonslayer` | `Streamer123!` | creador.dragonslayer@pmforgex.com |
| **Dueño de Servidor** | `owner.astra2` | `Owner123!` | owner.metinclassic@pmforgex.com |

### 🔐 ¿Cómo ver el Código OTP de 2FA?
Cuando inicies sesión con cualquiera de los usuarios, la pantalla te pedirá un código de 6 dígitos. En modo local de desarrollo, **el código se imprime inmediatamente en la ventana de la terminal donde ejecutaste `node server/src/index.js`**. Por ejemplo:
```text
================================================================
🔐 [PMForgeX 2FA - CÓDIGO DE ACCESO POR CORREO]
 Destinatario : admin@pmforgex.com
 Código OTP   : ▶▶▶  [ 4 0 8 5 4 7 ]  ◀◀◀
================================================================
```
Solo copias los 6 números, los pegas en la web y entrarás al panel correspondiente.

---

## 6. Cómo Empaquetar Todo en un Archivo ZIP

Para transferir el proyecto fácilmente a un pendrive o Google Drive, puedes crear un archivo `.zip` excluyendo las carpetas pesadas temporales (`node_modules`), ya que se descargan con `npm install`.

En tu PC actual, abre PowerShell y ejecuta este comando de una sola línea:
```powershell
Compress-Archive -Path "C:\Users\LENOVO\.gemini\antigravity\scratch\pmforgex\*" -DestinationPath "C:\Users\LENOVO\Desktop\pmforgex_completo.zip" -CompressionLevel Optimal
```

Esto generará en tu Escritorio el archivo `pmforgex_completo.zip` listo para llevar a cualquier computadora.
