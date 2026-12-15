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
import { connectMongo, getDb, ObjectId, uploadImageToGridFS, uploadBase64ToGridFS, deleteImageFromGridFS } from './utils/mongo.js';

// --- CONFIGURATION ---
const TOKEN = process.env.DISCORD_BOT_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const ANNOUNCEMENT_CHANNEL_ID = process.env.ANNOUNCEMENT_CHANNEL_ID;
// The base URL of your portfolio site (for constructing image URLs)
const SITE_URL = process.env.SITE_URL || '';

if (!TOKEN || !CLIENT_ID || !GUILD_ID) {
  console.error("Missing DISCORD_BOT_TOKEN, CLIENT_ID, or GUILD_ID. Please check your .env file.");
  process.exit(1);
}

// --- COMMAND DEFINITIONS ---
const commands = [
  // Project Command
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
        .addStringOption(opt => opt.setName('stats').setDescription('Stats (Comma separated, e.g., "React, Node.js")').setRequired(true))
        .addAttachmentOption(opt => opt.setName('img1').setDescription('Main Image').setRequired(true))
        .addAttachmentOption(opt => opt.setName('img2').setDescription('Image 2'))
        .addAttachmentOption(opt => opt.setName('img3').setDescription('Image 3'))
        .addAttachmentOption(opt => opt.setName('img4').setDescription('Image 4'))
    )
    .addSubcommand(sub =>
      sub.setName('delete')
        .setDescription('Delete a project')
        .addStringOption(opt => opt.setName('id').setDescription('Project MongoDB ID').setRequired(true))
    ),

  // Review Command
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
        .addStringOption(opt => opt.setName('date').setDescription('Date of the review (e.g., "1 month ago").').setRequired(true))
        .addAttachmentOption(opt => opt.setName('screenshot').setDescription('Review screenshot.').setRequired(true))
    )
    .addSubcommand(sub =>
      sub.setName('delete')
        .setDescription('Delete a review.')
        .addStringOption(opt => opt.setName('id').setDescription('Review MongoDB ID').setRequired(true))
    ),

  // Migration Command - migrates old base64/imgur images to GridFS
  new SlashCommandBuilder()
    .setName('migrate')
    .setDescription('Migrate existing Base64/Imgur images in DB to GridFS (permanent storage).')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
].map(command => command.toJSON());

// Helper to build the image URL that the website will use
function imageUrl(gridFSId) {
  return `/api/images/${gridFSId}`;
}

// --- BOT LOGIC ---
const client = new Client({ intents: [GatewayIntentBits.Guilds] });
let db;

client.on('error', (err) => {
  console.error('Discord client error:', err);
});

async function ensureDbConnected(attempt = 1) {
  if (db) return db;
  try {
    db = await connectMongo();
    return db;
  } catch (err) {
    console.error(`MongoDB connection attempt ${attempt} failed:`, err.message);
    if (attempt < 5) {
      const delayMs = Math.min(15000, 2000 * attempt);
      setTimeout(() => {
        ensureDbConnected(attempt + 1).catch(() => {});
      }, delayMs);
    } else {
      console.error('MongoDB unreachable. Make sure your current IP is whitelisted in MongoDB Atlas Network Access.');
    }
    return null;
  }
}

client.once('ready', async () => {
  console.log(`Bot logged in as ${client.user.tag}`);
  await ensureDbConnected();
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
    db = await ensureDbConnected(5);
  }
  if (!db) return await interaction.reply({ content: 'Database not connected! Check MongoDB Atlas IP Access List and try again.', ephemeral: true });

  const { commandName, options } = interaction;

  if (commandName === 'project') {
    const sub = options.getSubcommand();

    if (sub === 'add') {
      await interaction.deferReply();
      const attachments = [
        options.getAttachment('img1'),
        options.getAttachment('img2'),
        options.getAttachment('img3'),
        options.getAttachment('img4')
      ].filter(Boolean);

      const imageUrls = [];
      for (const attachment of attachments) {
        const gridFSId = await uploadImageToGridFS(attachment.url, attachment.name || 'project_image.png');
        if (gridFSId) {
          imageUrls.push(imageUrl(gridFSId));
        }
      }

      if (imageUrls.length === 0) {
        return interaction.editReply('❌ Failed to upload any images. Project not added. Please try again.');
      }

      const project = {
        title: options.getString('title'),
        type: options.getString('type'),
        description: options.getString('description'),
        stats: options.getString('stats').split(',').map(s => s.trim()),
        images: imageUrls,
        createdAt: new Date(),
      };

      try {
        const result = await db.collection('projects').insertOne(project);
        const newProjectId = result.insertedId;
        await interaction.editReply(`✅ Project Added! ID: \`${newProjectId}\` (${imageUrls.length} image(s) stored permanently)`);

        // Send update to announcement channel
        if (ANNOUNCEMENT_CHANNEL_ID) {
          const channel = await client.channels.fetch(ANNOUNCEMENT_CHANNEL_ID).catch(() => null);
          if (channel && channel.isTextBased()) {
            const embed = new EmbedBuilder()
              .setTitle(`✨ New Project Added: ${project.title}`)
              .setDescription(project.description)
              .addFields(
                { name: 'Type', value: project.type, inline: true },
                { name: 'Stats', value: project.stats.join(', '), inline: true },
                { name: 'ID', value: `\`${newProjectId}\``, inline: false }
              )
              .setColor(0x0099ff)
              .setTimestamp();
            // Use the original Discord attachment for the embed image (it's still valid in Discord)
            if (attachments[0]) embed.setImage(attachments[0].url);
            await channel.send({ embeds: [embed] });
          }
        }
      } catch (error) {
        console.error('Error adding project:', error);
        await interaction.editReply({ content: `❌ Failed to add project: ${error.message}`, ephemeral: true });
      }
    } else if (sub === 'delete') {
      const id = options.getString('id');
      try {
        // First, find the project to get image references for cleanup
        const project = await db.collection('projects').findOne({ _id: new ObjectId(id) });
        if (!project) {
          return interaction.reply({ content: `❌ Project with ID \`${id}\` not found.`, ephemeral: true });
        }

        // Delete images from GridFS
        if (project.images) {
          for (const imgPath of project.images) {
            const gridFSId = imgPath.replace('/api/images/', '');
            if (ObjectId.isValid(gridFSId)) {
              await deleteImageFromGridFS(gridFSId);
            }
          }
        }

        const result = await db.collection('projects').deleteOne({ _id: new ObjectId(id) });
        if (result.deletedCount) {
          await interaction.reply({ content: `🗑️ Project \`${id}\` Deleted! (Images cleaned up)`, ephemeral: true });
          if (ANNOUNCEMENT_CHANNEL_ID) {
            const channel = await client.channels.fetch(ANNOUNCEMENT_CHANNEL_ID).catch(() => null);
            if (channel && channel.isTextBased()) {
              const embed = new EmbedBuilder()
                .setTitle(`🗑️ Project Deleted`)
                .setDescription(`Project with ID \`${id}\` has been removed.`)
                .setColor(0xff0000)
                .setTimestamp();
              await channel.send({ embeds: [embed] });
            }
          }
        }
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
      const gridFSId = await uploadImageToGridFS(screenshotAttachment.url, screenshotAttachment.name || 'review_screenshot.png');

      if (!gridFSId) {
        return interaction.editReply('❌ Failed to upload screenshot. Review not added. Please try again.');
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
        const newReviewId = result.insertedId;
        await interaction.editReply(`✅ Review Added! ID: \`${newReviewId}\` (Screenshot stored permanently)`);

        // Send update to announcement channel
        if (ANNOUNCEMENT_CHANNEL_ID) {
          const channel = await client.channels.fetch(ANNOUNCEMENT_CHANNEL_ID).catch(() => null);
          if (channel && channel.isTextBased()) {
            const embed = new EmbedBuilder()
              .setTitle(`⭐ New Review from ${review.name}`)
              .setDescription(`**Rating:** ${'⭐'.repeat(review.rating)}\n**Role:** ${review.role}\n**Date:** ${review.date}`)
              .setColor(0x00ff99)
              .setTimestamp();
            if (screenshotAttachment) embed.setImage(screenshotAttachment.url);
            await channel.send({ embeds: [embed] });
          }
        }
      } catch (error) {
        console.error('Error adding review:', error);
        await interaction.editReply({ content: `❌ Failed to add review: ${error.message}`, ephemeral: true });
      }
    } else if (sub === 'delete') {
      const id = options.getString('id');
      try {
        // Find the review to clean up images
        const review = await db.collection('reviews').findOne({ _id: new ObjectId(id) });
        if (!review) {
          return interaction.reply({ content: `❌ Review with ID \`${id}\` not found.`, ephemeral: true });
        }

        // Delete image from GridFS
        if (review.image) {
          const gridFSId = review.image.replace('/api/images/', '');
          if (ObjectId.isValid(gridFSId)) {
            await deleteImageFromGridFS(gridFSId);
          }
        }

        const result = await db.collection('reviews').deleteOne({ _id: new ObjectId(id) });
        if (result.deletedCount) {
          await interaction.reply({ content: `🗑️ Review \`${id}\` Deleted! (Image cleaned up)`, ephemeral: true });
          if (ANNOUNCEMENT_CHANNEL_ID) {
            const channel = await client.channels.fetch(ANNOUNCEMENT_CHANNEL_ID).catch(() => null);
            if (channel && channel.isTextBased()) {
              const embed = new EmbedBuilder()
                .setTitle(`🗑️ Review Deleted`)
                .setDescription(`Review with ID \`${id}\` has been removed.`)
                .setColor(0xff0000)
                .setTimestamp();
              await channel.send({ embeds: [embed] });
            }
          }
        }
      } catch (error) {
        console.error('Error deleting review:', error);
        interaction.reply({ content: '❌ Invalid ID format or database error.', ephemeral: true });
      }
    }
  } else if (commandName === 'migrate') {
    await interaction.deferReply({ ephemeral: true });
    let migratedCount = 0;
    let failedCount = 0;

    try {
      // --- Migrate Projects ---
      const allProjects = await db.collection('projects').find({}).toArray();

      for (const p of allProjects) {
        if (!p.images || p.images.length === 0) continue;

        const newImages = [];
        let projectNeedsMigration = false;

        for (const img of p.images) {
          // Skip if already a GridFS URL
          if (img.startsWith('/api/images/')) {
            newImages.push(img);
            continue;
          }

          projectNeedsMigration = true;

          // Handle base64 data URIs
          if (img.startsWith('data:image')) {
            const gridFSId = await uploadBase64ToGridFS(img, `project_${p._id}_migrated.png`);
            if (gridFSId) {
              newImages.push(imageUrl(gridFSId));
            } else {
              newImages.push(img); // Keep old if failed
              failedCount++;
            }
          }
          // Handle external URLs (Imgur, Discord CDN, etc.)
          else if (img.startsWith('http')) {
            const gridFSId = await uploadImageToGridFS(img, `project_${p._id}_migrated.png`);
            if (gridFSId) {
              newImages.push(imageUrl(gridFSId));
            } else {
              newImages.push(img); // Keep old if failed
              failedCount++;
            }
          }
          else {
            newImages.push(img); // Unknown format, keep as-is
          }
        }

        if (projectNeedsMigration) {
          await db.collection('projects').updateOne({ _id: p._id }, { $set: { images: newImages } });
          migratedCount++;
        }
      }

      // --- Migrate Reviews ---
      const allReviews = await db.collection('reviews').find({}).toArray();

      for (const r of allReviews) {
        if (!r.image) continue;

        // Skip if already a GridFS URL
        if (r.image.startsWith('/api/images/')) continue;

        // Handle base64 data URIs
        if (r.image.startsWith('data:image')) {
          const gridFSId = await uploadBase64ToGridFS(r.image, `review_${r._id}_migrated.png`);
          if (gridFSId) {
            await db.collection('reviews').updateOne({ _id: r._id }, { $set: { image: imageUrl(gridFSId) } });
            migratedCount++;
          } else {
            failedCount++;
          }
        }
        // Handle external URLs (Imgur, Discord CDN, etc.)
        else if (r.image.startsWith('http')) {
          const gridFSId = await uploadImageToGridFS(r.image, `review_${r._id}_migrated.png`);
          if (gridFSId) {
            await db.collection('reviews').updateOne({ _id: r._id }, { $set: { image: imageUrl(gridFSId) } });
            migratedCount++;
          } else {
            failedCount++;
          }
        }
      }

      await interaction.editReply(
        `✅ **Migration Complete!**\n` +
        `• Migrated: **${migratedCount}** items to permanent GridFS storage\n` +
        `• Failed: **${failedCount}** items\n\n` +
        `Images are now stored permanently in your MongoDB and will never expire! 🎉`
      );
    } catch (err) {
      console.error('Migration Error:', err);
      await interaction.editReply(`❌ Migration failed: ${err.message}`).catch(() => {});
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