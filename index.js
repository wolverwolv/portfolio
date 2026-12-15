import 'dotenv/config';
import {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  REST,
  Routes,
  EmbedBuilder,
  PermissionFlagsBits
} from 'discord.js';
import { MongoClient, ObjectId, GridFSBucket, ServerApiVersion } from 'mongodb';

// --- CONFIGURATION ---
const TOKEN = process.env.DISCORD_BOT_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const MONGO_URI = process.env.MONGODB_URI || "mongodb+srv://Wolverwolv:wolv71950f@minehavenutility.ldyo9.mongodb.net/?appName=MinehavenUtility";
const ANNOUNCEMENT_CHANNEL_ID = process.env.ANNOUNCEMENT_CHANNEL_ID;

// --- MONGODB SETUP ---
const mongoClient = new MongoClient(MONGO_URI, {
  maxPoolSize: 10,
  minPoolSize: 0,
  maxIdleTimeMS: 15000,
  serverSelectionTimeoutMS: 10000,
  connectTimeoutMS: 10000,
  socketTimeoutMS: 45000,
  retryWrites: true,
  retryReads: true,
  serverApi: {
    version: ServerApiVersion.v1,
    strict: false,
    deprecationErrors: false,
  },
});
mongoClient.on('error', (err) => {
  console.error('MongoClient background error:', err.message);
});

let db;
let gridFSBucket;
let connectingPromise = null;

async function connectDB(attempt = 1) {
  if (db) return db;
  if (connectingPromise) return connectingPromise;

  connectingPromise = (async () => {
    try {
      await mongoClient.connect();
      db = mongoClient.db();
      gridFSBucket = new GridFSBucket(db, { bucketName: 'images' });
      console.log('Bot connected to MongoDB');
      return db;
    } catch (err) {
      db = null;
      gridFSBucket = null;
      console.error(`MongoDB Connection Error (attempt ${attempt}):`, err.message);
      if (attempt < 5) {
        const delayMs = Math.min(15000, 2000 * attempt);
        setTimeout(() => {
          connectDB(attempt + 1).catch(() => {});
        }, delayMs);
      }
      return null;
    } finally {
      connectingPromise = null;
    }
  })();

  return connectingPromise;
}

// --- GRIDFS IMAGE UTILS ---
async function uploadImageToGridFS(imageUrl, filename = 'image.png', maxRetries = 2) {
  try {
    const response = await fetch(imageUrl);
    if (!response.ok) return null;
    const contentType = response.headers.get('content-type') || 'image/png';
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
      let streamId = null;
      try {
        if (!gridFSBucket) {
          await connectDB();
        }
        const id = await new Promise((resolve, reject) => {
          const uploadStream = gridFSBucket.openUploadStream(filename, {
            metadata: { contentType, uploadedAt: new Date() }
          });
          streamId = uploadStream.id;
          uploadStream.on('finish', () => resolve(uploadStream.id.toString()));
          uploadStream.on('error', reject);
          uploadStream.end(buffer);
        });
        return id;
      } catch (err) {
        if (gridFSBucket && streamId) {
          await gridFSBucket.delete(streamId).catch(() => {});
        }
        const isTransientNetwork =
          err?.name === 'MongoNetworkError' ||
          err?.errorLabelSet?.has?.('ResetPool') ||
          err?.errorLabelSet?.has?.('RetryableWriteError');

        if (isTransientNetwork && attempt <= maxRetries) {
          console.warn(`GridFS upload transient error (attempt ${attempt}/${maxRetries + 1}), retrying...`, err.message);
          db = null;
          gridFSBucket = null;
          await mongoClient.close().catch(() => {});
          await new Promise((r) => setTimeout(r, 400 * attempt));
          await connectDB();
          continue;
        }
        throw err;
      }
    }
    return null;
  } catch (err) {
    console.error('GridFS Upload Error:', err);
    return null;
  }
}

function imageUrl(gridFSId) {
  return `/api/images/${gridFSId}`;
}

// --- COMMAND DEFINITIONS ---
const commands = [
  new SlashCommandBuilder()
    .setName('project')
    .setDescription('Manage portfolio projects')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(sub =>
      sub.setName('add')
        .setDescription('Add a new project (Images stored permanently)')
        .addStringOption(opt => opt.setName('title').setDescription('Project Title').setRequired(true))
        .addStringOption(opt => opt.setName('type').setDescription('Category').setRequired(true))
        .addStringOption(opt => opt.setName('description').setDescription('Description').setRequired(true))
        .addStringOption(opt => opt.setName('stats').setDescription('Stats (Comma separated)').setRequired(true))
        .addAttachmentOption(opt => opt.setName('img1').setDescription('Main Image').setRequired(true))
        .addAttachmentOption(opt => opt.setName('img2').setDescription('Image 2'))
    )
    .addSubcommand(sub =>
      sub.setName('delete')
        .setDescription('Delete a project')
        .addStringOption(opt => opt.setName('id').setDescription('Project MongoDB ID').setRequired(true))
    ),

  new SlashCommandBuilder()
    .setName('review')
    .setDescription('Manage client reviews')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(sub =>
      sub.setName('add')
        .setDescription('Add a new client review (Screenshot stored permanently)')
        .addStringOption(opt => opt.setName('name').setDescription('The name of the client.').setRequired(true))
        .addStringOption(opt => opt.setName('role').setDescription('The role/title of the client.').setRequired(true))
        .addIntegerOption(opt => opt.setName('rating').setDescription('The rating (1-5 stars).').setRequired(true).setMinValue(1).setMaxValue(5))
        .addStringOption(opt => opt.setName('date').setDescription('Optional: Date of the review (e.g., "1 month ago").').setRequired(true))
        .addAttachmentOption(opt => opt.setName('screenshot').setDescription('Review screenshot.').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('delete')
        .setDescription('Delete a review.')
        .addStringOption(opt => opt.setName('id').setDescription('Review MongoDB ID').setRequired(true))
    )
].map(command => command.toJSON());

// --- BOT LOGIC ---
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.on('error', (err) => {
  console.error('Discord client error:', err);
});

client.once('ready', async () => {
  console.log(`Bot logged in as ${client.user.tag}`);
  await connectDB();
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  try {
    await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands });
    console.log('Commands registered successfully!');
  } catch (err) {
    console.error('Command Registration Error:', err);
  }
});

client.on('interactionCreate', async interaction => {
  if (!interaction.isChatInputCommand()) return;
  try {
  if (!db) {
    await connectDB(5);
  }
  if (!db) return await interaction.reply({ content: 'Database not connected! Check MongoDB Atlas IP Access List and try again.', ephemeral: true });

  const { commandName, options } = interaction;

  if (commandName === 'project') {
    const sub = options.getSubcommand();

    if (sub === 'add') {
      await interaction.deferReply();
      const attachments = [
        options.getAttachment('img1'),
        options.getAttachment('img2')
      ].filter(Boolean);

      const storedUrls = [];
      for (const attachment of attachments) {
        const gridFSId = await uploadImageToGridFS(attachment.url, attachment.name || 'project_image.png');
        if (gridFSId) storedUrls.push(imageUrl(gridFSId));
      }

      if (storedUrls.length === 0) {
        return interaction.editReply('❌ Failed to upload images. Project not added.');
      }

      const project = {
        title: options.getString('title'),
        type: options.getString('type'),
        description: options.getString('description'),
        stats: options.getString('stats').split(',').map(s => s.trim()),
        images: storedUrls,
        createdAt: new Date(),
      };

      try {
        const result = await db.collection('projects').insertOne(project);
        await interaction.editReply(`✅ Project Added! ID: ${result.insertedId} (${storedUrls.length} image(s) stored permanently)`);
      } catch (error) {
        console.error('Error adding project:', error);
        await interaction.editReply({ content: `❌ Failed to add project: ${error.message}`, ephemeral: true });
      }
    } else if (sub === 'delete') {
      const id = options.getString('id');
      try {
        const result = await db.collection('projects').deleteOne({ _id: new ObjectId(id) });
        interaction.reply({ content: result.deletedCount ? '🗑️ Project Deleted!' : '❌ Project not found.', ephemeral: true });
      } catch (error) {
        console.error('Error deleting project:', error);
        interaction.reply({ content: '❌ Invalid ID format or database error.', ephemeral: true });
      }
    }
  } else if (commandName === 'review') {
    const sub = options.getSubcommand();

    if (sub === 'add') {
      await interaction.deferReply();
      const screenshotAttachment = options.getAttachment('screenshot');
      const gridFSId = await uploadImageToGridFS(screenshotAttachment.url, screenshotAttachment.name || 'review.png');

      if (!gridFSId) {
        return interaction.editReply({ content: '❌ Failed to upload screenshot. Review not added.', ephemeral: true });
      }

      const review = {
        name: options.getString('name'),
        role: options.getString('role'),
        rating: options.getInteger('rating'),
        date: options.getString('date'),
        image: imageUrl(gridFSId),
        createdAt: new Date(),
      };

      try {
        const result = await db.collection('reviews').insertOne(review);
        await interaction.editReply(`✅ Review Added! ID: ${result.insertedId} (Screenshot stored permanently)`);
      } catch (error) {
        console.error('Error adding review:', error);
        await interaction.editReply({ content: `❌ Failed to add review: ${error.message}`, ephemeral: true });
      }
    } else if (sub === 'delete') {
      const id = options.getString('id');
      try {
        const result = await db.collection('reviews').deleteOne({ _id: new ObjectId(id) });
        await interaction.reply({ content: result.deletedCount ? '🗑️ Review Deleted!' : '❌ Review not found.', ephemeral: true });
      } catch (error) {
        console.error('Error deleting review:', error);
        await interaction.reply({ content: '❌ Invalid ID format or database error.', ephemeral: true }).catch(() => {});
      }
    }
  }
  } catch (err) {
    console.error('Interaction handler error:', err);
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply('❌ Something went wrong while processing that command.').catch(() => {});
    } else {
      await interaction.reply({ content: '❌ Something went wrong while processing that command.', ephemeral: true }).catch(() => {});
    }
  }
});

client.login(TOKEN);
