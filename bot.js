/**
 * Bot de Recompensas por Actividad en Voz
 *
 * Requisitos implementados:
 * - 1 punto por minuto en voz
 * - +2 puntos por minuto adicional cuando está sin mute (es decir, activo)
 * - Almacenamiento persistente en JSON: points_data.json
 * - Interacciones vía comandos slash
 * - Tienda configurable en el código
 * - /give para admins
 * - Cálculo de puntos cada 60 segundos
 * - discord.js v14
 *
 * ENV:
 * DISCORD_TOKEN - token del bot
 * CLIENT_ID - id de la aplicación (para registrar comandos)
 *
 * Nota:
 * - Datos por guild (servidor). Archivo: points_data.json
 */

require('dotenv').config();
const { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const fs = require('fs-extra');
const path = require('path');

const DATA_FILE = path.resolve(__dirname, 'points_data.json');
const SAVE_INTERVAL_MS = 10_000;
const AWARD_INTERVAL_MS = 60_000;

// Tienda por defecto — personalizable
const DEFAULT_STORE = [
  { id: "custom_color_role", name: "Rol color personalizado", price: 100, description: "Un rol con un color personalizado." },
  { id: "voice_priority", name: "Prioridad en voz", price: 200, description: "Prioridad en eventos de voz (gestionado por el servidor)." },
  { id: "custom_server_status", name: "Estado personalizado", price: 150, description: "Un estado personalizado o etiqueta del servidor." },
  { id: "temporary_channel_rename", name: "Renombrar canal temporal", price: 300, description: "Permiso para renombrar un canal temporalmente." },
  { id: "vip_role", name: "Rol VIP", price: 500, description: "Rol VIP con permisos especiales." }
];

// cargar o crear archivo de datos
let data = { guilds: {} };
if (fs.existsSync(DATA_FILE)) {
  try {
    data = fs.readJsonSync(DATA_FILE);
  } catch (err) {
    console.error("Error al parsear el archivo de datos. Se crea una estructura nueva.", err);
    data = { guilds: {} };
  }
} else {
  fs.writeJsonSync(DATA_FILE, data, { spaces: 2 });
}

function saveData() {
  try {
    fs.writeJsonSync(DATA_FILE, data, { spaces: 2 });
  } catch (err) {
    console.error("Error al guardar datos:", err);
  }
}

setInterval(() => saveData(), SAVE_INTERVAL_MS);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

function ensureGuild(guildId) {
  if (!data.guilds[guildId]) {
    data.guilds[guildId] = {
      users: {},
      store: DEFAULT_STORE.slice()
    };
    saveData();
  }
  return data.guilds[guildId];
}

function ensureUser(guildId, userId) {
  const g = ensureGuild(guildId);
  if (!g.users[userId]) {
    g.users[userId] = {
      points: 0,
      inventory: [],
      purchases: []
    };
    saveData();
  }
  return g.users[userId];
}

// definicion de comandos slash
const commands = [
  new SlashCommandBuilder().setName('points').setDescription("Muestra tu saldo de puntos"),
  new SlashCommandBuilder().setName('leaderboard').setDescription("Muestra el top 10 de usuarios por puntos en este servidor"),
  new SlashCommandBuilder().setName('store').setDescription("Muestra el catálogo de recompensas"),
  new SlashCommandBuilder()
    .setName('buy')
    .setDescription("Compra un item de la tienda")
    .addStringOption(opt => opt.setName('item').setDescription('ID o nombre del item').setRequired(true)),
  new SlashCommandBuilder().setName('inventory').setDescription("Ver tu historial de compras e inventario"),
  new SlashCommandBuilder()
    .setName('give')
    .setDescription("Admin: otorgar puntos manualmente")
    .addUserOption(opt => opt.setName('user').setDescription('Usuario a premiar').setRequired(true))
    .addIntegerOption(opt => opt.setName('amount').setDescription('Cantidad de puntos').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName('help').setDescription("Documentación completa del bot"),
];

// registrar comandos globales si se tienen credenciales
async function registerCommands() {
  const token = process.env.DISCORD_TOKEN;
  const clientId = process.env.CLIENT_ID;
  if (!token || !clientId) {
    console.warn("DISCORD_TOKEN o CLIENT_ID no configurados. Se omite el registro de comandos.");
    return;
  }
  const rest = new REST({ version: '10' }).setToken(token);
  try {
    console.log("Registrando comandos slash globales...");
    await rest.put(Routes.applicationCommands(clientId), { body: commands.map(c => c.toJSON()) });
    console.log("Comandos registrados.");
  } catch (err) {
    console.error("Error al registrar comandos:", err);
  }
}

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName } = interaction;
  const guildId = interaction.guildId;
  if (!guildId) {
    return interaction.reply({ content: "Este bot solo funciona dentro de servidores (no en mensajes directos).", ephemeral: true });
  }
  ensureGuild(guildId);

  try {
    if (commandName === 'points') {
      const user = ensureUser(guildId, interaction.user.id);
      const embed = new EmbedBuilder()
        .setTitle(`Puntos de ${interaction.user.username}`)
        .setDescription(`Tienes **${user.points}** puntos.`)
        .setColor(0x00AE86);
      return interaction.reply({ embeds: [embed] });
    }

    if (commandName === 'leaderboard') {
      const g = ensureGuild(guildId);
      const users = Object.entries(g.users).map(([userId, u]) => ({ userId, points: u.points }));
      users.sort((a, b) => b.points - a.points);
      const top = users.slice(0, 10);

      let description = '';
      for (let i = 0; i < top.length; i++) {
        const entry = top[i];
        let displayName = `Usuario desconocido (${entry.userId})`;
        try {
          const member = await interaction.guild.members.fetch(entry.userId);
          displayName = member.user.username;
        } catch { /* ignorar errores de fetch */ }
        description += `**${i + 1}.** ${displayName} — **${entry.points}** puntos\n`;
      }
      if (description === '') description = 'Aún no hay puntos — ¡anima a tu comunidad a unirse a canales de voz!';

      const embed = new EmbedBuilder()
        .setTitle('Tabla de clasificación — Top 10')
        .setDescription(description)
        .setColor(0xf1c40f);

      return interaction.reply({ embeds: [embed] });
    }

    if (commandName === 'store') {
      const g = ensureGuild(guildId);
      const items = g.store;
      if (!items || items.length === 0) {
        return interaction.reply({ content: "La tienda está vacía.", ephemeral: true });
      }
      const embed = new EmbedBuilder()
        .setTitle('Tienda del servidor')
        .setDescription('Items disponibles (usa `/buy id_o_nombre` para comprar)')
        .setColor(0x7289DA);
      for (const item of items) {
        embed.addFields([{ name: `${item.name} — ${item.price} pts`, value: `\`${item.id}\` — ${item.description}`, inline: false }]);
      }
      return interaction.reply({ embeds: [embed] });
    }

    if (commandName === 'buy') {
      const query = interaction.options.getString('item', true).toLowerCase();
      const g = ensureGuild(guildId);
      const store = g.store;
      const item = store.find(it => it.id.toLowerCase() === query || it.name.toLowerCase() === query);
      if (!item) {
        return interaction.reply({ content: `Artículo no encontrado. Usa /store para ver los ids.`, ephemeral: true });
      }

      const user = ensureUser(guildId, interaction.user.id);
      if (user.points < item.price) {
        return interaction.reply({ content: `Necesitas ${item.price} puntos pero solo tienes ${user.points}.`, ephemeral: true });
      }

      user.points -= item.price;
      const now = new Date().toISOString();
      user.purchases.push({ itemId: item.id, itemName: item.name, price: item.price, timestamp: now });
      user.inventory.push({ itemId: item.id, itemName: item.name, obtainedAt: now });
      saveData();

      let actionNote = '';
      try {
        if (item.id === 'vip_role') {
          const roleName = 'VIP';
          let role = interaction.guild.roles.cache.find(r => r.name === roleName);
          if (!role) {
            role = await interaction.guild.roles.create({ name: roleName, reason: `VIP comprado por ${interaction.user.tag}` });
          }
          await interaction.member.roles.add(role);
          actionNote = `Se asignó el rol **${role.name}** a ${interaction.user.username}.`;
        } else if (item.id === 'custom_color_role') {
          const roleName = `Color-${interaction.user.username}`.slice(0, 32);
          const role = await interaction.guild.roles.create({ name: roleName, color: 'Random', reason: `Rol color comprado por ${interaction.user.tag}` });
          await interaction.member.roles.add(role);
          actionNote = `Se creó y asignó el rol **${role.name}**. Puedes cambiar su nombre/color en la configuración del servidor.`;
        } else if (item.id === 'temporary_channel_rename') {
          actionNote = `Pide a un admin que renombre un canal para ti. La compra está registrada.`;
        } else {
          actionNote = `Compra registrada. Los administradores pueden tramitar esta recompensa manualmente si es necesario.`;
        }
      } catch (err) {
        console.error("Error aplicando acción automática de recompensa:", err);
        actionNote = `Compra registrada. El bot intentó aplicar la recompensa automáticamente, pero hubo un error; los admins podrían completarla manualmente.`;
      }

      const logsChannel = interaction.guild.channels.cache.find(c => c.name === 'bot-logs' && c.isTextBased());
      const purchaseEmbed = new EmbedBuilder()
        .setTitle('Compra en la Tienda')
        .addFields(
          { name: 'Usuario', value: `${interaction.user.tag} (${interaction.user.id})`, inline: true },
          { name: 'Artículo', value: `${item.name} — ${item.price} pts`, inline: true },
          { name: 'Puntos restantes', value: `${user.points}`, inline: true },
          { name: 'Hora', value: new Date().toISOString(), inline: false },
          { name: 'Nota', value: actionNote || '—', inline: false }
        )
        .setColor(0x2ecc71);
      if (logsChannel) {
        try {
          logsChannel.send({ embeds: [purchaseEmbed] }).catch(console.error);
        } catch (err) {
          console.warn("No se pudo enviar a #bot-logs:", err);
        }
      }

      return interaction.reply({ embeds: [purchaseEmbed] });
    }

    if (commandName === 'inventory') {
      const user = ensureUser(guildId, interaction.user.id);
      const embed = new EmbedBuilder()
        .setTitle(`Inventario y compras de ${interaction.user.username}`)
        .setColor(0x5865F2)
        .setDescription(`Puntos: **${user.points}**`);

      if (user.inventory.length === 0) {
        embed.addFields([{ name: "Inventario", value: "No tienes items en el inventario." }]);
      } else {
        const itemsText = user.inventory.map(i => `• ${i.itemName} (obtenido: ${i.obtainedAt})`).join('\n');
        embed.addFields([{ name: "Inventario", value: itemsText }]);
      }

      if (user.purchases.length > 0) {
        const purchasesText = user.purchases.slice().reverse().slice(0, 10).map(p => `• ${p.itemName} — ${p.price} pts — ${p.timestamp}`).join('\n');
        embed.addFields([{ name: "Compras recientes", value: purchasesText }]);
      }

      return interaction.reply({ embeds: [embed] });
    }

    if (commandName === 'give') {
      const member = interaction.member;
      if (!member.permissions.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({ content: "Debes ser administrador para usar /give.", ephemeral: true });
      }
      const target = interaction.options.getUser('user', true);
      const amount = interaction.options.getInteger('amount', true);
      if (amount <= 0) return interaction.reply({ content: "La cantidad debe ser positiva.", ephemeral: true });
      const tgt = ensureUser(guildId, target.id);
      tgt.points += amount;
      tgt.purchases = tgt.purchases || [];
      saveData();

      const embed = new EmbedBuilder()
        .setTitle('Puntos otorgados')
        .setColor(0x1abc9c)
        .addFields(
          { name: 'A', value: `${target.tag} (${target.id})` },
          { name: 'Cantidad', value: `${amount}`, inline: true },
          { name: 'Nuevo saldo', value: `${tgt.points}`, inline: true },
          { name: 'Por', value: `${interaction.user.tag}` }
        );
      return interaction.reply({ embeds: [embed] });
    }

    if (commandName === 'help') {
      const helpText = `
**Bot de Recompensas por Actividad en Voz - Comandos**
/points — Muestra tu saldo de puntos
/leaderboard — Muestra el top 10 del servidor
/store — Muestra la tienda (usa /buy para comprar)
/buy <item> — Compra por id o nombre
/inventory — Ver compras e inventario
/give <user> <amount> — Admin: otorgar puntos
/help — Mensaje de ayuda

**Reglas para ganar puntos**
• +1 punto por minuto por estar en un canal de voz
• +2 puntos adicionales por minuto cuando no estás muteado (no self/server mute)

**Técnico**
Los datos se guardan en \`points_data.json\`. Los items de la tienda están definidos en el código y son personalizables.
      `;
      return interaction.reply({ content: helpText, ephemeral: true });
    }
  } catch (err) {
    console.error("Error procesando interacción:", err);
    return interaction.reply({ content: "Ocurrió un error al procesar tu comando.", ephemeral: true });
  }
});

// Lógica de otorgar puntos cada AWARD_INTERVAL_MS
async function awardPointsTick() {
  try {
    for (const [guildId, guild] of client.guilds.cache) {
      ensureGuild(guildId);
      const voiceChannels = guild.channels.cache.filter(ch => ch.isVoiceBased());
      for (const [channelId, ch] of voiceChannels) {
        for (const [memberId, member] of ch.members) {
          if (member.user.bot) continue;

          const vs = member.voice;
          if (!vs || !vs.channel) continue;

          const base = 1;
          const isMuted = !!(vs.selfMute || vs.serverMute);
          const isUnmuted = !isMuted;
          const extra = isUnmuted ? 2 : 0;
          const award = base + extra;

          const userRecord = ensureUser(guildId, memberId);
          userRecord.points = (userRecord.points || 0) + award;

          if (!userRecord.activity) userRecord.activity = [];
          userRecord.activity.push({ ts: new Date().toISOString(), channelId: ch.id, awarded: award, muted: !isUnmuted });
        }
      }
    }
    saveData();
  } catch (err) {
    console.error("Error en awardPointsTick:", err);
  }
}

client.on('voiceStateUpdate', (oldState, newState) => {
  // Evento disponible para futuras funcionalidades (p. ej. anunciar entradas/salidas)
});

client.once('ready', async () => {
  console.log(`Conectado como ${client.user.tag}`);
  await registerCommands();
  setInterval(awardPointsTick, AWARD_INTERVAL_MS);
});

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error("Configura DISCORD_TOKEN en .env con el token de tu bot.");
  process.exit(1);
}
client.login(token).catch(err => {
  console.error("Error al iniciar sesión:", err);
  process.exit(1);
});
