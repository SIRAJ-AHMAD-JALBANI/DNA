require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const sanitizeHtml = require('sanitize-html');
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const { createResearchRouter } = require('./research/router');
const { requireJwtSecret, signAuthToken, verifyAuthToken, getAuthToken } = require('./auth');

requireJwtSecret();

const app = express();
const prisma = new PrismaClient();
const PORT = process.env.PORT || 4000;

app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json());

const apiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: (req) => req.method === 'OPTIONS',
  message: { error: 'Too many requests. Please try again later.' },
});
const authenticationRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: 'Too many sign-in attempts. Please try again later.' },
});
const registrationRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many scholar applications from this address. Please try again later.' },
});
app.use('/api', apiRateLimit);

const authSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

const scholarSignupSchema = authSchema.extend({
  name: z.string().trim().min(2).max(100),
  institution: z.string().trim().min(2).max(160),
  expertise: z.string().trim().min(2).max(160),
  bio: z.string().trim().min(20).max(1200),
  orcid: z.string().url().optional().or(z.literal('')),
  linkedinUrl: z.string().url().optional().or(z.literal('')),
  verificationProof: z.string().url().optional().or(z.literal('')),
});

const articleSchema = z.object({
  title: z.string().trim().min(8).max(180),
  excerpt: z.string().trim().max(400).optional().or(z.literal('')),
  content: z.string().trim().min(50),
  featuredImage: z.string().url().optional().or(z.literal('')),
  seoTitle: z.string().trim().max(180).optional().or(z.literal('')),
  seoDescription: z.string().trim().max(320).optional().or(z.literal('')),
  categoryId: z.number().int().positive().optional(),
});

const videoSchema = z.object({
  title: z.string().trim().min(5).max(180),
  description: z.string().trim().max(500).optional().or(z.literal('')),
  sourceType: z.enum(['YOUTUBE', 'CLOUDFLARE']),
  youtubeUrl: z.string().url().optional().or(z.literal('')),
  cloudflareVideoId: z.string().trim().max(180).optional().or(z.literal('')),
  thumbnailUrl: z.string().url().optional().or(z.literal('')),
});

const commentSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().email(),
  content: z.string().trim().min(3).max(1000),
});

const newsletterSchema = z.object({
  email: z.string().email(),
  consent: z.literal(true),
});

const videoTopics = [
  { slug: 'dna-storage-basics', label: 'DNA storage basics', search: 'DNA data storage explained' },
  { slug: 'encoding-decoding', label: 'Encoding and decoding', search: 'DNA data storage encoding decoding' },
  { slug: 'synthesis-sequencing', label: 'Synthesis and sequencing', search: 'DNA data storage synthesis sequencing' },
  { slug: 'error-correction', label: 'Error correction', search: 'DNA storage error correction' },
  { slug: 'archival-storage', label: 'Archival storage', search: 'DNA archival data storage' },
  { slug: 'research-breakthroughs', label: 'Research breakthroughs', search: 'DNA data storage research' },
];

function createToken(user) {
  return signAuthToken(user);
}

function setAuthCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `dna_token=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800${secure}`);
}

function getToken(req) {
  return getAuthToken(req);
}

function requireAuth(req, res, next) {
  const token = getToken(req);
  if (!token) return res.status(401).json({ error: 'Authentication required.' });

  try {
    req.auth = verifyAuthToken(token);
    next();
  } catch {
    res.status(401).json({ error: 'Your session is invalid or expired.' });
  }
}

function requireAdmin(req, res, next) {
  if (req.auth?.role !== 'ADMIN') return res.status(403).json({ error: 'Admin access required.' });
  next();
}

function requireContributor(req, res, next) {
  if (!['ADMIN', 'SCHOLAR'].includes(req.auth?.role)) return res.status(403).json({ error: 'Scholar access required.' });
  next();
}

function createSlug(title) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function cleanArticleContent(content) {
  return sanitizeHtml(content, {
    allowedTags: ['p', 'h2', 'h3', 'strong', 'em', 'ul', 'ol', 'li', 'blockquote', 'a', 'br'],
    allowedAttributes: { a: ['href', 'target', 'rel'] },
    allowedSchemes: ['http', 'https', 'mailto'],
  });
}

function getYoutubeId(value) {
  try {
    const url = new URL(value);
    if (url.hostname === 'youtu.be') return url.pathname.slice(1).split('/')[0] || null;
    if (url.hostname.endsWith('youtube.com')) return url.searchParams.get('v') || url.pathname.split('/').pop() || null;
  } catch {
    return null;
  }
  return null;
}

function getVideoEmbed(video) {
  if (video.sourceType === 'CLOUDFLARE' && video.cloudflareVideoId) return `https://iframe.videodelivery.net/${video.cloudflareVideoId}`;
  const youtubeId = video.youtubeUrl ? getYoutubeId(video.youtubeUrl) : null;
  return youtubeId ? `https://www.youtube.com/embed/${youtubeId}` : null;
}

app.post('/api/auth/register-scholar', registrationRateLimit, async (req, res) => {
  const result = scholarSignupSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Please provide valid scholar details.', details: result.error.flatten().fieldErrors });

  const { email, password, name, institution, expertise, bio, orcid, linkedinUrl, verificationProof } = result.data;
  const normalizedEmail = email.toLowerCase();

  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        passwordHash,
        role: 'SCHOLAR',
        status: 'PENDING',
        scholarProfile: {
          create: { institution, expertise, bio, orcid, linkedinUrl, verificationProof },
        },
      },
      select: { id: true, name: true, email: true, status: true, scholarProfile: true },
    });

    res.status(201).json({ message: 'Scholar application submitted for review.', user });
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ error: 'An account with this email already exists.' });
    console.error(error);
    res.status(500).json({ error: 'Unable to submit scholar application.' });
  }
});

app.post('/api/auth/login', authenticationRateLimit, async (req, res) => {
  const result = authSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Enter a valid email and password.' });

  const user = await prisma.user.findUnique({ where: { email: result.data.email.toLowerCase() } });
  const passwordMatches = user && await bcrypt.compare(result.data.password, user.passwordHash);
  if (!user || !passwordMatches) return res.status(401).json({ error: 'Invalid email or password.' });
  if (user.status !== 'APPROVED') return res.status(403).json({ error: `Your account is ${user.status.toLowerCase()}.` });

  setAuthCookie(res, createToken(user));
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

app.post('/api/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', 'dna_token=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax');
  res.status(204).end();
});

app.get('/api/auth/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: Number(req.auth.sub) },
    select: { id: true, name: true, email: true, role: true, status: true, scholarProfile: true },
  });
  if (!user) return res.status(401).json({ error: 'User account not found.' });
  res.json({ user });
});

app.get('/api/admin/scholars/pending', requireAuth, requireAdmin, async (req, res) => {
  const scholars = await prisma.user.findMany({
    where: { role: 'SCHOLAR', status: 'PENDING' },
    select: { id: true, name: true, email: true, createdAt: true, scholarProfile: true },
    orderBy: { createdAt: 'asc' },
  });
  res.json({ scholars });
});

app.patch('/api/admin/scholars/:id/approve', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid scholar id.' });

  const scholar = await prisma.user.update({
    where: { id },
    data: { status: 'APPROVED', scholarProfile: { update: { approvalStatus: 'APPROVED' } } },
    select: { id: true, name: true, email: true, status: true },
  });
  res.json({ message: 'Scholar approved.', scholar });
});

app.patch('/api/admin/scholars/:id/reject', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid scholar id.' });

  const scholar = await prisma.user.update({
    where: { id },
    data: { status: 'REJECTED', scholarProfile: { update: { approvalStatus: 'REJECTED' } } },
    select: { id: true, name: true, email: true, status: true },
  });
  res.json({ message: 'Scholar application rejected.', scholar });
});

app.get('/api/scholars', async (req, res) => {
  const scholars = await prisma.user.findMany({
    where: { role: 'SCHOLAR', status: 'APPROVED' },
    select: { id: true, name: true, scholarProfile: { select: { institution: true, expertise: true, bio: true, photoUrl: true } } },
    orderBy: { name: 'asc' },
  });
  res.json({ scholars });
});

app.get('/api/scholars/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid scholar id.' });
  const scholar = await prisma.user.findFirst({
    where: { id, role: 'SCHOLAR', status: 'APPROVED' },
    select: {
      id: true, name: true,
      scholarProfile: { select: { institution: true, expertise: true, bio: true, photoUrl: true, orcid: true, linkedinUrl: true } },
      articles: { where: { status: 'PUBLISHED' }, select: { id: true, title: true, slug: true, excerpt: true, publishedAt: true }, orderBy: { publishedAt: 'desc' } },
    },
  });
  if (!scholar) return res.status(404).json({ error: 'Scholar not found.' });
  res.json({ scholar });
});

app.get('/api/articles', async (req, res) => {
  const query = String(req.query.q || '').trim();
  const category = String(req.query.category || '').trim();
  const articles = await prisma.article.findMany({
    where: {
      status: 'PUBLISHED',
      ...(query ? { OR: [{ title: { contains: query, mode: 'insensitive' } }, { excerpt: { contains: query, mode: 'insensitive' } }] } : {}),
      ...(category ? { category: { slug: category } } : {}),
    },
    select: {
      id: true, title: true, slug: true, excerpt: true, featuredImage: true, publishedAt: true,
      author: { select: { name: true } }, category: { select: { name: true, slug: true } },
    },
    orderBy: { publishedAt: 'desc' },
  });
  res.json({ articles });
});

app.get('/api/categories', async (req, res) => {
  const categories = await prisma.category.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, slug: true } });
  res.json({ categories });
});

app.get('/api/articles/:slug', async (req, res) => {
  const article = await prisma.article.findFirst({
    where: { slug: req.params.slug, status: 'PUBLISHED' },
    include: {
      author: { select: { name: true, scholarProfile: { select: { institution: true, expertise: true, bio: true, photoUrl: true } } } },
      category: true,
      comments: { where: { status: 'APPROVED' }, select: { id: true, name: true, content: true, createdAt: true }, orderBy: { createdAt: 'desc' } },
    },
  });
  if (!article) return res.status(404).json({ error: 'Article not found.' });
  res.json({ article });
});

app.post('/api/articles/:id/comments', async (req, res) => {
  const result = commentSchema.safeParse(req.body);
  const articleId = Number(req.params.id);
  if (!Number.isInteger(articleId)) return res.status(400).json({ error: 'Invalid article id.' });
  if (!result.success) return res.status(400).json({ error: 'Please provide a valid name, email, and comment.' });

  const article = await prisma.article.findFirst({ where: { id: articleId, status: 'PUBLISHED' }, select: { id: true } });
  if (!article) return res.status(404).json({ error: 'Article not found.' });

  const comment = await prisma.comment.create({
    data: { articleId, name: result.data.name, email: result.data.email.toLowerCase(), content: sanitizeHtml(result.data.content, { allowedTags: [], allowedAttributes: {} }) },
    select: { id: true, name: true, content: true, status: true, createdAt: true },
  });
  res.status(201).json({ message: 'Comment submitted for moderation.', comment });
});

app.post('/api/newsletter/subscribe', async (req, res) => {
  const result = newsletterSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'A valid email and consent are required.' });

  try {
    await prisma.newsletterSubscriber.upsert({
      where: { email: result.data.email.toLowerCase() },
      update: { consent: true, status: 'ACTIVE' },
      create: { email: result.data.email.toLowerCase(), consent: true, status: 'ACTIVE' },
    });
    res.status(201).json({ message: 'You are subscribed to the newsletter.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Unable to subscribe right now.' });
  }
});

app.get('/api/admin/comments', requireAuth, requireAdmin, async (req, res) => {
  const comments = await prisma.comment.findMany({
    where: { status: 'PENDING' },
    include: { article: { select: { id: true, title: true, slug: true } } },
    orderBy: { createdAt: 'asc' },
  });
  res.json({ comments });
});

app.patch('/api/admin/comments/:id/:action', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  const status = req.params.action === 'approve' ? 'APPROVED' : req.params.action === 'reject' ? 'REJECTED' : null;
  if (!Number.isInteger(id) || !status) return res.status(400).json({ error: 'Invalid comment action.' });
  const comment = await prisma.comment.update({ where: { id }, data: { status }, select: { id: true, status: true } });
  res.json({ message: `Comment ${status.toLowerCase()}.`, comment });
});

app.get('/api/admin/newsletter/subscribers', requireAuth, requireAdmin, async (req, res) => {
  const subscribers = await prisma.newsletterSubscriber.findMany({ orderBy: { subscribedAt: 'desc' } });
  res.json({ subscribers });
});

app.post('/api/articles', requireAuth, requireContributor, async (req, res) => {
  const result = articleSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Please provide valid article details.', details: result.error.flatten().fieldErrors });

  const data = result.data;
  const slug = `${createSlug(data.title)}-${Date.now()}`;
  const article = await prisma.article.create({
    data: {
      ...data,
      content: cleanArticleContent(data.content),
      excerpt: data.excerpt || null,
      featuredImage: data.featuredImage || null,
      seoTitle: data.seoTitle || null,
      seoDescription: data.seoDescription || null,
      slug,
      authorId: Number(req.auth.sub),
      status: req.auth.role === 'ADMIN' ? 'PUBLISHED' : 'SUBMITTED',
      publishedAt: req.auth.role === 'ADMIN' ? new Date() : null,
    },
    select: { id: true, title: true, slug: true, status: true, publishedAt: true },
  });
  res.status(201).json({ message: 'Article saved.', article });
});

app.get('/api/admin/articles', requireAuth, requireAdmin, async (req, res) => {
  const articles = await prisma.article.findMany({
    include: { author: { select: { name: true, email: true } }, category: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ articles });
});

app.patch('/api/admin/articles/:id/publish', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid article id.' });
  const article = await prisma.article.update({
    where: { id },
    data: { status: 'PUBLISHED', publishedAt: new Date() },
    select: { id: true, title: true, slug: true, status: true, publishedAt: true },
  });
  res.json({ message: 'Article published.', article });
});

app.patch('/api/admin/articles/:id/archive', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid article id.' });
  const article = await prisma.article.update({ where: { id }, data: { status: 'ARCHIVED' } });
  res.json({ message: 'Article archived.', article: { id: article.id, status: article.status } });
});

app.get('/api/videos', async (req, res) => {
  const videos = await prisma.video.findMany({
    where: { status: 'PUBLISHED' },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ videos: videos.map((video) => ({ ...video, embedUrl: getVideoEmbed(video) })) });
});

app.get('/api/videos/topics', (req, res) => {
  res.json({ topics: videoTopics.map(({ slug, label }) => ({ slug, label })) });
});

app.get('/api/videos/search', async (req, res) => {
  const topic = videoTopics.find((item) => item.slug === String(req.query.topic || ''));
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!topic) return res.status(400).json({ error: 'Choose one of the approved DNA data storage topics.' });
  if (!apiKey) return res.status(503).json({ error: 'YouTube search is not configured yet. Add YOUTUBE_API_KEY to server/.env.' });

  const params = new URLSearchParams({
    part: 'snippet',
    q: topic.search,
    type: 'video',
    maxResults: '12',
    safeSearch: 'strict',
    key: apiKey,
  });
  const response = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`);
  if (!response.ok) return res.status(502).json({ error: 'YouTube search is temporarily unavailable.' });
  const data = await response.json();
  res.json({ results: (data.items || []).map((item) => ({
    youtubeId: item.id.videoId,
    title: item.snippet.title,
    description: item.snippet.description,
    channelTitle: item.snippet.channelTitle,
    publishedAt: item.snippet.publishedAt,
    thumbnailUrl: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.default?.url,
    youtubeUrl: `https://www.youtube.com/watch?v=${item.id.videoId}`,
  })) });
});

app.get('/api/videos/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid video id.' });
  const video = await prisma.video.findFirst({ where: { id, status: 'PUBLISHED' } });
  if (!video) return res.status(404).json({ error: 'Video not found.' });
  res.json({ video: { ...video, embedUrl: getVideoEmbed(video) } });
});

app.post('/api/admin/videos', requireAuth, requireAdmin, async (req, res) => {
  const result = videoSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Please provide valid video details.', details: result.error.flatten().fieldErrors });

  const data = result.data;
  if (data.sourceType === 'YOUTUBE' && !getYoutubeId(data.youtubeUrl || '')) return res.status(400).json({ error: 'Enter a valid YouTube URL.' });
  if (data.sourceType === 'CLOUDFLARE' && !data.cloudflareVideoId) return res.status(400).json({ error: 'Enter a Cloudflare Stream video ID.' });

  const video = await prisma.video.create({
    data: {
      title: data.title,
      description: data.description || null,
      sourceType: data.sourceType,
      youtubeUrl: data.sourceType === 'YOUTUBE' ? data.youtubeUrl : null,
      cloudflareVideoId: data.sourceType === 'CLOUDFLARE' ? data.cloudflareVideoId : null,
      thumbnailUrl: data.thumbnailUrl || null,
      status: 'PUBLISHED',
    },
  });
  res.status(201).json({ message: 'Video published.', video: { ...video, embedUrl: getVideoEmbed(video) } });
});

app.get('/api/admin/videos', requireAuth, requireAdmin, async (req, res) => {
  const videos = await prisma.video.findMany({ orderBy: { createdAt: 'desc' } });
  res.json({ videos: videos.map((video) => ({ ...video, embedUrl: getVideoEmbed(video) })) });
});

app.patch('/api/admin/videos/:id/archive', requireAuth, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Invalid video id.' });
  const video = await prisma.video.update({ where: { id }, data: { status: 'ARCHIVED' } });
  res.json({ message: 'Video archived.', video: { id: video.id, status: video.status } });
});

app.get('/api/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', message: 'Server is running', db: 'connected' });
  } catch (error) {
    res.json({ status: 'ok', message: 'Server is running', db: 'disconnected' });
  }
});

app.get('/api/test', (req, res) => {
  res.json({ message: 'DNA as Data Storage API is live.' });
});

app.use('/api/research', createResearchRouter(prisma));

app.use((error, req, res, next) => {
  if (error?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'The maximum supported upload size is 10 MB.' });
  }
  if (error?.code === 'LIMIT_FILE_COUNT' || error?.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({ error: 'Upload exactly one supported file.' });
  }
  if (error instanceof multer.MulterError) {
    return res.status(400).json({ error: error.message });
  }
  console.error(error);
  res.status(error.status || 500).json({ error: error.message || 'Unexpected server error.' });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

module.exports = { app, prisma };
