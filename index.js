const { Client, GatewayIntentBits } = require("discord.js");
const express = require("express");
const { randomUUID } = require("crypto");
const fetch = require("node-fetch");

const app = express();
app.get("/", (req, res) => res.send("Bot is running!"));
app.listen(3000);

const tokens = new Map();

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
});

client.on("guildMemberAdd", async (member) => {
  const token = randomUUID();
  tokens.set(token, { userId: member.id, guildId: member.guild.id, exp: Date.now() + 600000 });
  const domain = process.env.RAILWAY_PUBLIC_DOMAIN || "localhost:3000";
  const url = `https://${domain}/verify?token=${token}`;
  await member.send(`👋 Welcome to **${member.guild.name}**!\n\nClick below to get your country role (optional, takes 1 second):\n🔗 ${url}\n\n_(Link expires in 10 minutes)_`).catch(() => {});
});

app.get("/verify", async (req, res) => {
  const data = tokens.get(req.query.token);
  if (!data || Date.now() > data.exp) return res.send(page("Expired", "⏰", "This link has expired.", "#e67e22"));
  tokens.delete(req.query.token);

  const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  const safeIp = ip === "::1" || ip === "127.0.0.1" ? "8.8.8.8" : ip;

  let countryCode = "US", countryName = "United States";
  try {
    const geo = await fetch(`http://ip-api.com/json/${safeIp}?fields=status,country,countryCode`).then(r => r.json());
    if (geo.status === "success") { countryCode = geo.countryCode; countryName = geo.country; }
  } catch {}

  const flag = [...countryCode.toUpperCase()].map(c => String.fromCodePoint(c.charCodeAt(0) - 65 + 0x1F1E6)).join("");
  const roleName = `${flag} ${countryName}`;

  try {
    const guild = await client.guilds.fetch(data.guildId);
    const member = await guild.members.fetch(data.userId);
    let role = guild.roles.cache.find(r => r.name === roleName) || await guild.roles.create({ name: roleName, reason: "Auto country role" });
    await member.roles.add(role);
    res.send(page("Done!", flag, `You got the <strong>${roleName}</strong> role!`, "#2ecc71"));
  } catch {
    res.send(page("Error", "😕", "Something went wrong. Contact an admin.", "#e74c3c"));
  }
});

function page(title, icon, msg, color) {
  return `<!DOCTYPE html><html><head><style>body{font-family:sans-serif;background:#1a1a2e;color:#eee;display:flex;align-items:center;justify-content:center;height:100vh;margin:0}.card{background:#16213e;border:1px solid ${color}44;border-radius:16px;padding:48px;text-align:center;max-width:400px}.icon{font-size:64px}.title{color:${color};font-size:24px;margin:12px 0}p{color:#aaa}</style></head><body><div class="card"><div class="icon">${icon}</div><h1 class="title">${title}</h1><p>${msg}</p></div></body></html>`;
}

client.login(process.env.DISCORD_BOT_TOKEN);
