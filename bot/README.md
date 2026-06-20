 # Portfolio Discord Bot

This bot provides simple slash commands to add, list and delete projects in your portfolio MongoDB and posts a clean embed to a configured Discord channel so your site (which reads directly from MongoDB) will pick up updates.

Setup

1. Copy `.env.example` to `.env` and fill the values (DISCORD_TOKEN, CLIENT_ID, CHANNEL_ID, MONGODB_URI). The example includes the MongoDB URI currently present in `server.js` for convenience.

2. Install dependencies:

```bash
cd bot
npm install
```

3. Register commands (recommended during development with GUILD_ID set):

```bash
npm run register
```

4. Start the bot:

```bash
npm start
```

Commands

- /addproject title:<required> type:<optional> description:<optional> stats:<comma-separated> images:<comma-separated>
  - Adds a new project to the `projects` collection and posts an embed.

- /deleteproject id:<required>
  - Deletes a project by ObjectId and posts a deletion embed.

- /listprojects
  - Lists recent projects (ID + title) for lookup.

Notes

- Image hosting: this bot accepts image URLs. You can use Discord CDN URLs (paste them into the `images` field) or host images on your site and give absolute URLs.
- Security: consider replacing the hardcoded MongoDB URI in `server.js` with process.env.MONGODB_URI and keep secrets out of Git.

