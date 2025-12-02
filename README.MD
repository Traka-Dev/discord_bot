Bot de Recompensas por Actividad en Voz
======================================

Requisitos
- Node.js >= 18
- Una aplicación/bot en Discord con token y CLIENT_ID
- Al invitar el bot, activad los intents y permisos listados abajo.

Intents necesarios:
- Guilds
- GuildVoiceStates
- GuildMessages
- MessageContent

Permisos requeridos (cuando invites el bot):
- Send Messages
- Embed Links
- Use Slash Commands (aplicaciones.commands)
- Connect & Speak (voz)
- Manage Roles (para asignar roles de recompensa)

Archivos
- index.js         (código principal)
- package.json
- .env             (variables de entorno)
- points_data.json (se crea automáticamente)

Variables de entorno (.env)
DISCORD_TOKEN=TuTokenDeBotAqui
CLIENT_ID=TuClientIdAqui

Instalación y ejecución (paso a paso)
1) Crea una carpeta para el proyecto y pega dentro los archivos:
   - index.js (el provisto arriba)
   - package.json (el provisto arriba)

2) Abre terminal en la carpeta y ejecuta:
   npm install

3) Crea un archivo `.env` en la raíz del proyecto con:
   DISCORD_TOKEN=TU_TOKEN_AQUI
   CLIENT_ID=TU_CLIENT_ID_AQUI

4) Configura la aplicación en Discord Developer Portal:
   - Ve a https://discord.com/developers/applications y selecciona tu app.
   - Copia el TOKEN y CLIENT_ID en el `.env`.
   - En "Bot" habilita los intents necesarios si alguno es privilegiado (Message Content requiere aprobación en algunos casos).
   - En "OAuth2 -> URL Generator" añade:
     - Scopes: bot, applications.commands
     - Bot Permissions: Manage Roles, Connect, Speak, Send Messages, Embed Links, Use Slash Commands
   - Genera el enlace y usa ese enlace para invitar el bot al servidor.

5) (Opcional pero recomendado) Crea un canal de texto llamado `bot-logs` para recibir notificaciones de compras.

6) Inicia el bot:
   npm start

7) Comprueba que el bot aparezca en el servidor y escribe /help para ver comandos.

Uso básico
- /points — ver tus puntos
- /leaderboard — top 10 del servidor
- /store — ver items
- /buy <item> — comprar por id o nombre
- /inventory — ver historial e inventario
- /give <user> <amount> — admin: otorgar puntos
- /help — ayuda en el bot

Personalización
- Edita `DEFAULT_STORE` dentro de `index.js` para cambiar items, precios y descripciones.
- Para acciones automáticas (p. ej. asignar un rol), edita el bloque dentro del comando `/buy`.

Notas y limitaciones
- El sistema de puntos se guarda en JSON. Para servidores grandes se recomienda migrar a BD (SQLite, Postgres, Mongo).
- "Sin mute" se determina con `selfMute` / `serverMute`. No es voz-activity detection real, pero cumple la especificación.
- El bot intenta asignar roles simples; para funcionalidades más complejas añade lógica en el bloque de fulfillment del `/buy`.
