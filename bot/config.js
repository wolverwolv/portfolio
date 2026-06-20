import dotenv from 'dotenv';
dotenv.config();

// Centralized bot configuration sourced from environment variables with sensible defaults.
export const CONFIG = {
  DISCORD_TOKEN: process.env.DISCORD_TOKEN || '',
  CLIENT_ID: process.env.CLIENT_ID || '',
  GUILD_ID: process.env.GUILD_ID || '',
  CHANNEL_ID: process.env.CHANNEL_ID || '',
  REGISTER_COMMANDS: (process.env.REGISTER_COMMANDS === 'true') || process.argv.includes('--register'),
  OWNER_ID: process.env.OWNER_ID || '',
  ADMIN_ROLE_ID: process.env.ADMIN_ROLE_ID || '',
  ADMIN_USER_IDS: (process.env.ADMIN_USER_IDS || '').split(',').map(s => s.trim()).filter(Boolean),
  MONGODB_URI: process.env.MONGODB_URI || "mongodb+srv://Wolverwolv:wolv71950f@minehavenutility.ldyo9.mongodb.net/?appName=MinehavenUtility",
  ANNOUNCEMENT_CHANNEL_ID: process.env.ANNOUNCEMENT_CHANNEL_ID || '',
  MAX_IMAGES: parseInt(process.env.MAX_IMAGES || '6', 10) || 6,
  MAX_STATS: parseInt(process.env.MAX_STATS || '6', 10) || 6,
};

export function validateConfig() {
  const warnings = [];
  if (!CONFIG.DISCORD_TOKEN) warnings.push('DISCORD_TOKEN not set');
  if (!CONFIG.CLIENT_ID) warnings.push('CLIENT_ID not set (needed to register slash commands)');
  if (!CONFIG.CHANNEL_ID) warnings.push('CHANNEL_ID not set (bot will fallback to command channel)');
  return warnings;
}

export default CONFIG;

