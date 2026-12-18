/**
 * ============================================================================
 *  ANIVIO — Complete Production-Grade Backend API Server (server.js)
 *  Audited & 100% Aligned with Anivio Flutter v8.7 (All 42 Dart Files)
 * ============================================================================
 *  Quick Start:
 *    npm init -y
 *    npm install express cors
 *    node server.js
 *
 *  Environment Variables (optional):
 *    PORT=4000
 *    JWT_SECRET=change-this-strong-secret-in-production
 *    ADMIN_USER=admin@anivio.app
 *    ADMIN_PASS=Anivio@2026
 *    GOOGLE_CLIENT_ID=your-google-oauth-client-id.apps.googleusercontent.com
 *    DB_FILE=./data/anivio-db.json
 *    BACKUP_DIR=./data/backups
 * ============================================================================
 */

'use strict';

const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
let MongoClient = null;
try {
  ({ MongoClient } = require('mongodb'));
} catch {
  console.warn('[Anivio MongoDB] حزمة mongodb غير مثبتة — شغّل: npm install express cors mongodb');
}

process.on('unhandledRejection', (err) => {
  console.error('[Anivio UnhandledRejection]', err?.message || err);
});
process.on('uncaughtException', (err) => {
  console.error('[Anivio UncaughtException]', err?.message || err);
});

// ============================================================================
// 1. CONFIGURATION & CONSTANTS
// ============================================================================
// ============================================================================
//  إعدادات تحديث التطبيق (عدّل هذه القيم فقط عند كل إصدار جديد)
// ============================================================================
const APP_UPDATE_CONFIG = Object.freeze({
  // عند كل تحديث جديد: ارفع latest_version (مثلاً 1.2.1 أو 1.3.0) وارفع build_number (+1)
  latest_version: '1.2.1',
  build_number: 26,
  download_url: 'https://github.com/anime-creteive/anivio-releases/releases/download/v1.2.1/anivio-release.apk',
  force_update: false,
  notes: 'تحسينات في الأداء وسلاسة التصفح وإصلاحات عامة.',
});

// سجل المشغلات الـ105 (نفس سجل التطبيق بما فيه uqload وdoodstream؛
// السيرفر يقبل أي playerId، والقائمة خانات لوحة الويب والتحقق)
const PLAYER_IDS = Object.freeze([
  'mp4plus', 'anafast', 'streamzo', 'anaplayer', 'vidmoly', 'arabhd', 'estream', 'okhd', 'film77', 'cimanow', 'vidtube', 'updown', '1vid', 'cybervynx', 'mp4upload', 'vdesk', 'vidspeed', 'vidoba', 'cdnplus', 'ok.ru', 'youdbox', 'filemoon', 'mixdrop', 'fembed', 'voe', 'streamwish', 'vidshare', 'vidbm', 'extreamnow', 'ryderjet', 'hgcloud', 'streamhide', 'lulustream', 'byse', 'upzur', 'vk', 'abstream', 'uptostream', 'streamtape', 'firestream', 'okstream', 'vidara', 'streamhls', 'upnshare', 'abyssplayer', 'listeamed', 'dintezuvio', 'uploady', 'goodstream', 'vinovo', 'contentst', 'earnvids', 'upbolt', 'hexload', 'ghbrisk', 'wishfast', 'sfastwish', 'jodwish', 'sbanh', 'sbchill', 'sbbrisk', 'viewsb', 'sblongvu', 'likessb', 'sbsonic', 'hailindihg', 'filelions', 'fviplions', 'vidhidepro', 'hglink', 'gradehgplus', 'yonaplay', 'rakufy', 'soraplay', 'burstcloud', 'dailymotion', 'rutube', 'sibnet', 'yourupload', 'hqq', 'megamax', '4shared', 'vidyard', 'videas', 'michi', 'iplayerhls', '4meplayer', 'highload', 'vidrco', 'mega', 'videa', 'embedwish', 'wishembed', 'mwish', 'dwish', 'flaswish', 'kswplayer', 'strwish', 'awish', 'streamhg', 'vidhidevip', 'vidhidepre', 'smoothpre', 'uqload', 'doodstream',
]);

const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.JWT_SECRET || 'anivio_dev_secret_change_in_production_2026';
const ADMIN_EMAIL = (process.env.ADMIN_USER || 'admin@anivio.app').toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASS || 'Anivio@2026';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'data', 'anivio-db.json');
const BACKUP_DIR = process.env.BACKUP_DIR || path.join(__dirname, 'data', 'backups');
const MONGODB_DB_NAME = process.env.MONGODB_DB_NAME || 'anivio';

const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const ONLINE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const DAY_MS = 24 * 60 * 60 * 1000;

const VALID_THEMES = new Set([
  'auto', 'obsidian', 'ocean', 'graphite', 'ash', 'azure',
  'emerald', 'crimson', 'solar', 'sakura', 'paper', 'sand', 'mist',
]);
const VALID_ACCENTS = new Set([
  'theme', 'crimson', 'amber', 'jade', 'indigo', 'pink', 'cyan', 'violet',
]);
const VALID_POST_TYPES = new Set(['discussion', 'review', 'theory', 'announcement']);
const VALID_NOTIF_CATEGORIES = new Set(['episode', 'system']);
const VALID_DOWNLOAD_STATUSES = new Set([
  'queued', 'downloading', 'paused', 'completed', 'failed', 'canceled',
]);
const VALID_STATUS_LISTS = new Set(['watching', 'plan', 'favorites', 'completed']);
const RESERVED_USERNAMES = new Set(['admin', 'administrator', 'root', 'system', 'anivio', 'support']);
const SCHEDULE_DAYS = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const app = express();
app.disable('x-powered-by');
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ============================================================================
// 2. SECURITY, CRYPTO, RATE LIMITING & HELPERS
// ============================================================================
const uid = (prefix = 'id') => `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
const nowIso = () => new Date().toISOString();
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

function isSafeKey(key) {
  return typeof key === 'string' && key.length > 0 && key.length <= 120 && !UNSAFE_KEYS.has(key);
}

function hashPassword(password, existingSalt = null) {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string' || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const stored = Buffer.from(keyHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const now = Date.now();
  const body = Buffer.from(JSON.stringify({
    ...payload,
    iat: now,
    exp: now + TOKEN_TTL_MS,
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

function verifyToken(token) {
  try {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (decoded.exp && Date.now() > decoded.exp) return null;
    return decoded;
  } catch {
    return null;
  }
}

function formatTimeAgoAr(isoDate) {
  if (!isoDate) return 'الآن';
  const diffMs = Math.max(0, Date.now() - new Date(isoDate).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'الآن';
  if (mins < 60) return `منذ ${mins} د`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `منذ ${hours} س`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'أمس';
  if (days < 7) return `منذ ${days} أيام`;
  return `منذ ${Math.floor(days / 7)} أسبوع`;
}

function computeNotifGroupLabel(isoDate) {
  if (!isoDate) return 'اليوم';
  const diffDays = Math.floor(Math.max(0, Date.now() - new Date(isoDate).getTime()) / DAY_MS);
  if (diffDays === 0) return 'اليوم';
  if (diffDays === 1) return 'أمس';
  if (diffDays < 7) return 'هذا الأسبوع';
  return 'أقدم';
}

function normalizeUsername(raw, fallbackPrefix = 'user') {
  const cleaned = String(raw || '').trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_.\u0600-\u06FF]/g, '');
  if (!cleaned) return `${fallbackPrefix}_${crypto.randomBytes(3).toString('hex')}`;
  return cleaned.slice(0, 32);
}

// Simple in-memory rate limiter for auth routes
const rateBuckets = new Map();
function rateLimit(maxRequests = 30, windowMs = 60000) {
  return (req, res, next) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const entry = rateBuckets.get(key) || { count: 0, resetAt: now + windowMs };
    if (now > entry.resetAt) {
      entry.count = 0;
      entry.resetAt = now + windowMs;
    }
    entry.count += 1;
    rateBuckets.set(key, entry);
    if (entry.count > maxRequests) {
      return res.status(429).json({ error: 'طلبات كثيرة جداً، حاول لاحقاً' });
    }
    return next();
  };
}

// ============================================================================
// 3. DATABASE SCHEMA, SEED DATA & ATOMIC PERSISTENCE
// ============================================================================
function buildEpisodeList(prefix, count, baseTitle, baseUrl, embedUrl) {
  return Array.from({ length: count }, (_, idx) => {
    const num = idx + 1;
    return {
      id: `${prefix}_ep_${num}`,
      seasonNumber: 1,
      number: num,
      titleAr: `${baseTitle} — الحلقة ${num}`,
      durationMin: 24,
      thumbnailUrl: '',
      servers: [
        {
          id: `${prefix}_s${num}_1`,
          name: 'سيرفر Anivio السريع',
          quality: '1080p',
          url: baseUrl,
          isWebEmbed: false,
          referer: '',
        },
        {
          id: `${prefix}_s${num}_2`,
          name: 'سيرفر Anivio HD',
          quality: '720p',
          url: baseUrl,
          isWebEmbed: false,
          referer: '',
        },
        {
          id: `${prefix}_s${num}_3`,
          name: 'سيرفر احتياطي (تضمين)',
          quality: '480p',
          url: embedUrl || baseUrl,
          isWebEmbed: true,
          referer: 'https://anivio.app',
        },
      ],
    };
  });
}

function createInitialDb() {
  const now = nowIso();
  const sampleMp4 = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';
  const sampleMp4Alt = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4';

  const adminUser = {
    id: 'user_admin_1',
    role: 'admin',
    isGuest: false,
    email: ADMIN_EMAIL,
    passwordHash: hashPassword(ADMIN_PASSWORD),
    tokenVersion: 1,
    displayName: 'إدارة Anivio',
    username: 'anivio_admin',
    bio: 'المشرف العام لمنصة Anivio',
    phone: '',
    country: 'المغرب',
    photoUrl: null,
    coverUrl: null,
    avatarPreset: 0,
    coverPreset: 0,
    avatarColorValues: [0xFFE11D48, 0xFF9333EA],
    badge: 'مدير',
    isBanned: false,
    banReason: '',
    isOnline: true,
    totalLogins: 12,
    device: 'Android 15 · Anivio Admin',
    appVersion: '1.2.0',
    joinedAt: now,
    lastSeenAt: now,
    lastLoginAt: now,
    preferences: { themeId: 'obsidian', accentId: 'crimson', fontScale: 0.80 },
    notificationSettings: { episodes: true, system: true, community: true },
    deviceTokens: [],
    followers: ['user_demo_1'],
    following: ['user_demo_1'],
    favorites: ['solo_leveling', 'aot_final'],
    likes: ['solo_leveling'],
    recommendations: ['solo_leveling', 'aot_final'],
    watchLater: ['interstellar_movie'],
    statusLists: {
      watching: ['solo_leveling'],
      plan: ['interstellar_movie'],
      favorites: ['solo_leveling', 'aot_final'],
      completed: ['aot_final'],
    },
    ratings: { solo_leveling: 10, aot_final: 10 },
    remindedWorkIds: ['solo_leveling'],
    recentSearches: ['سولو ليفلينغ', 'هجوم العمالقة'],
    watchHistory: [
      {
        workId: 'solo_leveling',
        episodeIndex: 7,
        episodeId: 'sl_ep_8',
        seasonNumber: 1,
        progress: 0.68,
        positionLabel: '16:15 / 24:00',
        watchedMinutes: 16,
        updatedAt: now,
      },
    ],
    customLists: [
      {
        id: 'list_top_picks',
        name: 'أفضل الأعمال عندي',
        emoji: '🔥',
        workIds: ['solo_leveling', 'aot_final'],
        createdAt: now,
      },
    ],
    downloads: [],
    notifications: [
      {
        id: 'notif_welcome_admin',
        category: 'system',
        title: 'مرحباً بك في Anivio',
        body: 'تم تفعيل حساب الإدارة بنجاح وتجهيز جميع المسارات.',
        isRead: false,
        workId: null,
        episodeIndex: null,
        openPlayerDirectly: false,
        createdAt: now,
      },
    ],
    deletedNotifications: [],
    activities: [
      {
        id: uid('act'),
        category: 'login',
        actionLabel: 'تسجيل دخول',
        targetTitle: 'لوحة التحكم',
        createdAt: now,
      },
    ],
  };

  const demoUser = {
    id: 'user_demo_1',
    role: 'user',
    isGuest: false,
    email: 'demo@anivio.app',
    passwordHash: hashPassword('123456'),
    tokenVersion: 1,
    displayName: 'أوتاكو Anivio',
    username: 'anivio_fan',
    bio: 'عاشق للأنمي والمسلسلات والأفلام',
    phone: '',
    country: 'المغرب',
    photoUrl: null,
    coverUrl: null,
    avatarPreset: 2,
    coverPreset: 1,
    avatarColorValues: [0xFF2563EB, 0xFF06B6D4],
    badge: 'عضو مميز',
    isBanned: false,
    banReason: '',
    isOnline: false,
    totalLogins: 5,
    device: 'Android 14 · Pixel',
    appVersion: '1.2.0',
    joinedAt: now,
    lastSeenAt: now,
    lastLoginAt: now,
    preferences: { themeId: 'obsidian', accentId: 'crimson', fontScale: 0.80 },
    notificationSettings: { episodes: true, system: true, community: true },
    deviceTokens: [],
    followers: ['user_admin_1'],
    following: ['user_admin_1'],
    favorites: ['solo_leveling'],
    likes: ['solo_leveling'],
    recommendations: ['solo_leveling'],
    watchLater: ['dark_series'],
    statusLists: {
      watching: ['solo_leveling'],
      plan: ['dark_series'],
      favorites: ['solo_leveling'],
      completed: [],
    },
    ratings: { solo_leveling: 9 },
    remindedWorkIds: ['solo_leveling'],
    recentSearches: ['سولو ليفلينغ'],
    watchHistory: [
      {
        workId: 'solo_leveling',
        episodeIndex: 0,
        episodeId: 'sl_ep_1',
        seasonNumber: 1,
        progress: 0.45,
        positionLabel: '10:48 / 24:00',
        watchedMinutes: 11,
        updatedAt: now,
      },
    ],
    customLists: [],
    downloads: [],
    notifications: [
      {
        id: 'notif_ep_sl_8',
        category: 'episode',
        title: 'حلقة جديدة متاحة الآن',
        body: 'تمت إضافة الحلقة 8 من سولو ليفلينغ: النهوض من الظل بجودة 1080p.',
        isRead: false,
        workId: 'solo_leveling',
        episodeIndex: 7,
        openPlayerDirectly: true,
        createdAt: now,
      },
    ],
    deletedNotifications: [],
    activities: [
      {
        id: uid('act'),
        category: 'watch',
        actionLabel: 'شاهد حلقة',
        targetTitle: 'سولو ليفلينغ — الحلقة 1',
        createdAt: now,
      },
    ],
  };

  const works = [
    {
      id: 'solo_leveling',
      type: 'anime',
      titleAr: 'سولو ليفلينغ: النهوض من الظل',
      titleEn: 'Solo Leveling: Arise from the Shadow',
      overviewAr: 'بعد أن أصبح صياد الظل الأقوى، يواصل سونغ جين-وو رحلته في مواجهة أخطر الزنزانات والملوك.',
      posterUrl: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=600',
      bannerUrl: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=1200',
      year: 2025,
      rating: 9.4,
      ratingCount: 1842,
      views: 482000,
      likes: 41200,
      genres: ['أكشن', 'فانتازيا', 'مغامرة'],
      isFeatured: true,
      isOngoing: true,
      isUpcoming: false,
      isDubbed: false,
      comingSoonLabelAr: null,
      releaseDayAr: 'السبت',
      releaseTimeAr: '20:00',
      createdAt: now,
      episodes: buildEpisodeList('sl', 8, 'النهوض من الظل', sampleMp4, sampleMp4),
    },
    {
      id: 'aot_final',
      type: 'anime',
      titleAr: 'هجوم العمالقة',
      titleEn: 'Attack on Titan',
      overviewAr: 'في عالم تحاصره العمالقة، يخوض إيرين ييغر وفيلق الاستطلاع معركة مصيرية لكشف الحقيقة خلف الأسوار.',
      posterUrl: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?w=600',
      bannerUrl: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?w=1200',
      year: 2023,
      rating: 9.5,
      ratingCount: 5200,
      views: 920000,
      likes: 88500,
      genres: ['أكشن', 'دراما', 'فانتازيا'],
      isFeatured: true,
      isOngoing: false,
      isUpcoming: false,
      isDubbed: true,
      comingSoonLabelAr: null,
      releaseDayAr: null,
      releaseTimeAr: null,
      createdAt: now,
      episodes: buildEpisodeList('aot', 16, 'هجوم العمالقة', sampleMp4Alt, sampleMp4Alt),
    },
    {
      id: 'dark_series',
      type: 'series',
      titleAr: 'الظلام',
      titleEn: 'Dark',
      overviewAr: 'اختفاء طفلين في بلدة ألمانية يكشف أسرار أربع عائلات متشابكة عبر الزمن.',
      posterUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=600',
      bannerUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1200',
      year: 2020,
      rating: 9.1,
      ratingCount: 3100,
      views: 540000,
      likes: 49000,
      genres: ['غموض', 'خيال علمي', 'إثارة'],
      isFeatured: true,
      isOngoing: false,
      isUpcoming: false,
      isDubbed: false,
      comingSoonLabelAr: null,
      releaseDayAr: 'الأربعاء',
      releaseTimeAr: '22:00',
      createdAt: now,
      episodes: buildEpisodeList('dark', 10, 'أسرار فيندن', sampleMp4, sampleMp4),
    },
    {
      id: 'interstellar_movie',
      type: 'movie',
      titleAr: 'بين النجوم',
      titleEn: 'Interstellar',
      overviewAr: 'رحلة ملحمية عبر ثقب دودي في الفضاء للبحث عن كوكب جديد ينقذ مستقبل البشرية.',
      posterUrl: 'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?w=600',
      bannerUrl: 'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?w=1200',
      year: 2014,
      rating: 9.3,
      ratingCount: 4120,
      views: 690000,
      likes: 62000,
      genres: ['خيال علمي', 'دراما', 'مغامرة'],
      isFeatured: true,
      isOngoing: false,
      isUpcoming: false,
      isDubbed: true,
      comingSoonLabelAr: null,
      releaseDayAr: null,
      releaseTimeAr: null,
      createdAt: now,
      episodes: buildEpisodeList('int', 1, 'الفيلم الكامل', sampleMp4, sampleMp4),
    },
    {
      id: 'demon_slayer_infinity',
      type: 'movie',
      titleAr: 'قاتل الشياطين: قلعة اللانهاية',
      titleEn: 'Demon Slayer: Infinity Castle',
      overviewAr: 'المواجهة الكبرى داخل قلعة اللانهاية بين الهاشيرا والأقمار العليا.',
      posterUrl: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=600',
      bannerUrl: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?w=1200',
      year: 2026,
      rating: 9.6,
      ratingCount: 980,
      views: 210000,
      likes: 28000,
      genres: ['أكشن', 'فانتازيا', 'شياطين'],
      isFeatured: false,
      isOngoing: false,
      isUpcoming: true,
      isDubbed: false,
      comingSoonLabelAr: 'قريباً 2026',
      releaseDayAr: 'الجمعة',
      releaseTimeAr: '21:00',
      createdAt: now,
      episodes: [],
    },
  ];

  const commentsByKey = {
    solo_leveling: [
      {
        id: 'cmt_1',
        workId: 'solo_leveling',
        userId: 'user_demo_1',
        authorName: 'أوتاكو Anivio',
        authorBadge: 'عضو مميز',
        isAdmin: false,
        text: 'التحريك والموسيقى في هذا الموسم أسطوريان!',
        isSpoiler: false,
        likes: 14,
        likedBy: ['user_admin_1'],
        createdAt: now,
      },
    ],
  };

  const community = {
    settings: {
      onlineCountLabel: '1,240 متصل الآن',
      bannerAnnouncement: 'مرحباً بكم في مجتمع Anivio الرسمي — التزموا بوسم الحرق للحفاظ على متعة الجميع.',
      showAnnouncement: true,
      announcementText: 'مرحباً بكم في مجتمع Anivio الرسمي — التزموا بوسم الحرق للحفاظ على متعة الجميع.',
      allowNewPosts: true,
      allowReplies: true,
      allowPolls: true,
    },
    posts: [
      {
        id: 'post_1',
        userId: 'user_admin_1',
        authorName: 'إدارة Anivio',
        authorBadge: 'مدير',
        avatarColorValues: [0xFFE11D48, 0xFF9333EA],
        isAdmin: true,
        type: 'announcement',
        title: 'مرحباً بكم في مجتمع Anivio الرسمي',
        body: 'شاركونا آراءكم ومراجعاتكم ونظرياتكم حول أحدث حلقات الأنمي والمسلسلات والأفلام.',
        workId: 'solo_leveling',
        ratingScore: null,
        tags: ['إعلان', 'مجتمع'],
        isSpoiler: false,
        isPinned: true,
        isHidden: false,
        likedBy: ['user_admin_1', 'user_demo_1'],
        savedBy: ['user_demo_1'],
        replies: [
          {
            id: 'rep_1',
            userId: 'user_demo_1',
            author: 'أوتاكو Anivio',
            authorName: 'أوتاكو Anivio',
            authorBadge: 'عضو مميز',
            isAdmin: false,
            text: 'تطبيق رائع جداً! متحمس للنقاشات القادمة.',
            createdAt: now,
          },
        ],
        createdAt: now,
      },
    ],
    polls: [
      {
        id: 'poll_1',
        question: 'ما أفضل أنمي تتابعه حالياً؟',
        endsIn: 'ينتهي خلال 3 أيام',
        isActive: true,
        isPinned: true,
        createdAt: now,
        options: [
          { id: 'opt_1', label: 'سولو ليفلينغ', voterIds: ['user_admin_1', 'user_demo_1'] },
          { id: 'opt_2', label: 'هجوم العمالقة', voterIds: [] },
          { id: 'opt_3', label: 'ون بيس', voterIds: [] },
        ],
      },
    ],
  };

  return {
    meta: {
      appName: 'Anivio',
      apiVersion: '8.7.0',
      appVersion: '1.2.0',
      createdAt: now,
      updatedAt: now,
    },
    appConfig: {
      maintenanceMode: false,
      maintenanceMessage: 'التطبيق قيد الصيانة حالياً، سنعود قريباً.',
      minAppVersion: '1.2.0',
      latestAppVersion: '1.2.0',
      forceUpdate: false,
      updateUrl: '',
      features: {
        downloadsEnabled: true,
        communityEnabled: true,
        guestModeEnabled: true,
        googleAuthEnabled: true,
      },
    },
    revokedTokens: [], // [{ token, exp }]
    users: [adminUser, demoUser],
    works,
    commentsByKey,
    community,
    broadcastLogs: [],
    reports: [],
    auditLogs: [],
    passwordResets: [],
  };
}

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
}

function loadDb() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      const defaults = createInitialDb();
      return {
        ...defaults,
        ...parsed,
        meta: { ...defaults.meta, ...(parsed.meta || {}) },
        appConfig: { ...defaults.appConfig, ...(parsed.appConfig || {}) },
        community: {
          settings: { ...defaults.community.settings, ...(parsed.community?.settings || {}) },
          posts: Array.isArray(parsed.community?.posts) ? parsed.community.posts : defaults.community.posts,
          polls: Array.isArray(parsed.community?.polls) ? parsed.community.polls : defaults.community.polls,
        },
        broadcastLogs: Array.isArray(parsed.broadcastLogs) ? parsed.broadcastLogs : [],
        reports: Array.isArray(parsed.reports) ? parsed.reports : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        passwordResets: Array.isArray(parsed.passwordResets) ? parsed.passwordResets : [],
      };
    }
  } catch (err) {
    console.error('[Anivio DB] Failed to load DB, initializing fresh:', err.message);
  }
  const initial = createInitialDb();
  persistDbSync(initial);
  return initial;
}

let saveScheduled = false;
function persistDbSync(targetDb = db) {
  try {
    ensureDir(path.dirname(DB_FILE));
    targetDb.meta.updatedAt = nowIso();
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(targetDb, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.error('[Anivio LocalCache] Save warning:', err.message);
  }
}

// ============================================================================
//  MONGODB CONNECTION MANAGER (ENV-ONLY, AUTO-RETRY, INDEXES, SOFT DELETE)
// ============================================================================
let mongoClient = null;
let mongoDb = null;
let mongoRetryTimer = null;
const mongoState = {
  connected: false,
  status: 'initializing',
  dbName: MONGODB_DB_NAME,
  retryCount: 0,
  lastConnectedAt: null,
  lastError: null,
};

// Short-TTL RAM cache for read-heavy public endpoints (target: 1-5 MB/day DB bandwidth)
const readCache = new Map();
const READ_CACHE_TTL_MS = 60 * 1000;
function getCached(key) {
  const entry = readCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.exp) {
    readCache.delete(key);
    return null;
  }
  return entry.value;
}
function setCached(key, value) {
  readCache.set(key, { value, exp: Date.now() + READ_CACHE_TTL_MS });
}
function invalidateReadCache() {
  readCache.clear();
}

// Throttle presence-only writes to MongoDB (max 1 write per 2 min per user)
const lastPresenceSync = new Map();
const PRESENCE_SYNC_INTERVAL_MS = 2 * 60 * 1000;

async function ensureMongoIndexes(database) {
  await Promise.all([
    database.collection('users').createIndex({ email: 1 }, { unique: true, sparse: true }),
    database.collection('users').createIndex({ username: 1 }, { unique: true, sparse: true }),
    database.collection('users').createIndex({ deletedAt: 1, lastSeenAt: -1 }),
    database.collection('comments').createIndex({ workKey: 1, deletedAt: 1, createdAt: -1 }),
    database.collection('comments').createIndex({ userId: 1, deletedAt: 1 }),
    database.collection('works').createIndex({ deletedAt: 1, type: 1, isUpcoming: 1, views: -1 }),
    database.collection('works').createIndex({ deletedAt: 1, releaseDayAr: 1 }),
    database.collection('community_posts').createIndex({ deletedAt: 1, isHidden: 1, isPinned: -1, createdAt: -1 }),
    database.collection('community_polls').createIndex({ deletedAt: 1, isActive: 1, isPinned: -1 }),
    database.collection('reports').createIndex({ status: 1, createdAt: -1 }),
    database.collection('audit_logs').createIndex({ createdAt: -1 }),
    database.collection('broadcast_logs').createIndex({ createdAt: -1 }),
  ]);
}

async function hydrateFromMongo(database) {
  const activeFilter = { deletedAt: null };
  const [users, works, comments, posts, polls, settingsDoc, reports, auditLogs, broadcastLogs] = await Promise.all([
    database.collection('users').find(activeFilter).toArray(),
    database.collection('works').find(activeFilter).toArray(),
    database.collection('comments').find(activeFilter).sort({ createdAt: -1 }).limit(1000).toArray(),
    database.collection('community_posts').find(activeFilter).sort({ isPinned: -1, createdAt: -1 }).limit(500).toArray(),
    database.collection('community_polls').find(activeFilter).toArray(),
    database.collection('app_settings').findOne({ _id: 'global' }),
    database.collection('reports').find(activeFilter).sort({ createdAt: -1 }).limit(200).toArray(),
    database.collection('audit_logs').find({}).sort({ createdAt: -1 }).limit(200).toArray(),
    database.collection('broadcast_logs').find(activeFilter).sort({ createdAt: -1 }).limit(100).toArray(),
  ]);

  if (users.length === 0 && works.length === 0) {
    // Seed initial documents into empty MongoDB once
    await syncFullStateToMongo(database);
    return;
  }

  if (users.length > 0) db.users = users.map(({ _id, ...u }) => u);
  if (works.length > 0) db.works = works.map(({ _id, ...w }) => w);

  const grouped = {};
  for (const { _id, workKey, ...c } of comments) {
    const key = workKey || c.workId;
    if (!key) continue;
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(c);
  }
  if (comments.length > 0) db.commentsByKey = grouped;
  if (posts.length > 0) db.community.posts = posts.map(({ _id, ...p }) => p);
  if (polls.length > 0) db.community.polls = polls.map(({ _id, ...pl }) => pl);
  if (settingsDoc) {
    if (settingsDoc.appConfig) db.appConfig = { ...db.appConfig, ...settingsDoc.appConfig };
    if (settingsDoc.communitySettings) db.community.settings = { ...db.community.settings, ...settingsDoc.communitySettings };
  }
  if (reports.length > 0) db.reports = reports.map(({ _id, ...r }) => r);
  if (auditLogs.length > 0) db.auditLogs = auditLogs.map(({ _id, ...a }) => a);
  if (broadcastLogs.length > 0) db.broadcastLogs = broadcastLogs.map(({ _id, ...b }) => b);
  invalidateReadCache();
}

async function syncFullStateToMongo(database = mongoDb) {
  if (!database) return;
  try {
    if (db.users.length > 0) {
      await database.collection('users').bulkWrite(
        db.users.map((u) => ({
          updateOne: {
            filter: { _id: u.id },
            update: { $set: { ...u, _id: u.id, deletedAt: u.deletedAt || null } },
            upsert: true,
          },
        })),
        { ordered: false }
      );
    }
    if (db.works.length > 0) {
      await database.collection('works').bulkWrite(
        db.works.map((w) => ({
          updateOne: {
            filter: { _id: w.id },
            update: { $set: { ...w, _id: w.id, deletedAt: w.deletedAt || null } },
            upsert: true,
          },
        })),
        { ordered: false }
      );
    }
    const commentOps = [];
    for (const [workKey, list] of Object.entries(db.commentsByKey || {})) {
      for (const c of list || []) {
        commentOps.push({
          updateOne: {
            filter: { _id: c.id },
            update: { $set: { ...c, _id: c.id, workKey, deletedAt: c.deletedAt || null } },
            upsert: true,
          },
        });
      }
    }
    if (commentOps.length > 0) {
      await database.collection('comments').bulkWrite(commentOps, { ordered: false });
    }
    if ((db.community.posts || []).length > 0) {
      await database.collection('community_posts').bulkWrite(
        db.community.posts.map((p) => ({
          updateOne: {
            filter: { _id: p.id },
            update: { $set: { ...p, _id: p.id, deletedAt: p.deletedAt || null } },
            upsert: true,
          },
        })),
        { ordered: false }
      );
    }
    if ((db.community.polls || []).length > 0) {
      await database.collection('community_polls').bulkWrite(
        db.community.polls.map((pl) => ({
          updateOne: {
            filter: { _id: pl.id },
            update: { $set: { ...pl, _id: pl.id, deletedAt: pl.deletedAt || null } },
            upsert: true,
          },
        })),
        { ordered: false }
      );
    }
    await database.collection('app_settings').updateOne(
      { _id: 'global' },
      { $set: { appConfig: db.appConfig, communitySettings: db.community.settings, updatedAt: nowIso() } },
      { upsert: true }
    );
  } catch (err) {
    console.error('[Anivio MongoDB] Sync warning:', err.message);
  }
}

function mongoUpsert(collectionName, id, doc) {
  if (!mongoDb || !id) return;
  mongoDb.collection(collectionName)
    .updateOne({ _id: id }, { $set: { ...doc, _id: id, deletedAt: doc.deletedAt || null } }, { upsert: true })
    .catch((err) => console.error(`[Anivio MongoDB] Upsert ${collectionName}/${id} failed:`, err.message));
}

function mongoSoftDelete(collectionName, id, deletedBy = 'system') {
  if (!mongoDb || !id) return;
  mongoDb.collection(collectionName)
    .updateOne({ _id: id }, { $set: { deletedAt: nowIso(), deletedBy } })
    .catch((err) => console.error(`[Anivio MongoDB] SoftDelete ${collectionName}/${id} failed:`, err.message));
}

function scheduleMongoReconnect() {
  if (mongoRetryTimer) return;
  const delayMs = Math.min(30000, 5000 * Math.pow(2, Math.min(mongoState.retryCount, 3)));
  mongoRetryTimer = setTimeout(() => {
    mongoRetryTimer = null;
    connectMongoWithRetry();
  }, delayMs);
}

async function connectMongoWithRetry() {
  const uri = (process.env.MONGODB_URI || '').trim();
  if (!MongoClient) {
    mongoState.connected = false;
    mongoState.status = 'driver_missing';
    mongoState.lastError = 'حزمة mongodb غير مثبتة';
    return;
  }
  if (!uri) {
    mongoState.connected = false;
    mongoState.status = 'missing_uri';
    mongoState.retryCount += 1;
    mongoState.lastError = 'متغير البيئة MONGODB_URI غير مضبوط';
    console.error('[Anivio MongoDB] MONGODB_URI غير موجود — سيعاد الفحص تلقائياً دون إيقاف السيرفر.');
    scheduleMongoReconnect();
    return;
  }

  try {
    mongoState.status = 'connecting';
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      minPoolSize: 1,
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000,
      retryWrites: true,
    });
    await client.connect();
    const database = client.db(MONGODB_DB_NAME);
    await database.command({ ping: 1 });
    await ensureMongoIndexes(database);

    mongoClient = client;
    mongoDb = database;
    mongoState.connected = true;
    mongoState.status = 'connected';
    mongoState.retryCount = 0;
    mongoState.lastConnectedAt = nowIso();
    mongoState.lastError = null;
    console.log(`[Anivio MongoDB] Connected successfully to database "${MONGODB_DB_NAME}".`);

    await hydrateFromMongo(database);

    client.on('close', () => {
      mongoState.connected = false;
      mongoState.status = 'disconnected';
      mongoDb = null;
      console.error('[Anivio MongoDB] Connection closed — scheduling auto-reconnect...');
      scheduleMongoReconnect();
    });
  } catch (err) {
    mongoState.connected = false;
    mongoState.status = 'reconnecting';
    mongoState.retryCount += 1;
    mongoState.lastError = err?.message || 'فشل الاتصال بـ MongoDB';
    console.error(`[Anivio MongoDB] Connection failed (attempt ${mongoState.retryCount}): ${mongoState.lastError}`);
    scheduleMongoReconnect();
  }
}

let mongoFlushScheduled = false;
function saveDb(opts = {}) {
  db.meta.updatedAt = nowIso();
  invalidateReadCache();

  // Targeted single-document MongoDB write when provided (minimal bandwidth)
  if (mongoDb && opts && opts.collection && opts.id && opts.doc) {
    mongoUpsert(opts.collection, opts.id, opts.doc);
  } else if (mongoDb && !mongoFlushScheduled) {
    // Debounced light sync (max once every 2 seconds)
    mongoFlushScheduled = true;
    setTimeout(() => {
      mongoFlushScheduled = false;
      syncFullStateToMongo(mongoDb);
    }, 2000);
  }

  if (saveScheduled) return;
  saveScheduled = true;
  setImmediate(() => {
    saveScheduled = false;
    persistDbSync(db);
  });
}

let db = loadDb();

function pruneRevokedTokens() {
  const now = Date.now();
  db.revokedTokens = (db.revokedTokens || []).filter((entry) => {
    if (typeof entry === 'string') return false;
    return !entry.exp || entry.exp > now;
  });
}

function recordAudit(adminUser, action, targetType, targetId, details = {}) {
  db.auditLogs.unshift({
    id: uid('audit'),
    adminId: adminUser?.id || 'system',
    adminName: adminUser?.displayName || 'System',
    action,
    targetType,
    targetId: targetId || null,
    details,
    createdAt: nowIso(),
  });
  if (db.auditLogs.length > 500) db.auditLogs.length = 500;
}

function recordUserActivity(user, category, actionLabel, targetTitle) {
  if (!user) return;
  user.activities = user.activities || [];
  user.activities.unshift({
    id: uid('act'),
    category,
    actionLabel,
    targetTitle: String(targetTitle || ''),
    createdAt: nowIso(),
  });
  if (user.activities.length > 100) user.activities.length = 100;
}

// ============================================================================
// 4. SERIALIZERS (1:1 ALIGNED WITH DART MODELS)
// ============================================================================
function isUserCurrentlyOnline(u) {
  if (!u || u.isBanned || !u.isOnline) return false;
  if (!u.lastSeenAt) return false;
  return Date.now() - new Date(u.lastSeenAt).getTime() <= ONLINE_TTL_MS;
}

function isRecentVisitor(u) {
  if (!u || !u.lastSeenAt) return false;
  return Date.now() - new Date(u.lastSeenAt).getTime() <= DAY_MS;
}

function computeWatchMinutes(user) {
  return (user.watchHistory || []).reduce((sum, h) => {
    const mins = Math.round(clamp(Number(h.progress || 0), 0, 1) * 24);
    return sum + mins;
  }, 0);
}

function countUserComments(userId) {
  let count = 0;
  for (const list of Object.values(db.commentsByKey || {})) {
    for (const c of list || []) {
      if (c.userId === userId) count += 1;
    }
  }
  return count;
}

function countUserPosts(userId) {
  return (db.community.posts || []).filter((p) => p.userId === userId).length;
}


function sanitizeUrlMap(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out = {};
  for (const [k, val] of Object.entries(v)) {
    if (typeof val === 'string' && val.trim()) out[String(k)] = val.trim();
  }
  return out;
}

function serializeServer(s) {
  return {
    id: s.id,
    name: s.name,
    quality: s.quality || '1080p',
    url: s.url || '',
    playerId: s.playerId || '',
    downloadUrl: s.downloadUrl || '',
    isWebEmbed: Boolean(s.isWebEmbed),
    referer: s.referer || '',
  };
}

function serializeWork(work, { includeEpisodes = true } = {}) {
  const episodes = Array.isArray(work.episodes) ? work.episodes : [];
  const seasonsSet = new Set(episodes.map((e) => e.seasonNumber || 1));
  const base = {
    id: work.id,
    type: work.type,
    titleAr: work.titleAr,
    titleEn: work.titleEn,
    overviewAr: work.overviewAr || '',
    posterUrl: work.posterUrl || '',
    bannerUrl: work.bannerUrl || '',
    year: work.year,
    rating: Number(work.rating || 0),
    ratingCount: Number(work.ratingCount || 0),
    views: Number(work.views || 0),
    likes: Number(work.likes || 0),
    genres: Array.isArray(work.genres) ? work.genres : [],
    isFeatured: Boolean(work.isFeatured),
    isOngoing: Boolean(work.isOngoing),
    isUpcoming: Boolean(work.isUpcoming),
    isDubbed: Boolean(work.isDubbed),
    comingSoonLabelAr: work.comingSoonLabelAr || null,
    releaseDayAr: work.releaseDayAr || null,
    releaseTimeAr: work.releaseTimeAr || null,
    episodesCount: episodes.length,
    seasonsCount: seasonsSet.size || (episodes.length > 0 ? 1 : 0),
    createdAt: work.createdAt,
  };
  if (includeEpisodes) {
    base.episodes = episodes.map((ep) => ({
      ...ep,
      servers: (ep.servers || []).map(serializeServer),
    }));
  }
  return base;
}

function serializeComment(c, workKey, viewerUser = null) {
  const workId = c.workId || String(workKey).split('::')[0];
  const author = db.users.find((u) => u.id === c.userId);
  const authorScore = author?.ratings && Object.prototype.hasOwnProperty.call(author.ratings, workId)
    ? author.ratings[workId]
    : null;
  const likedBy = Array.isArray(c.likedBy) ? c.likedBy : [];
  return {
    id: c.id,
    workId,
    userId: c.userId,
    authorName: c.authorName,
    authorBadge: c.authorBadge || null,
    text: c.text,
    timeAgo: formatTimeAgoAr(c.createdAt),
    createdAt: c.createdAt,
    likes: likedBy.length,
    isLikedByMe: viewerUser ? likedBy.includes(viewerUser.id) : false,
    isSpoiler: Boolean(c.isSpoiler),
    isAdmin: Boolean(c.isAdmin || author?.role === 'admin'),
    isMine: viewerUser ? c.userId === viewerUser.id : false,
    userScore: authorScore,
  };
}

function serializeReply(r) {
  return {
    id: r.id,
    userId: r.userId,
    author: r.author || r.authorName,
    authorName: r.authorName || r.author,
    authorBadge: r.authorBadge || null,
    isAdmin: Boolean(r.isAdmin),
    text: r.text,
    timeAgo: formatTimeAgoAr(r.createdAt),
    createdAt: r.createdAt,
  };
}

function serializePost(p, viewerUser = null) {
  const likedBy = Array.isArray(p.likedBy) ? p.likedBy : [];
  const savedBy = Array.isArray(p.savedBy) ? p.savedBy : [];
  const replies = Array.isArray(p.replies) ? p.replies : [];
  const author = db.users.find((u) => u.id === p.userId);
  return {
    id: p.id,
    userId: p.userId,
    type: VALID_POST_TYPES.has(p.type) ? p.type : 'discussion',
    authorName: p.authorName,
    authorBadge: p.authorBadge || null,
    avatarColorValues: p.avatarColorValues || author?.avatarColorValues || [0xFFE11D48, 0xFF9333EA],
    isAdmin: Boolean(p.isAdmin || author?.role === 'admin'),
    title: p.title,
    body: p.body,
    workId: p.workId || null,
    ratingScore: p.ratingScore != null ? Number(p.ratingScore) : null,
    tags: Array.isArray(p.tags) ? p.tags : [],
    isSpoiler: Boolean(p.isSpoiler),
    isPinned: Boolean(p.isPinned),
    isHidden: Boolean(p.isHidden),
    likes: likedBy.length,
    isLiked: viewerUser ? likedBy.includes(viewerUser.id) : false,
    isSaved: viewerUser ? savedBy.includes(viewerUser.id) : false,
    repliesCount: replies.length,
    replies: replies.map(serializeReply),
    timeAgo: formatTimeAgoAr(p.createdAt),
    createdAt: p.createdAt,
  };
}

function serializePoll(poll, viewerUser = null) {
  const options = (poll.options || []).map((o) => {
    const voters = Array.isArray(o.voterIds) ? o.voterIds : [];
    return {
      id: o.id,
      label: o.label,
      votes: voters.length,
    };
  });
  const totalVotes = options.reduce((sum, o) => sum + o.votes, 0);
  let selectedOptionId = null;
  if (viewerUser) {
    const found = (poll.options || []).find((o) => (o.voterIds || []).includes(viewerUser.id));
    if (found) selectedOptionId = found.id;
  }
  return {
    id: poll.id,
    question: poll.question,
    endsIn: poll.endsIn || poll.endsLabel || 'مفتوح',
    isActive: Boolean(poll.isActive),
    isPinned: Boolean(poll.isPinned),
    totalVotes,
    selectedOptionId,
    options,
    createdAt: poll.createdAt,
  };
}

function serializeNotification(n) {
  return {
    id: n.id,
    category: VALID_NOTIF_CATEGORIES.has(n.category) ? n.category : 'system',
    title: n.title,
    body: n.body,
    isRead: Boolean(n.isRead),
    workId: n.workId || null,
    episodeIndex: n.episodeIndex != null ? Number(n.episodeIndex) : null,
    openPlayerDirectly: Boolean(n.openPlayerDirectly),
    timeAgo: formatTimeAgoAr(n.createdAt),
    groupLabel: computeNotifGroupLabel(n.createdAt),
    createdAt: n.createdAt,
  };
}

function serializeDownload(d) {
  const totalBytes = Number(d.totalBytes || 0);
  const downloadedBytes = Number(d.downloadedBytes || 0);
  const progress = d.progress != null
    ? clamp(Number(d.progress), 0, 1)
    : (totalBytes > 0 ? clamp(downloadedBytes / totalBytes, 0, 1) : (d.status === 'completed' ? 1 : 0));
  return {
    id: d.id,
    workId: d.workId,
    workTitle: d.workTitle || '',
    episodeId: d.episodeId || null,
    episodeLabel: d.episodeLabel || d.episodeTitle || '',
    episodeNumber: d.episodeNumber != null ? Number(d.episodeNumber) : 1,
    posterUrl: d.posterUrl || '',
    typeLabelAr: d.typeLabelAr || 'أنمي',
    quality: d.quality || '720p',
    url: d.url || '',
    status: VALID_DOWNLOAD_STATUSES.has(d.status) ? d.status : 'queued',
    progress,
    sizeMb: Number(d.sizeMb || 0),
    downloadedBytes,
    totalBytes,
    localPath: d.localPath || null,
    errorMessage: d.errorMessage || null,
    isHls: Boolean(d.isHls),
    segmentsDone: Number(d.segmentsDone || 0),
    segmentsTotal: Number(d.segmentsTotal || 0),
    watched: Boolean(d.watched),
    createdAt: d.createdAt,
  };
}

function sanitizePublicUser(u) {
  const online = isUserCurrentlyOnline(u);
  const watchMinutes = computeWatchMinutes(u);
  return {
    id: u.id,
    displayName: u.displayName,
    fullName: u.displayName,
    username: u.username,
    bio: u.bio || '',
    photoUrl: u.photoUrl || null,
    coverUrl: u.coverUrl || null,
    avatarPreset: u.avatarPreset ?? 0,
    coverPreset: u.coverPreset ?? 0,
    avatarColorValues: u.avatarColorValues || [0xFFE11D48, 0xFF9333EA],
    badge: u.badge || null,
    isOnline: online,
    joinedAt: u.joinedAt,
    joinedDate: u.joinedAt,
    followersCount: (u.followers || []).length,
    followingCount: (u.following || []).length,
    favoritesCount: (u.favorites || []).filter((id) => db.works.some((w) => w.id === id)).length,
    recommendationsCount: (u.recommendations || []).filter((id) => db.works.some((w) => w.id === id)).length,
    ratingsCount: Object.keys(u.ratings || {}).length,
    totalWatchMinutes: watchMinutes,
    watchMinutes,
  };
}

function sanitizeUser(u, viewerId = null) {
  const online = isUserCurrentlyOnline(u);
  const watchMinutes = computeWatchMinutes(u);
  const myCommentsCount = countUserComments(u.id);
  const postsCount = countUserPosts(u.id);
  return {
    ...sanitizePublicUser(u),
    role: u.role,
    isGuest: Boolean(u.isGuest),
    email: u.email,
    phone: u.phone || '',
    country: u.country || '',
    isBanned: Boolean(u.isBanned),
    banReason: u.banReason || '',
    device: u.device || '',
    deviceInfo: u.device || '',
    appVersion: u.appVersion || db.meta.appVersion,
    totalLogins: Number(u.totalLogins || 1),
    lastSeenAt: u.lastSeenAt,
    lastSeenLabel: online ? 'متصل الآن' : formatTimeAgoAr(u.lastSeenAt),
    lastLoginAt: u.lastLoginAt || u.lastSeenAt,
    lastLoginLabel: formatTimeAgoAr(u.lastLoginAt || u.lastSeenAt),
    isCurrentSession: viewerId ? u.id === viewerId : false,
    preferences: u.preferences || { themeId: 'obsidian', accentId: 'crimson', fontScale: 0.80 },
    notificationSettings: u.notificationSettings || { episodes: true, system: true, community: true },
    watchHistoryCount: (u.watchHistory || []).length,
    totalWatchedEpisodesCount: (u.watchHistory || []).length,
    customListsCount: (u.customLists || []).length,
    downloadsCount: (u.downloads || []).length,
    myCommentsCount,
    commentsCount: myCommentsCount,
    postsCount,
    unreadNotificationsCount: (u.notifications || []).filter((n) => !n.isRead).length,
  };
}

function recalculateWorkRating(work) {
  let sum = 0;
  let count = 0;
  for (const u of db.users) {
    if (u.ratings && Object.prototype.hasOwnProperty.call(u.ratings, work.id)) {
      const val = Number(u.ratings[work.id]);
      if (val >= 1 && val <= 10) {
        sum += val;
        count += 1;
      }
    }
  }
  if (count > 0) {
    work.ratingCount = count;
    work.rating = Math.round((sum / count) * 10) / 10;
  }
}

// ============================================================================
// 5. MIDDLEWARE (AUTH, ADMIN, MAINTENANCE)
// ============================================================================
function extractToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return null;
}

function attachUser(req, _res, next) {
  const token = extractToken(req);
  if (!token) return next();
  pruneRevokedTokens();
  if ((db.revokedTokens || []).some((entry) => entry.token === token)) return next();
  const payload = verifyToken(token);
  if (!payload || !payload.sub) return next();
  const user = db.users.find((u) => u.id === payload.sub);
  if (!user) return next();
  if ((payload.tv || 1) !== (user.tokenVersion || 1)) return next();
  req.user = user;
  req.token = token;
  if (!user.isBanned) {
    user.lastSeenAt = nowIso();
    user.isOnline = true;
  }
  return next();
}

function maintenanceGuard(req, res, next) {
  if (!db.appConfig?.maintenanceMode) return next();
  const allowedPaths = ['/', '/admin', '/health', '/app-version', '/players', '/api/health', '/api/config', '/api/auth/login', '/api/auth/me'];
  if (allowedPaths.includes(req.path) || req.path.startsWith('/api/admin')) return next();
  if (req.user && req.user.role === 'admin') return next();
  return res.status(503).json({
    error: db.appConfig.maintenanceMessage || 'التطبيق قيد الصيانة حالياً',
    maintenanceMode: true,
  });
}

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
  if (req.user.isBanned) {
    return res.status(403).json({ error: 'تم حظر هذا الحساب', reason: req.user.banReason || '' });
  }
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'صلاحيات الإدارة مطلوبة' });
  return next();
}

app.use(attachUser);
app.use(maintenanceGuard);

// ============================================================================
// MODULE 1: HEALTH, PUBLIC CONFIG & BOOTSTRAP
// ============================================================================
// ============================================================================
// لوحة أدمن الويب — صفحة واحدة على GET /admin (عربية RTL، بلا مكتبات خارجية)
// تستعمل نقاط /api/auth/login و/api/admin الموجودة كما هي.
// ============================================================================
const ADMIN_PAGE_HTML = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Anime Striker — لوحة الأدمن</title>
<style>
:root{--bg:#0b0e14;--surface:#141926;--surface2:#1b2233;--border:#28324a;--text:#e8ecf4;--muted:#93a0b8;--accent:#e11d48;--accent2:#9333ea;--ok:#22c55e;--err:#ef4444}
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--bg);color:var(--text);font-family:system-ui,-apple-system,"Segoe UI",Tahoma,Arial,sans-serif;min-height:100vh}
button{font:inherit;cursor:pointer;border:0;border-radius:10px;padding:9px 16px;background:var(--surface2);color:var(--text);border:1px solid var(--border)}
button:hover{border-color:var(--accent)}
button.primary{background:linear-gradient(135deg,var(--accent),var(--accent2));color:#fff;border:0;font-weight:700}
button.danger{background:transparent;color:var(--err);border-color:var(--err)}
button.small{padding:5px 10px;font-size:13px;border-radius:8px}
input,select,textarea{font:inherit;width:100%;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:10px;padding:10px 12px}
input:focus,select:focus,textarea:focus{outline:2px solid var(--accent);border-color:transparent}
label{display:block;font-size:13px;color:var(--muted);margin:12px 0 5px}
header{position:sticky;top:0;z-index:10;background:rgba(11,14,20,.92);backdrop-filter:blur(8px);border-bottom:1px solid var(--border);padding:12px 16px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header h1{font-size:18px;font-weight:800}
header .sp{flex:1}
main{max-width:1100px;margin:0 auto;padding:16px}
.card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:16px;margin-bottom:14px}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.row>*{flex:1}
.row>.fixed{flex:0 0 auto}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}
.work{display:flex;gap:12px;align-items:flex-start}
.work img{width:56px;height:80px;object-fit:cover;border-radius:8px;background:var(--surface2);flex:0 0 auto}
.work h3{font-size:15px;margin-bottom:4px}
.meta{font-size:12px;color:var(--muted);line-height:1.7}
.badge{display:inline-block;background:var(--surface2);border:1px solid var(--border);border-radius:20px;padding:1px 9px;font-size:11px;color:var(--muted)}
.badge.on{color:var(--ok);border-color:var(--ok)}
.ep{display:flex;gap:10px;align-items:center;padding:10px 12px;border:1px solid var(--border);border-radius:10px;margin-bottom:8px;background:var(--surface)}
.ep .num{font-weight:800;min-width:34px;text-align:center;background:var(--surface2);border-radius:8px;padding:6px 0}
h2{font-size:17px;margin:18px 0 10px}
h2:first-child{margin-top:0}
details.player{border:1px solid var(--border);border-radius:10px;margin-bottom:8px;background:var(--surface)}
details.player summary{cursor:pointer;padding:11px 14px;font-weight:700;list-style:none;display:flex;gap:8px;align-items:center}
details.player summary::-webkit-details-marker{display:none}
details.player .body{padding:0 14px 14px}
.qgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:0 12px}
#toast{position:fixed;bottom:18px;right:18px;left:18px;max-width:520px;margin:auto;z-index:50;display:none;padding:13px 16px;border-radius:12px;font-weight:700;text-align:center}
#toast.ok{display:block;background:#14532d;color:#dcfce7;border:1px solid var(--ok)}
#toast.err{display:block;background:#450a0a;color:#fee2e2;border:1px solid var(--err)}
.login{max-width:400px;margin:8vh auto;padding:0 16px}
.hidden{display:none!important}
.check{display:flex;align-items:center;gap:8px;margin-top:14px;font-size:14px;color:var(--text)}
.check input{width:auto}
@media(max-width:640px){main{padding:12px}header h1{font-size:16px}}
</style>
</head>
<body>
<header>
  <h1>Anime Striker — لوحة الأدمن</h1>
  <span class="badge" id="who"></span>
  <div class="sp"></div>
  <button id="logoutBtn" class="hidden">تسجيل الخروج</button>
</header>

<div id="loginView" class="login hidden">
  <div class="card">
    <h2>تسجيل دخول الأدمن</h2>
    <label>البريد الإلكتروني</label>
    <input id="loginEmail" type="email" autocomplete="username" dir="ltr">
    <label>كلمة المرور</label>
    <input id="loginPass" type="password" autocomplete="current-password">
    <div style="height:16px"></div>
    <button id="loginBtn" class="primary" style="width:100%">دخول</button>
  </div>
</div>

<main id="appView" class="hidden">
  <section id="worksView">
    <div class="row">
      <input id="workSearch" placeholder="ابحث عن عمل بالعنوان العربي أو الإنجليزي...">
      <button id="newWorkBtn" class="primary fixed">عمل جديد</button>
    </div>
    <div style="height:14px"></div>
    <div id="worksGrid" class="grid"></div>
    <p id="worksEmpty" class="meta hidden">لا أعمال مطابقة.</p>
  </section>

  <section id="workFormView" class="hidden">
    <div class="card">
      <h2 id="workFormTitle">عمل جديد</h2>
      <label>العنوان العربي *</label><input id="wfTitleAr">
      <label>العنوان الإنجليزي</label><input id="wfTitleEn" dir="ltr">
      <div class="row">
        <div><label>النوع</label>
          <select id="wfType">
            <option value="anime">أنمي</option>
            <option value="series">مسلسل</option>
            <option value="movie">فيلم</option>
          </select></div>
        <div><label>السنة</label><input id="wfYear" type="number" dir="ltr"></div>
      </div>
      <label>القصة</label><textarea id="wfOverview" rows="4"></textarea>
      <label>رابط الملصق</label><input id="wfPoster" dir="ltr">
      <label>رابط البانر</label><input id="wfBanner" dir="ltr">
      <label>الأنواع (افصل بفاصلة)</label><input id="wfGenres">
      <label class="check"><input type="checkbox" id="wfOngoing"> مستمر (غير مكتمل)</label>
      <label class="check"><input type="checkbox" id="wfUpcoming"> قادم قريباً</label>
      <label class="check"><input type="checkbox" id="wfFeatured"> مميز</label>
      <label class="check"><input type="checkbox" id="wfDubbed"> مدبلج</label>
      <div style="height:16px"></div>
      <div class="row">
        <button id="workSaveBtn" class="primary">حفظ العمل</button>
        <button id="workCancelBtn">إلغاء</button>
      </div>
    </div>
  </section>

  <section id="episodesView" class="hidden">
    <div class="row">
      <button id="backWorksBtn" class="fixed">رجوع للأعمال</button>
      <h2 id="episodesTitle" style="flex:1;margin:0"></h2>
      <button id="newEpBtn" class="primary fixed">حلقة جديدة</button>
    </div>
    <div style="height:14px"></div>
    <div id="episodesList"></div>
  </section>

  <section id="epFormView" class="hidden">
    <div class="card">
      <h2 id="epFormTitle">حلقة جديدة</h2>
      <div class="row">
        <div><label>الموسم</label><input id="efSeason" type="number" min="1" dir="ltr"></div>
        <div><label>رقم الحلقة</label><input id="efNumber" type="number" min="1" dir="ltr"></div>
        <div><label>المدة (دقيقة)</label><input id="efDuration" type="number" dir="ltr"></div>
      </div>
      <label>العنوان</label><input id="efTitle">
      <label class="check"><input type="checkbox" id="efIsNew"> حلقة جديدة (شارة)</label>
      <div style="height:16px"></div>
      <div class="row">
        <button id="epSaveBtn" class="primary">حفظ الحلقة</button>
        <button id="epCancelBtn">إلغاء</button>
      </div>
    </div>
  </section>

  <section id="serversView" class="hidden">
    <div class="row">
      <button id="backEpsBtn" class="fixed">رجوع للحلقات</button>
      <h2 id="serversTitle" style="flex:1;margin:0"></h2>
      <button id="serversSaveBtn" class="primary fixed">حفظ السيرفرات</button>
    </div>
    <div style="height:12px"></div>
    <input id="playerSearch" placeholder="ابحث عن مشغّل بالاسم...">
    <p class="meta" style="margin:10px 0">خانات المشغلات الـ105 (بما فيها uqload وDoodStream): رابط مشاهدة ورابط تحميل وخانات جودات التحميل لكل مشغل. الخوادم اليدوية خارج الخانات تبقى كما هي ولا تُمس.</p>
    <div id="playersList"></div>
  </section>
</main>

<div id="toast"></div>

<script>
'use strict';
var PLAYER_IDS = __PLAYER_IDS__;
var QUALITIES = ['1080p','720p','480p','360p','320p','240p'];
var token = localStorage.getItem('anime_striker_admin_token') || '';
var works = [];
var currentWork = null;
var editingWorkId = null;
var editingEpId = null;
var currentEp = null;
var slotState = {};

function $(id){ return document.getElementById(id); }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
var toastTimer = null;
function toast(msg, ok){
  var t = $('toast');
  t.textContent = msg;
  t.className = ok ? 'ok' : 'err';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ t.className = ''; t.style.display = 'none'; }, 4200);
  t.style.display = 'block';
}
function show(view){
  ['loginView','appView'].forEach(function(v){ $(v).classList.toggle('hidden', v !== view); });
  $('logoutBtn').classList.toggle('hidden', view !== 'appView');
}
function showSection(id){
  ['worksView','workFormView','episodesView','epFormView','serversView'].forEach(function(s){
    $(s).classList.toggle('hidden', s !== id);
  });
  window.scrollTo(0, 0);
}
function forceLogin(msg){
  token = '';
  localStorage.removeItem('anime_striker_admin_token');
  $('who').textContent = '';
  show('loginView');
  if (msg) toast(msg, false);
}
function api(method, path, body){
  var opts = { method: method, headers: { 'Content-Type': 'application/json' } };
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  if (body !== undefined) opts.body = JSON.stringify(body);
  return fetch(path, opts).then(function(res){
    return res.json().catch(function(){ return {}; }).then(function(data){
      if (res.status === 401) { forceLogin('انتهت الجلسة، سجّل الدخول مجدداً'); throw new Error('unauthorized'); }
      if (!res.ok) throw new Error(data.error || ('خطأ ' + res.status));
      return data;
    });
  });
}
function typeLabel(t){ return t === 'movie' ? 'فيلم' : (t === 'series' ? 'مسلسل' : 'أنمي'); }

function loadWorks(){
  var q = $('workSearch').value.trim();
  var path = '/api/admin/works' + (q ? '?q=' + encodeURIComponent(q) : '');
  return api('GET', path).then(function(data){
    works = data.items || [];
    renderWorks();
  }).catch(function(e){ if (e.message !== 'unauthorized') toast(e.message, false); });
}
function renderWorks(){
  var grid = $('worksGrid');
  $('worksEmpty').classList.toggle('hidden', works.length > 0);
  grid.innerHTML = works.map(function(w){
    var status = w.isUpcoming ? 'قادم' : (w.isOngoing ? 'مستمر' : 'مكتمل');
    return '<div class="card work">' +
      (w.posterUrl ? '<img src="' + esc(w.posterUrl) + '" alt="">' : '<img alt="">') +
      '<div style="flex:1;min-width:0">' +
      '<h3>' + esc(w.titleAr) + '</h3>' +
      '<div class="meta">' + esc(w.titleEn || '') + '<br>' +
      typeLabel(w.type) + ' · ' + esc(w.year || '') + ' · ' + status + '<br>' +
      'الحلقات: ' + (w.episodesCount || 0) + ' · السيرفرات: ' + (w.serversCount || 0) + '</div>' +
      '<div class="row" style="margin-top:10px">' +
      '<button class="small primary" data-act="eps" data-id="' + esc(w.id) + '">الحلقات</button>' +
      '<button class="small" data-act="edit" data-id="' + esc(w.id) + '">تعديل</button>' +
      '<button class="small danger" data-act="del" data-id="' + esc(w.id) + '">حذف</button>' +
      '</div></div></div>';
  }).join('');
}
$('worksGrid').addEventListener('click', function(ev){
  var btn = ev.target.closest('button[data-act]');
  if (!btn) return;
  var id = btn.getAttribute('data-id');
  var act = btn.getAttribute('data-act');
  if (act === 'eps') openWork(id);
  else if (act === 'edit') openWorkForm(works.filter(function(w){ return w.id === id; })[0]);
  else if (act === 'del') {
    var w = works.filter(function(x){ return x.id === id; })[0];
    if (!confirm('حذف العمل «' + (w ? w.titleAr : id) + '» نهائياً مع حلقاته؟')) return;
    api('DELETE', '/api/admin/works/' + encodeURIComponent(id)).then(function(){
      toast('حُذف العمل', true); loadWorks();
    }).catch(function(e){ if (e.message !== 'unauthorized') toast(e.message, false); });
  }
});
var searchTimer = null;
$('workSearch').addEventListener('input', function(){
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadWorks, 300);
});

function openWorkForm(w){
  editingWorkId = w ? w.id : null;
  $('workFormTitle').textContent = w ? 'تعديل عمل' : 'عمل جديد';
  $('wfTitleAr').value = w ? (w.titleAr || '') : '';
  $('wfTitleEn').value = w ? (w.titleEn || '') : '';
  $('wfType').value = w ? (w.type || 'anime') : 'anime';
  $('wfYear').value = w ? (w.year || '') : new Date().getFullYear();
  $('wfOverview').value = w ? (w.overviewAr || '') : '';
  $('wfPoster').value = w ? (w.posterUrl || '') : '';
  $('wfBanner').value = w ? (w.bannerUrl || '') : '';
  $('wfGenres').value = w && w.genres ? w.genres.join('، ') : '';
  $('wfOngoing').checked = w ? Boolean(w.isOngoing) : true;
  $('wfUpcoming').checked = w ? Boolean(w.isUpcoming) : false;
  $('wfFeatured').checked = w ? Boolean(w.isFeatured) : false;
  $('wfDubbed').checked = w ? Boolean(w.isDubbed) : false;
  showSection('workFormView');
}
$('newWorkBtn').addEventListener('click', function(){ openWorkForm(null); });
$('workCancelBtn').addEventListener('click', function(){ showSection('worksView'); });
$('workSaveBtn').addEventListener('click', function(){
  var body = {
    titleAr: $('wfTitleAr').value.trim(),
    titleEn: $('wfTitleEn').value.trim(),
    type: $('wfType').value,
    year: Number($('wfYear').value) || new Date().getFullYear(),
    overviewAr: $('wfOverview').value.trim(),
    posterUrl: $('wfPoster').value.trim(),
    bannerUrl: $('wfBanner').value.trim(),
    genres: $('wfGenres').value.split(/[،,]/).map(function(g){ return g.trim(); }).filter(Boolean),
    isOngoing: $('wfOngoing').checked,
    isUpcoming: $('wfUpcoming').checked,
    isFeatured: $('wfFeatured').checked,
    isDubbed: $('wfDubbed').checked
  };
  if (!body.titleAr) { toast('العنوان العربي مطلوب', false); return; }
  var req = editingWorkId
    ? api('PUT', '/api/admin/works/' + encodeURIComponent(editingWorkId), body)
    : api('POST', '/api/admin/works', body);
  req.then(function(){
    toast('حُفظ العمل', true);
    showSection('worksView');
    loadWorks();
  }).catch(function(e){ if (e.message !== 'unauthorized') toast(e.message, false); });
});

function openWork(id){
  return api('GET', '/api/admin/works/' + encodeURIComponent(id)).then(function(data){
    currentWork = data.work;
    renderEpisodes();
    showSection('episodesView');
  }).catch(function(e){ if (e.message !== 'unauthorized') toast(e.message, false); });
}
function sortedEpisodes(){
  return (currentWork.episodes || []).slice().sort(function(a, b){
    return (Number(a.seasonNumber || 1) - Number(b.seasonNumber || 1)) ||
           (Number(a.number || 0) - Number(b.number || 0));
  });
}
function renderEpisodes(){
  $('episodesTitle').textContent = 'حلقات: ' + currentWork.titleAr;
  var eps = sortedEpisodes();
  if (!eps.length) {
    $('episodesList').innerHTML = '<p class="meta">لا حلقات بعد. أضف أول حلقة.</p>';
    return;
  }
  var html = '';
  var lastSeason = null;
  eps.forEach(function(ep){
    var season = Number(ep.seasonNumber || 1);
    if (season !== lastSeason) {
      html += '<h2>الموسم ' + season + '</h2>';
      lastSeason = season;
    }
    var srvCount = (ep.servers || []).length;
    html += '<div class="ep"><div class="num">' + esc(ep.number) + '</div>' +
      '<div style="flex:1;min-width:0"><div>' + esc(ep.titleAr || ('الحلقة ' + ep.number)) +
      (ep.isNew ? ' <span class="badge on">جديدة</span>' : '') + '</div>' +
      '<div class="meta">السيرفرات: ' + srvCount + '</div></div>' +
      '<button class="small primary" data-epact="servers" data-id="' + esc(ep.id) + '">السيرفرات</button>' +
      '<button class="small" data-epact="edit" data-id="' + esc(ep.id) + '">تعديل</button>' +
      '<button class="small danger" data-epact="del" data-id="' + esc(ep.id) + '">حذف</button></div>';
  });
  $('episodesList').innerHTML = html;
}
$('episodesList').addEventListener('click', function(ev){
  var btn = ev.target.closest('button[data-epact]');
  if (!btn) return;
  var id = btn.getAttribute('data-id');
  var ep = (currentWork.episodes || []).filter(function(e){ return e.id === id; })[0];
  if (!ep) return;
  var act = btn.getAttribute('data-epact');
  if (act === 'servers') openServers(ep);
  else if (act === 'edit') openEpForm(ep);
  else if (act === 'del') {
    if (!confirm('حذف الحلقة ' + ep.number + ' نهائياً؟')) return;
    api('DELETE', '/api/admin/works/' + encodeURIComponent(currentWork.id) +
        '/episodes/' + encodeURIComponent(id)).then(function(){
      toast('حُذفت الحلقة', true);
      openWork(currentWork.id);
    }).catch(function(e){ if (e.message !== 'unauthorized') toast(e.message, false); });
  }
});
$('backWorksBtn').addEventListener('click', function(){ showSection('worksView'); loadWorks(); });

function openEpForm(ep){
  editingEpId = ep ? ep.id : null;
  var eps = currentWork.episodes || [];
  var nextNumber = eps.reduce(function(m, e){ return Math.max(m, Number(e.number || 0)); }, 0) + 1;
  $('epFormTitle').textContent = ep ? 'تعديل حلقة' : 'حلقة جديدة';
  $('efSeason').value = ep ? (ep.seasonNumber || 1) : 1;
  $('efNumber').value = ep ? ep.number : nextNumber;
  $('efDuration').value = ep ? (ep.durationMin || 24) : 24;
  $('efTitle').value = ep ? (ep.titleAr || '') : '';
  $('efIsNew').checked = ep ? Boolean(ep.isNew) : false;
  showSection('epFormView');
}
$('newEpBtn').addEventListener('click', function(){ openEpForm(null); });
$('epCancelBtn').addEventListener('click', function(){ showSection('episodesView'); });
$('epSaveBtn').addEventListener('click', function(){
  var body = {
    seasonNumber: Number($('efSeason').value) || 1,
    number: Number($('efNumber').value) || 1,
    durationMin: Number($('efDuration').value) || 24,
    titleAr: $('efTitle').value.trim() || ('الحلقة ' + (Number($('efNumber').value) || 1)),
    isNew: $('efIsNew').checked
  };
  var base = '/api/admin/works/' + encodeURIComponent(currentWork.id) + '/episodes';
  var req = editingEpId
    ? api('PUT', base + '/' + encodeURIComponent(editingEpId), body)
    : api('POST', base, body);
  req.then(function(){
    toast('حُفظت الحلقة', true);
    openWork(currentWork.id);
  }).catch(function(e){ if (e.message !== 'unauthorized') toast(e.message, false); });
});

function openServers(ep){
  currentEp = ep;
  slotState = {};
  var playerUrls = ep.playerUrls || {};
  var downloadUrls = ep.downloadUrls || {};
  PLAYER_IDS.forEach(function(pid){
    slotState[pid] = {
      watch: playerUrls[pid] || '',
      download: downloadUrls[pid] || '',
      qualities: {},
      watchQualities: {},
      referers: {},
      embed: null
    };
    // خانات pid_quality في الخريطتين تُسترجع كما هي (مطابق لأدمن
    // التطبيق): تحميل الجودة ومشاهدتها، والمشاهدة العامة من أول خانة
    // جودة إن غاب المفتاح العام، فلا تمسح إعادة الحفظ مفاتيح الجودات.
    QUALITIES.forEach(function(q){
      var digits = q.replace('p', '');
      slotState[pid].qualities[q] =
        downloadUrls[pid + '_' + digits] || downloadUrls[pid + '_' + q] || '';
      slotState[pid].watchQualities[q] =
        playerUrls[pid + '_' + digits] || playerUrls[pid + '_' + q] || '';
      if (!slotState[pid].watch && slotState[pid].watchQualities[q]) {
        slotState[pid].watch = slotState[pid].watchQualities[q];
      }
    });
  });
  (ep.servers || []).forEach(function(s){
    var st = slotState[s.playerId];
    if (!st) return;
    if (s.referer) {
      if (!st.referers.base) st.referers.base = s.referer;
      if (QUALITIES.indexOf(s.quality) >= 0) st.referers[s.quality] = s.referer;
    }
    if (st.embed === null && s.id === s.playerId) st.embed = Boolean(s.isWebEmbed);
    if (!st.watch && s.url && (s.id === s.playerId || s.downloadUrl !== s.url)) st.watch = s.url;
    if (s.id === s.playerId && s.downloadUrl && !st.download) st.download = s.downloadUrl;
    var watchOnly = s.id === s.playerId ||
      (!s.downloadUrl && s.url === st.watch);
    if (!watchOnly && QUALITIES.indexOf(s.quality) >= 0) {
      st.qualities[s.quality] = s.downloadUrl || s.url || '';
      if (s.url && s.url !== s.downloadUrl && !st.watchQualities[s.quality]) {
        st.watchQualities[s.quality] = s.url;
      }
    }
  });
  $('serversTitle').textContent = 'سيرفرات الحلقة ' + ep.number + ' — ' + currentWork.titleAr;
  $('playerSearch').value = '';
  renderPlayers('');
  showSection('serversView');
}
function slotFilled(pid){
  var st = slotState[pid];
  if (st.watch.trim() || st.download.trim()) return true;
  return QUALITIES.some(function(q){
    return st.qualities[q].trim() || st.watchQualities[q].trim();
  });
}
function renderPlayers(query){
  var q = query.trim().toLowerCase();
  var list = PLAYER_IDS.filter(function(pid){ return !q || pid.toLowerCase().indexOf(q) >= 0; });
  $('playersList').innerHTML = list.map(function(pid, i){
    var st = slotState[pid];
    var filled = slotFilled(pid);
    return '<details class="player" data-pid="' + esc(pid) + '">' +
      '<summary><span class="meta">' + (i + 1) + '</span> ' + esc(pid) +
      (filled ? ' <span class="badge on">فيه روابط</span>' : '') + '</summary>' +
      '<div class="body">' +
      '<label>رابط المشاهدة</label>' +
      '<input dir="ltr" data-field="watch" value="' + esc(st.watch) + '">' +
      '<label>رابط التحميل</label>' +
      '<input dir="ltr" data-field="download" value="' + esc(st.download) + '">' +
      '<div class="qgrid">' + QUALITIES.map(function(qu){
        return '<div><label>مشاهدة ' + qu + '</label>' +
          '<input dir="ltr" data-field="qw:' + qu + '" value="' + esc(st.watchQualities[qu]) + '">' +
          '<label>تحميل ' + qu + '</label>' +
          '<input dir="ltr" data-field="q:' + qu + '" value="' + esc(st.qualities[qu]) + '"></div>';
      }).join('') + '</div>' +
      '</div></details>';
  }).join('') || '<p class="meta">لا مشغّل مطابق.</p>';
}
$('playersList').addEventListener('input', function(ev){
  var input = ev.target.closest('input[data-field]');
  if (!input) return;
  var details = input.closest('details[data-pid]');
  var pid = details.getAttribute('data-pid');
  var field = input.getAttribute('data-field');
  if (field === 'watch') slotState[pid].watch = input.value;
  else if (field === 'download') slotState[pid].download = input.value;
  else if (field.indexOf('qw:') === 0) slotState[pid].watchQualities[field.slice(3)] = input.value;
  else if (field.indexOf('q:') === 0) slotState[pid].qualities[field.slice(2)] = input.value;
});
var playerSearchTimer = null;
$('playerSearch').addEventListener('input', function(){
  clearTimeout(playerSearchTimer);
  var v = $('playerSearch').value;
  playerSearchTimer = setTimeout(function(){ renderPlayers(v); }, 200);
});
$('backEpsBtn').addEventListener('click', function(){ showSection('episodesView'); });
$('serversSaveBtn').addEventListener('click', function(){
  var playerUrls = {};
  var downloadUrls = {};
  var managed = {};
  PLAYER_IDS.forEach(function(pid){ managed[pid] = true; });
  var servers = (currentEp.servers || []).filter(function(s){
    return !s.playerId || !managed[s.playerId];
  }).map(function(s){
    return {
      id: s.id, name: s.name, quality: s.quality, url: s.url,
      playerId: s.playerId || '', downloadUrl: s.downloadUrl || '',
      isWebEmbed: Boolean(s.isWebEmbed), referer: s.referer || ''
    };
  });
  PLAYER_IDS.forEach(function(pid){
    var st = slotState[pid];
    var watch = st.watch.trim();
    var download = st.download.trim();
    if (watch) playerUrls[pid] = watch;
    if (download) downloadUrls[pid] = download;
    var made = 0;
    QUALITIES.forEach(function(q){
      var url = st.qualities[q].trim();
      var qWatch = st.watchQualities[q].trim();
      if (!url && !qWatch) return;
      var watchForQ = qWatch || watch || url;
      // خانة الجودة في الخريطتين بمفتاح pid_quality (أرقام فقط كما
      // يقرؤها سباق التطبيق): مشاهدة وتحميلاً، مطابقاً لحفظ أدمن التطبيق.
      var digits = q.replace('p', '');
      if (url) downloadUrls[pid + '_' + digits] = url;
      playerUrls[pid + '_' + digits] = watchForQ;
      servers.push({
        id: pid + '_' + q,
        name: pid,
        quality: q,
        url: watchForQ,
        playerId: pid,
        downloadUrl: url,
        isWebEmbed: Boolean(qWatch || watch),
        referer: st.referers[q] || st.referers.base || ''
      });
      made++;
    });
    if ((watch || download) && made === 0) {
      servers.push({
        id: pid,
        name: pid,
        quality: 'auto',
        url: watch || download,
        playerId: pid,
        downloadUrl: download,
        isWebEmbed: st.embed === null ? false : st.embed,
        referer: st.referers.base || ''
      });
    }
  });
  var path = '/api/admin/works/' + encodeURIComponent(currentWork.id) +
             '/episodes/' + encodeURIComponent(currentEp.id);
  api('PUT', path, { playerUrls: playerUrls, downloadUrls: downloadUrls, servers: servers })
    .then(function(data){
      currentEp = data.episode || currentEp;
      var idx = (currentWork.episodes || []).findIndex(function(e){ return e.id === currentEp.id; });
      if (idx >= 0) currentWork.episodes[idx] = currentEp;
      toast('حُفظت السيرفرات', true);
      openServers(currentEp);
    })
    .catch(function(e){ if (e.message !== 'unauthorized') toast(e.message, false); });
});

$('loginBtn').addEventListener('click', function(){
  var email = $('loginEmail').value.trim();
  var password = $('loginPass').value;
  if (!email || !password) { toast('أدخل البريد وكلمة المرور', false); return; }
  fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email, password: password })
  }).then(function(res){
    return res.json().catch(function(){ return {}; }).then(function(data){
      if (!res.ok) throw new Error(data.error || 'فشل تسجيل الدخول');
      if (!data.user || data.user.role !== 'admin') {
        throw new Error('هذا الحساب ليس أدمن');
      }
      token = data.token;
      localStorage.setItem('anime_striker_admin_token', token);
      $('loginPass').value = '';
      $('who').textContent = data.user.email || email;
      show('appView');
      showSection('worksView');
      loadWorks();
      toast('أهلاً بك', true);
    });
  }).catch(function(e){ toast(e.message, false); });
});
$('loginPass').addEventListener('keydown', function(ev){
  if (ev.key === 'Enter') $('loginBtn').click();
});
$('logoutBtn').addEventListener('click', function(){
  var done = function(){ forceLogin(''); toast('سُجّل الخروج', true); };
  if (!token) { done(); return; }
  api('POST', '/api/auth/logout', {}).then(done).catch(done);
});

if (token) {
  api('GET', '/api/auth/me').then(function(data){
    if (!data.user || data.user.role !== 'admin') { forceLogin('هذا الحساب ليس أدمن'); return; }
    $('who').textContent = data.user.email || '';
    show('appView');
    showSection('worksView');
    loadWorks();
  }).catch(function(){ /* forceLogin already handled 401 */ });
} else {
  show('loginView');
}
</script>
</body>
</html>`.replace('__PLAYER_IDS__', JSON.stringify(PLAYER_IDS));

app.get('/admin', (_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.send(ADMIN_PAGE_HTML);
});

app.get('/', (_req, res) => {
  res.json({
    service: 'Anivio Backend API',
    version: db.meta.apiVersion,
    status: 'ok',
    docsHint: 'GET /api/health, GET /api/config, GET /api/bootstrap, GET /api/home',
  });
});

app.get('/players', (_req, res) => {
  res.json({ count: PLAYER_IDS.length, players: PLAYER_IDS });
});

app.get('/app-version', (_req, res) => {
  res.json({
    latest_version: APP_UPDATE_CONFIG.latest_version,
    build_number: APP_UPDATE_CONFIG.build_number,
    download_url: APP_UPDATE_CONFIG.download_url,
    force_update: Boolean(APP_UPDATE_CONFIG.force_update),
    notes: String(APP_UPDATE_CONFIG.notes || ''),
  });
});

async function buildHealthPayload() {
  let pingMs = null;
  if (mongoDb && mongoState.connected) {
    const t0 = Date.now();
    try {
      await mongoDb.command({ ping: 1 });
      pingMs = Date.now() - t0;
    } catch (err) {
      mongoState.connected = false;
      mongoState.status = 'disconnected';
      mongoState.lastError = err?.message || 'ping failed';
      scheduleMongoReconnect();
    }
  }
  return {
    status: mongoState.connected ? 'ok' : 'degraded',
    server: {
      status: 'up',
      version: db.meta.apiVersion,
      uptimeSec: Math.floor(process.uptime()),
      timestamp: nowIso(),
      maintenanceMode: Boolean(db.appConfig.maintenanceMode),
    },
    mongodb: {
      connected: Boolean(mongoState.connected),
      status: mongoState.status,
      dbName: mongoState.dbName,
      pingMs,
      retryCount: mongoState.retryCount,
      lastConnectedAt: mongoState.lastConnectedAt,
      lastError: mongoState.lastError,
    },
  };
}

app.get('/health', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(await buildHealthPayload());
});

app.get('/api/health', async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(await buildHealthPayload());
});

app.get('/api/config', (_req, res) => {
  res.json({
    meta: db.meta,
    config: db.appConfig,
    themes: Array.from(VALID_THEMES),
    accents: Array.from(VALID_ACCENTS),
    scheduleDays: SCHEDULE_DAYS,
  });
});

app.get('/api/bootstrap', (req, res) => {
  const released = db.works.filter((w) => !w.isUpcoming);
  const userState = req.user ? {
    favorites: req.user.favorites || [],
    likes: req.user.likes || [],
    recommendations: req.user.recommendations || [],
    watchLater: req.user.watchLater || [],
    statusLists: req.user.statusLists || { watching: [], plan: [], favorites: [], completed: [] },
    ratings: req.user.ratings || {},
    remindedWorkIds: req.user.remindedWorkIds || [],
    recentSearches: req.user.recentSearches || [],
    watchHistory: req.user.watchHistory || [],
    customLists: req.user.customLists || [],
    downloads: (req.user.downloads || []).map(serializeDownload),
    notifications: (req.user.notifications || []).map(serializeNotification),
    unreadNotificationsCount: (req.user.notifications || []).filter((n) => !n.isRead).length,
  } : null;

  res.json({
    meta: db.meta,
    config: db.appConfig,
    user: req.user ? sanitizeUser(req.user, req.user.id) : null,
    userState,
    communitySettings: db.community.settings,
    genres: Array.from(new Set(released.flatMap((w) => w.genres || []))),
    counts: {
      works: db.works.length,
      anime: released.filter((w) => w.type === 'anime').length,
      series: released.filter((w) => w.type === 'series').length,
      movies: released.filter((w) => w.type === 'movie').length,
      upcoming: db.works.filter((w) => w.isUpcoming).length,
    },
  });
});

// ============================================================================
// MODULE 2: AUTHENTICATION, ACCOUNT & PRESENCE
// ============================================================================
app.post('/api/auth/register', rateLimit(20, 60000), (req, res) => {
  const { email, password, displayName, username, device, appVersion, phone, country } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'البريد الإلكتروني غير صالح' });
  }
  if (cleanEmail === ADMIN_EMAIL) {
    return res.status(403).json({ error: 'لا يمكن التسجيل بهذا البريد المحجوز' });
  }
  if (!password || String(password).length < 6) {
    return res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' });
  }
  if (db.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    return res.status(409).json({ error: 'البريد الإلكتروني مسجل مسبقاً' });
  }

  const normalizedHandle = normalizeUsername(username || cleanEmail.split('@')[0], 'user');
  if (RESERVED_USERNAMES.has(normalizedHandle.toLowerCase())) {
    return res.status(400).json({ error: 'اسم المستخدم محجوز للنظام' });
  }
  if (db.users.some((u) => u.username.toLowerCase() === normalizedHandle.toLowerCase())) {
    return res.status(409).json({ error: 'اسم المستخدم مستخدم بالفعل' });
  }

  const now = nowIso();
  const newUser = {
    id: uid('usr'),
    role: 'user',
    isGuest: false,
    email: cleanEmail,
    passwordHash: hashPassword(password),
    tokenVersion: 1,
    displayName: String(displayName || normalizedHandle).trim().slice(0, 60),
    username: normalizedHandle,
    bio: '',
    phone: String(phone || '').trim().slice(0, 30),
    country: String(country || '').trim().slice(0, 60),
    photoUrl: null,
    coverUrl: null,
    avatarPreset: Math.floor(Math.random() * 6),
    coverPreset: Math.floor(Math.random() * 6),
    avatarColorValues: [0xFFE11D48, 0xFF9333EA],
    badge: null,
    isBanned: false,
    banReason: '',
    isOnline: true,
    totalLogins: 1,
    device: String(device || 'Android').slice(0, 120),
    appVersion: String(appVersion || db.meta.appVersion).slice(0, 32),
    joinedAt: now,
    lastSeenAt: now,
    lastLoginAt: now,
    preferences: { themeId: 'obsidian', accentId: 'crimson', fontScale: 0.80 },
    notificationSettings: { episodes: true, system: true, community: true },
    deviceTokens: [],
    followers: [],
    following: [],
    favorites: [],
    likes: [],
    recommendations: [],
    watchLater: [],
    statusLists: { watching: [], plan: [], favorites: [], completed: [] },
    ratings: {},
    remindedWorkIds: [],
    recentSearches: [],
    watchHistory: [],
    customLists: [],
    downloads: [],
    notifications: [
      {
        id: uid('notif'),
        category: 'system',
        title: 'أهلاً بك في Anivio',
        body: 'تم إنشاء حسابك بنجاح. استمتع بمشاهدة الأنمي والمسلسلات والأفلام.',
        isRead: false,
        workId: null,
        episodeIndex: null,
        openPlayerDirectly: false,
        createdAt: now,
      },
    ],
    deletedNotifications: [],
    activities: [],
  };

  recordUserActivity(newUser, 'login', 'إنشاء حساب', 'Anivio');
  db.users.push(newUser);
  saveDb();

  const token = signToken({ sub: newUser.id, role: newUser.role, tv: newUser.tokenVersion });
  return res.status(201).json({ token, user: sanitizeUser(newUser, newUser.id) });
});

app.post('/api/auth/login', rateLimit(25, 60000), (req, res) => {
  const { identifier, email, password, device, appVersion } = req.body || {};
  const loginId = String(identifier || email || '').trim().toLowerCase();
  if (!loginId || !password) {
    return res.status(400).json({ error: 'يرجى إدخال البريد/اسم المستخدم وكلمة المرور' });
  }

  let user = db.users.find(
    (u) => u.email.toLowerCase() === loginId || u.username.toLowerCase() === loginId
  );
  if (!user && loginId === 'admin') {
    user = db.users.find((u) => u.email.toLowerCase() === ADMIN_EMAIL);
  }
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
  }
  if (user.isBanned) {
    return res.status(403).json({ error: 'تم حظر هذا الحساب', reason: user.banReason || '' });
  }

  const now = nowIso();
  user.isOnline = true;
  user.lastSeenAt = now;
  user.lastLoginAt = now;
  user.totalLogins = Number(user.totalLogins || 0) + 1;
  if (device) user.device = String(device).slice(0, 120);
  if (appVersion) user.appVersion = String(appVersion).slice(0, 32);
  recordUserActivity(user, 'login', 'تسجيل دخول', user.device || 'Android');
  saveDb();

  const token = signToken({ sub: user.id, role: user.role, tv: user.tokenVersion || 1 });
  return res.json({ token, user: sanitizeUser(user, user.id) });
});

app.post('/api/auth/google', rateLimit(25, 60000), (req, res) => {
  if (!db.appConfig.features.googleAuthEnabled) {
    return res.status(403).json({ error: 'تسجيل الدخول عبر Google معطّل حالياً' });
  }
  const { idToken, email, displayName, photoUrl, device, appVersion } = req.body || {};
  if (!idToken || String(idToken).trim().length < 10) {
    return res.status(400).json({ error: 'رمز تحقق Google (idToken) مطلوب' });
  }
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'البريد الإلكتروني من Google مطلوب' });
  }
  // Prevent privilege escalation into admin via unverified Google payload
  if (cleanEmail === ADMIN_EMAIL && !GOOGLE_CLIENT_ID) {
    return res.status(403).json({
      error: 'دخول حساب الإدارة عبر Google يتطلب تفعيل GOOGLE_CLIENT_ID على السيرفر، استخدم تسجيل الدخول بكلمة المرور.',
    });
  }

  const now = nowIso();
  let user = db.users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (user) {
    if (user.isBanned) {
      return res.status(403).json({ error: 'تم حظر هذا الحساب', reason: user.banReason || '' });
    }
    if (user.role === 'admin' && !GOOGLE_CLIENT_ID) {
      return res.status(403).json({ error: 'لا يمكن تسجيل دخول حساب الإدارة بدون تحقق Google الكامل' });
    }
    user.isOnline = true;
    user.lastSeenAt = now;
    user.lastLoginAt = now;
    user.totalLogins = Number(user.totalLogins || 0) + 1;
    if (photoUrl && !user.photoUrl) user.photoUrl = String(photoUrl);
    if (device) user.device = String(device).slice(0, 120);
    if (appVersion) user.appVersion = String(appVersion).slice(0, 32);
    recordUserActivity(user, 'login', 'دخول عبر Google', user.device || 'Android');
  } else {
    const baseHandle = normalizeUsername(cleanEmail.split('@')[0], 'guser');
    let finalHandle = baseHandle;
    if (RESERVED_USERNAMES.has(finalHandle.toLowerCase()) || db.users.some((u) => u.username.toLowerCase() === finalHandle.toLowerCase())) {
      finalHandle = `${baseHandle}_${crypto.randomBytes(2).toString('hex')}`;
    }
    user = {
      id: uid('usr'),
      role: 'user',
      isGuest: false,
      email: cleanEmail,
      passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
      tokenVersion: 1,
      displayName: String(displayName || finalHandle).trim().slice(0, 60),
      username: finalHandle,
      bio: '',
      phone: '',
      country: '',
      photoUrl: photoUrl ? String(photoUrl) : null,
      coverUrl: null,
      avatarPreset: 0,
      coverPreset: 0,
      avatarColorValues: [0xFF2563EB, 0xFF7C3AED],
      badge: null,
      isBanned: false,
      banReason: '',
      isOnline: true,
      totalLogins: 1,
      device: String(device || 'Android').slice(0, 120),
      appVersion: String(appVersion || db.meta.appVersion).slice(0, 32),
      joinedAt: now,
      lastSeenAt: now,
      lastLoginAt: now,
      preferences: { themeId: 'obsidian', accentId: 'crimson', fontScale: 0.80 },
      notificationSettings: { episodes: true, system: true, community: true },
      deviceTokens: [],
      followers: [],
      following: [],
      favorites: [],
      likes: [],
      recommendations: [],
      watchLater: [],
      statusLists: { watching: [], plan: [], favorites: [], completed: [] },
      ratings: {},
      remindedWorkIds: [],
      recentSearches: [],
      watchHistory: [],
      customLists: [],
      downloads: [],
      notifications: [],
      deletedNotifications: [],
      activities: [],
    };
    recordUserActivity(user, 'login', 'تسجيل عبر Google', 'Anivio');
    db.users.push(user);
  }

  saveDb();
  const token = signToken({ sub: user.id, role: user.role, tv: user.tokenVersion || 1 });
  return res.json({ token, user: sanitizeUser(user, user.id) });
});

app.post('/api/auth/guest', rateLimit(15, 60000), (req, res) => {
  if (!db.appConfig.features.guestModeEnabled) {
    return res.status(403).json({ error: 'وضع الزائر معطّل حالياً' });
  }
  const { device, appVersion } = req.body || {};
  const now = nowIso();
  const suffix = crypto.randomBytes(3).toString('hex');
  const guest = {
    id: uid('guest'),
    role: 'user',
    isGuest: true,
    email: `guest_${suffix}@anivio.local`,
    passwordHash: hashPassword(crypto.randomBytes(16).toString('hex')),
    tokenVersion: 1,
    displayName: `زائر ${suffix.toUpperCase()}`,
    username: `guest_${suffix}`,
    bio: '',
    phone: '',
    country: '',
    photoUrl: null,
    coverUrl: null,
    avatarPreset: 0,
    coverPreset: 0,
    avatarColorValues: [0xFF475569, 0xFF1E293B],
    badge: 'زائر',
    isBanned: false,
    banReason: '',
    isOnline: true,
    totalLogins: 1,
    device: String(device || 'Android').slice(0, 120),
    appVersion: String(appVersion || db.meta.appVersion).slice(0, 32),
    joinedAt: now,
    lastSeenAt: now,
    lastLoginAt: now,
    preferences: { themeId: 'obsidian', accentId: 'crimson', fontScale: 0.80 },
    notificationSettings: { episodes: true, system: true, community: true },
    deviceTokens: [],
    followers: [],
    following: [],
    favorites: [],
    likes: [],
    recommendations: [],
    watchLater: [],
    statusLists: { watching: [], plan: [], favorites: [], completed: [] },
    ratings: {},
    remindedWorkIds: [],
    recentSearches: [],
    watchHistory: [],
    customLists: [],
    downloads: [],
    notifications: [],
    deletedNotifications: [],
    activities: [],
  };
  db.users.push(guest);
  saveDb();

  const token = signToken({ sub: guest.id, role: 'user', tv: 1 });
  return res.status(201).json({ token, user: sanitizeUser(guest, guest.id) });
});

app.post('/api/auth/forgot-password', rateLimit(10, 60000), (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'يرجى إدخال بريد إلكتروني صحيح' });
  }
  const user = db.users.find((u) => u.email.toLowerCase() === cleanEmail && !u.isGuest);
  if (user) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    db.passwordResets = (db.passwordResets || []).filter((r) => r.userId !== user.id);
    db.passwordResets.push({
      userId: user.id,
      email: cleanEmail,
      code,
      expiresAt: Date.now() + 15 * 60 * 1000,
    });
    saveDb();
  }
  return res.json({
    ok: true,
    message: 'إذا كان البريد مسجلاً لدينا، فقد تم إرسال تعليمات إعادة تعيين كلمة المرور.',
  });
});

app.post('/api/auth/reset-password', rateLimit(10, 60000), (req, res) => {
  const { email, code, newPassword } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !code || !newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ error: 'يرجى إدخال البريد والرمز وكلمة مرور جديدة (6 أحرف+)' });
  }
  const idx = (db.passwordResets || []).findIndex(
    (r) => r.email === cleanEmail && r.code === String(code).trim() && Date.now() <= r.expiresAt
  );
  if (idx === -1) return res.status(400).json({ error: 'رمز التحقق غير صحيح أو منتهي الصلاحية' });
  const reset = db.passwordResets[idx];
  const user = db.users.find((u) => u.id === reset.userId);
  if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });

  user.passwordHash = hashPassword(newPassword);
  user.tokenVersion = (user.tokenVersion || 1) + 1;
  db.passwordResets.splice(idx, 1);
  saveDb();
  return res.json({ ok: true, message: 'تم تحديث كلمة المرور بنجاح' });
});

app.post('/api/auth/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ error: 'كلمة المرور الحالية والجديدة (6 أحرف+) مطلوبة' });
  }
  if (!verifyPassword(currentPassword, req.user.passwordHash)) {
    return res.status(401).json({ error: 'كلمة المرور الحالية غير صحيحة' });
  }
  req.user.passwordHash = hashPassword(newPassword);
  req.user.tokenVersion = (req.user.tokenVersion || 1) + 1;
  saveDb();
  const token = signToken({ sub: req.user.id, role: req.user.role, tv: req.user.tokenVersion });
  return res.json({ ok: true, token });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: sanitizeUser(req.user, req.user.id) });
});

app.post('/api/auth/heartbeat', requireAuth, (req, res) => {
  const { device, appVersion } = req.body || {};
  req.user.isOnline = true;
  req.user.lastSeenAt = nowIso();
  if (device) req.user.device = String(device).slice(0, 120);
  if (appVersion) req.user.appVersion = String(appVersion).slice(0, 32);
  const lastSync = lastPresenceSync.get(req.user.id) || 0;
  if (Date.now() - lastSync >= PRESENCE_SYNC_INTERVAL_MS) {
    lastPresenceSync.set(req.user.id, Date.now());
    if (mongoDb) {
      mongoDb.collection('users')
        .updateOne({ _id: req.user.id }, { $set: { isOnline: true, lastSeenAt: req.user.lastSeenAt } })
        .catch(() => {});
    }
  }
  res.json({ ok: true, lastSeenAt: req.user.lastSeenAt });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  req.user.isOnline = false;
  req.user.lastSeenAt = nowIso();
  if (req.token) {
    const decoded = verifyToken(req.token);
    db.revokedTokens.push({ token: req.token, exp: decoded?.exp || Date.now() + TOKEN_TTL_MS });
    pruneRevokedTokens();
  }
  saveDb();
  res.json({ ok: true });
});

app.delete('/api/auth/account', requireAuth, (req, res) => {
  if (req.user.role === 'admin') {
    return res.status(400).json({ error: 'لا يمكن حذف حساب الإدارة من هذا المسار' });
  }
  const targetId = req.user.id;
  req.user.deletedAt = nowIso();
  mongoSoftDelete('users', targetId, targetId);
  db.users = db.users.filter((u) => u.id !== targetId);
  for (const u of db.users) {
    u.followers = (u.followers || []).filter((id) => id !== targetId);
    u.following = (u.following || []).filter((id) => id !== targetId);
  }
  if (req.token) db.revokedTokens.push({ token: req.token, exp: Date.now() + TOKEN_TTL_MS });
  saveDb();
  res.json({ ok: true, deleted: true });
});

// ============================================================================
// MODULE 3: PROFILE, FOLLOWERS, ACTIVITY & PREFERENCES
// ============================================================================
app.get('/api/profile', requireAuth, (req, res) => {
  const u = req.user;
  const resolveWorks = (ids) => (ids || [])
    .map((id) => db.works.find((w) => w.id === id))
    .filter(Boolean)
    .map((w) => serializeWork(w, { includeEpisodes: false }));

  res.json({
    user: sanitizeUser(u, u.id),
    watching: (u.watchHistory || []).map((h) => {
      const work = db.works.find((w) => w.id === h.workId);
      return work ? { ...h, work: serializeWork(work, { includeEpisodes: false }) } : null;
    }).filter(Boolean),
    favorites: resolveWorks(u.favorites),
    recommendations: resolveWorks(u.recommendations),
    watchLater: resolveWorks(u.watchLater),
  });
});

// Static profile subpaths BEFORE /api/profile/:userId
app.get('/api/profile/username-available', (req, res) => {
  const raw = String(req.query.username || '').trim();
  const normalized = normalizeUsername(raw, '');
  if (!raw || normalized.length < 3 || RESERVED_USERNAMES.has(normalized.toLowerCase())) {
    return res.json({ username: normalized, available: false });
  }
  const taken = db.users.some(
    (u) => u.username.toLowerCase() === normalized.toLowerCase() && (!req.user || u.id !== req.user.id)
  );
  return res.json({ username: normalized, available: !taken });
});

app.get('/api/profile/activity', requireAuth, (req, res) => {
  const uidTarget = req.user.id;
  const comments = [];
  for (const [workKey, list] of Object.entries(db.commentsByKey || {})) {
    for (const c of list || []) {
      if (c.userId === uidTarget) comments.push(serializeComment(c, workKey, req.user));
    }
  }
  comments.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const communityPosts = db.community.posts
    .filter((p) => p.userId === uidTarget && !p.isHidden)
    .map((p) => serializePost(p, req.user));

  const communityReplies = [];
  for (const p of db.community.posts) {
    if (p.isHidden) continue;
    for (const r of p.replies || []) {
      if (r.userId === uidTarget) {
        communityReplies.push({
          postId: p.id,
          postTitle: p.title,
          reply: serializeReply(r),
        });
      }
    }
  }

  res.json({
    totalCommentsCount: comments.length,
    comments,
    communityPosts,
    communityReplies,
    activityLog: (req.user.activities || []).map((a) => ({
      id: a.id,
      category: a.category,
      actionLabel: a.actionLabel,
      targetTitle: a.targetTitle,
      timeAgo: formatTimeAgoAr(a.createdAt),
      createdAt: a.createdAt,
    })),
  });
});

app.get('/api/profile/:userId', (req, res) => {
  const target = db.users.find((u) => u.id === req.params.userId || u.username === req.params.userId);
  if (!target) return res.status(404).json({ error: 'المستخدم غير موجود' });
  const resolveWorks = (ids) => (ids || [])
    .map((id) => db.works.find((w) => w.id === id))
    .filter(Boolean)
    .map((w) => serializeWork(w, { includeEpisodes: false }));

  res.json({
    user: sanitizePublicUser(target),
    isFollowing: req.user ? (target.followers || []).includes(req.user.id) : false,
    watching: (target.watchHistory || []).map((h) => {
      const work = db.works.find((w) => w.id === h.workId);
      return work ? { ...h, work: serializeWork(work, { includeEpisodes: false }) } : null;
    }).filter(Boolean),
    favorites: resolveWorks(target.favorites),
    recommendations: resolveWorks(target.recommendations),
  });
});

app.get('/api/profile/:userId/followers', (req, res) => {
  const target = db.users.find((u) => u.id === req.params.userId || u.username === req.params.userId);
  if (!target) return res.status(404).json({ error: 'المستخدم غير موجود' });
  const users = (target.followers || [])
    .map((id) => db.users.find((u) => u.id === id))
    .filter(Boolean)
    .map(sanitizePublicUser);
  res.json({ total: users.length, users });
});

app.get('/api/profile/:userId/following', (req, res) => {
  const target = db.users.find((u) => u.id === req.params.userId || u.username === req.params.userId);
  if (!target) return res.status(404).json({ error: 'المستخدم غير موجود' });
  const users = (target.following || [])
    .map((id) => db.users.find((u) => u.id === id))
    .filter(Boolean)
    .map(sanitizePublicUser);
  res.json({ total: users.length, users });
});

app.patch('/api/profile', requireAuth, (req, res) => {
  const {
    displayName, username, bio, phone, country,
    photoUrl, coverUrl, clearPhotoUrl, clearCoverUrl,
    avatarPreset, coverPreset, avatarColorValues,
  } = req.body || {};

  if (displayName !== undefined) {
    const clean = String(displayName).trim();
    if (!clean) return res.status(400).json({ error: 'الاسم المعروض لا يمكن أن يكون فارغاً' });
    req.user.displayName = clean.slice(0, 60);
  }
  if (username !== undefined) {
    const handle = normalizeUsername(username, '');
    if (handle.length < 3) return res.status(400).json({ error: 'اسم المستخدم قصير جداً (3 أحرف على الأقل)' });
    if (RESERVED_USERNAMES.has(handle.toLowerCase()) && req.user.role !== 'admin') {
      return res.status(400).json({ error: 'اسم المستخدم محجوز للنظام' });
    }
    const taken = db.users.some(
      (u) => u.id !== req.user.id && u.username.toLowerCase() === handle.toLowerCase()
    );
    if (taken) return res.status(409).json({ error: 'اسم المستخدم مستخدم بالفعل' });
    req.user.username = handle;
  }
  if (bio !== undefined) req.user.bio = String(bio).trim().slice(0, 120);
  if (phone !== undefined) req.user.phone = String(phone).trim().slice(0, 30);
  if (country !== undefined) req.user.country = String(country).trim().slice(0, 60);

  if (clearPhotoUrl === true || photoUrl === null) req.user.photoUrl = null;
  else if (photoUrl !== undefined) req.user.photoUrl = String(photoUrl);

  if (clearCoverUrl === true || coverUrl === null) req.user.coverUrl = null;
  else if (coverUrl !== undefined) req.user.coverUrl = String(coverUrl);

  if (avatarPreset !== undefined) req.user.avatarPreset = clamp(Number(avatarPreset) || 0, 0, 5);
  if (coverPreset !== undefined) req.user.coverPreset = clamp(Number(coverPreset) || 0, 0, 5);
  if (Array.isArray(avatarColorValues) && avatarColorValues.length >= 2) {
    req.user.avatarColorValues = avatarColorValues.slice(0, 2).map((v) => Number(v) || 0xFFE11D48);
  }

  recordUserActivity(req.user, 'login', 'تحديث الملف الشخصي', req.user.displayName);
  saveDb();
  res.json({ user: sanitizeUser(req.user, req.user.id) });
});

app.post('/api/profile/:userId/follow', requireAuth, (req, res) => {
  const target = db.users.find((u) => u.id === req.params.userId);
  if (!target) return res.status(404).json({ error: 'المستخدم غير موجود' });
  if (target.id === req.user.id) return res.status(400).json({ error: 'لا يمكنك متابعة نفسك' });

  target.followers = target.followers || [];
  req.user.following = req.user.following || [];
  const idx = target.followers.indexOf(req.user.id);
  let following = false;
  if (idx === -1) {
    target.followers.push(req.user.id);
    if (!req.user.following.includes(target.id)) req.user.following.push(target.id);
    following = true;
  } else {
    target.followers.splice(idx, 1);
    req.user.following = req.user.following.filter((id) => id !== target.id);
  }
  saveDb();
  res.json({
    targetUserId: target.id,
    following,
    followersCount: target.followers.length,
    followingCount: req.user.following.length,
  });
});

app.get('/api/preferences', requireAuth, (req, res) => {
  res.json({ preferences: req.user.preferences });
});

app.patch('/api/preferences', requireAuth, (req, res) => {
  const { themeId, accentId, fontScale } = req.body || {};
  req.user.preferences = req.user.preferences || { themeId: 'obsidian', accentId: 'crimson', fontScale: 0.80 };

  if (themeId !== undefined) {
    const t = String(themeId);
    if (!VALID_THEMES.has(t)) return res.status(400).json({ error: 'سمة غير صالحة', validThemes: Array.from(VALID_THEMES) });
    req.user.preferences.themeId = t;
  }
  if (accentId !== undefined) {
    const a = String(accentId);
    if (!VALID_ACCENTS.has(a)) return res.status(400).json({ error: 'لون تمييز غير صالح', validAccents: Array.from(VALID_ACCENTS) });
    req.user.preferences.accentId = a;
  }
  if (fontScale !== undefined) {
    const val = Number(fontScale);
    if (!Number.isNaN(val)) req.user.preferences.fontScale = Number(clamp(val, 0.70, 1.08).toFixed(2));
  }
  saveDb();
  res.json({ preferences: req.user.preferences });
});

app.post('/api/preferences/reset', requireAuth, (req, res) => {
  const fields = Array.isArray(req.body?.fields) ? req.body.fields : ['themeId', 'accentId', 'fontScale'];
  req.user.preferences = req.user.preferences || { themeId: 'obsidian', accentId: 'crimson', fontScale: 0.80 };
  if (fields.includes('themeId')) req.user.preferences.themeId = 'obsidian';
  if (fields.includes('accentId')) req.user.preferences.accentId = 'crimson';
  if (fields.includes('fontScale')) req.user.preferences.fontScale = 0.80;
  saveDb();
  res.json({ preferences: req.user.preferences });
});

// ============================================================================
// MODULE 4: HOME, CATALOG, SEARCH, GENRES & SCHEDULE
// ============================================================================
function sortWorksList(list, sortMode = 'default') {
  const copy = [...list];
  switch (sortMode) {
    case 'rating':
      return copy.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    case 'views':
      return copy.sort((a, b) => (b.views || 0) - (a.views || 0));
    case 'newest':
    case 'year':
      return copy.sort((a, b) => (b.year || 0) - (a.year || 0));
    case 'mostEpisodes':
      return copy.sort((a, b) => (b.episodes?.length || 0) - (a.episodes?.length || 0));
    case 'alpha':
      return copy.sort((a, b) => String(a.titleAr || '').localeCompare(String(b.titleAr || ''), 'ar'));
    case 'default':
    default:
      return copy;
  }
}

function paginate(items, page = 1, limit = 20) {
  const p = Math.max(1, Number(page) || 1);
  const l = clamp(Number(limit) || 20, 1, 50);
  const start = (p - 1) * l;
  return {
    total: items.length,
    page: p,
    limit: l,
    hasMore: start + l < items.length,
    items: items.slice(start, start + l),
  };
}

function computeSmartSuggestions(user, limit = 6) {
  const released = db.works.filter((w) => !w.isUpcoming);
  if (!user) return sortWorksList(released, 'rating').slice(0, limit);

  const seenIds = new Set([
    ...(user.favorites || []),
    ...(user.watchHistory || []).map((h) => h.workId),
  ]);
  const genreWeights = {};
  for (const wid of seenIds) {
    const w = db.works.find((x) => x.id === wid);
    for (const g of w?.genres || []) {
      genreWeights[g] = (genreWeights[g] || 0) + 1;
    }
  }
  const candidates = released.filter((w) => !seenIds.has(w.id));
  const pool = candidates.length > 0 ? candidates : released;
  return pool
    .map((w) => {
      const score = (w.genres || []).reduce((acc, g) => acc + (genreWeights[g] || 0), 0);
      return { work: w, score };
    })
    .sort((a, b) => (b.score - a.score) || ((b.work.rating || 0) - (a.work.rating || 0)))
    .slice(0, limit)
    .map((x) => x.work);
}

app.get('/api/home', (req, res) => {
  const genre = req.query.genre ? String(req.query.genre).trim() : '';
  let released = db.works.filter((w) => !w.isUpcoming);
  if (genre) released = released.filter((w) => (w.genres || []).includes(genre));

  const hero = released.filter((w) => w.isFeatured).slice(0, 6).map((w) => serializeWork(w, { includeEpisodes: false }));
  const topAnime = sortWorksList(released.filter((w) => w.type === 'anime'), 'views').slice(0, 10).map((w) => serializeWork(w, { includeEpisodes: false }));
  const topSeries = sortWorksList(released.filter((w) => w.type === 'series'), 'views').slice(0, 10).map((w) => serializeWork(w, { includeEpisodes: false }));
  const topMovies = sortWorksList(released.filter((w) => w.type === 'movie'), 'views').slice(0, 10).map((w) => serializeWork(w, { includeEpisodes: false }));
  const recentlyAdded = sortWorksList(released, 'newest').slice(0, 10).map((w) => serializeWork(w, { includeEpisodes: false }));
  const upcoming = db.works.filter((w) => w.isUpcoming).map((w) => serializeWork(w, { includeEpisodes: false }));

  const continueWatching = req.user
    ? (req.user.watchHistory || []).map((h) => {
        const work = db.works.find((w) => w.id === h.workId);
        return work ? { ...h, work: serializeWork(work, { includeEpisodes: false }) } : null;
      }).filter(Boolean)
    : [];

  res.json({
    genre: genre || null,
    unreadNotificationsCount: req.user ? (req.user.notifications || []).filter((n) => !n.isRead).length : 0,
    hero,
    continueWatching,
    topAnime,
    topSeries,
    topMovies,
    recentlyAdded,
    upcoming,
  });
});

app.get('/api/works', (req, res) => {
  const {
    type, genre, status, dubbed, era, year, yearMin, yearMax,
    minRating, maxEpisodes, q, sort = 'default',
    includeUpcoming = 'false', page = 1, limit = 50,
  } = req.query;

  let items = [...db.works];
  if (status === 'upcoming') {
    items = items.filter((w) => w.isUpcoming);
  } else if (status === 'released' || includeUpcoming !== 'true') {
    items = items.filter((w) => !w.isUpcoming);
  }

  if (type && type !== 'all') items = items.filter((w) => w.type === type);
  if (genre) items = items.filter((w) => (w.genres || []).includes(String(genre)));

  if (status === 'ongoing') items = items.filter((w) => w.isOngoing && !w.isUpcoming);
  else if (status === 'completed') items = items.filter((w) => !w.isOngoing && !w.isUpcoming && w.type !== 'movie');
  else if (status === 'shortSeason') items = items.filter((w) => !w.isUpcoming && (w.episodes?.length || 0) > 0 && (w.episodes?.length || 0) <= 10);

  if (dubbed === 'true') items = items.filter((w) => w.isDubbed);
  if (dubbed === 'false') items = items.filter((w) => !w.isDubbed);

  if (year) items = items.filter((w) => Number(w.year) === Number(year));
  if (yearMin) items = items.filter((w) => Number(w.year) >= Number(yearMin));
  if (yearMax) items = items.filter((w) => Number(w.year) <= Number(yearMax));
  if (era === 'recent2024') items = items.filter((w) => Number(w.year) >= 2024);
  else if (era === 'mid2020') items = items.filter((w) => Number(w.year) >= 2020 && Number(w.year) <= 2023);
  else if (era === 'classic') items = items.filter((w) => Number(w.year) < 2020);

  if (minRating) items = items.filter((w) => Number(w.rating) >= Number(minRating));
  if (maxEpisodes) items = items.filter((w) => (w.episodes?.length || 0) <= Number(maxEpisodes));

  if (q && String(q).trim()) {
    const query = String(q).trim().toLowerCase();
    items = items.filter((w) =>
      String(w.titleAr || '').toLowerCase().includes(query) ||
      String(w.titleEn || '').toLowerCase().includes(query) ||
      (w.genres || []).some((g) => g.toLowerCase().includes(query))
    );
  }

  const sorted = sortWorksList(items, String(sort)).map((w) => serializeWork(w, { includeEpisodes: false }));
  const spotlight = sorted.find((w) => w.isFeatured) || sorted[0] || null;
  const paged = paginate(sorted, page, limit);
  res.json({ ...paged, spotlight });
});

// Static /api/works/* routes MUST stay above /api/works/:workId
app.get('/api/works/hero', (_req, res) => {
  const items = db.works.filter((w) => !w.isUpcoming && w.isFeatured).map((w) => serializeWork(w, { includeEpisodes: false }));
  res.json({ total: items.length, items });
});

app.get('/api/works/top-rated', (req, res) => {
  const { page = 1, limit = 50 } = req.query;
  const items = sortWorksList(db.works.filter((w) => !w.isUpcoming), 'rating').map((w) => serializeWork(w, { includeEpisodes: false }));
  res.json(paginate(items, page, limit));
});

app.get('/api/works/anime', (req, res) => {
  const { sort = 'default', page = 1, limit = 50 } = req.query;
  const items = sortWorksList(db.works.filter((w) => !w.isUpcoming && w.type === 'anime'), String(sort)).map((w) => serializeWork(w, { includeEpisodes: false }));
  res.json(paginate(items, page, limit));
});

app.get('/api/works/anime/top', (_req, res) => {
  const items = sortWorksList(db.works.filter((w) => !w.isUpcoming && w.type === 'anime'), 'views').slice(0, 10).map((w) => serializeWork(w, { includeEpisodes: false }));
  res.json({ total: items.length, items });
});

app.get('/api/works/series', (req, res) => {
  const { sort = 'default', page = 1, limit = 50 } = req.query;
  const items = sortWorksList(db.works.filter((w) => !w.isUpcoming && w.type === 'series'), String(sort)).map((w) => serializeWork(w, { includeEpisodes: false }));
  res.json(paginate(items, page, limit));
});

app.get('/api/works/series/top', (_req, res) => {
  const items = sortWorksList(db.works.filter((w) => !w.isUpcoming && w.type === 'series'), 'views').slice(0, 10).map((w) => serializeWork(w, { includeEpisodes: false }));
  res.json({ total: items.length, items });
});

app.get('/api/works/movies', (req, res) => {
  const { sort = 'views', page = 1, limit = 50 } = req.query;
  const items = sortWorksList(db.works.filter((w) => !w.isUpcoming && w.type === 'movie'), String(sort)).map((w) => serializeWork(w, { includeEpisodes: false }));
  res.json(paginate(items, page, limit));
});

app.get('/api/works/movies/top', (_req, res) => {
  const items = sortWorksList(db.works.filter((w) => !w.isUpcoming && w.type === 'movie'), 'views').slice(0, 10).map((w) => serializeWork(w, { includeEpisodes: false }));
  res.json({ total: items.length, items });
});

app.get('/api/works/recent', (req, res) => {
  const { sort = 'newest', page = 1, limit = 10 } = req.query;
  const items = sortWorksList(db.works.filter((w) => !w.isUpcoming), String(sort)).map((w) => serializeWork(w, { includeEpisodes: false }));
  res.json(paginate(items, page, limit));
});

app.get('/api/works/upcoming', (req, res) => {
  const { sort = 'default', page = 1, limit = 50 } = req.query;
  const items = sortWorksList(db.works.filter((w) => w.isUpcoming), String(sort)).map((w) => serializeWork(w, { includeEpisodes: false }));
  res.json(paginate(items, page, limit));
});

app.get('/api/works/random', (req, res) => {
  const { type, genre, status, dubbed, era, minRating, maxEpisodes, source, listId, smart } = req.query;
  let pool = db.works.filter((w) => !w.isUpcoming);

  if (smart === 'true') {
    pool = computeSmartSuggestions(req.user, 12);
  } else if (source === 'favorites' && req.user) {
    pool = pool.filter((w) => (req.user.favorites || []).includes(w.id));
  } else if (source === 'rated' && req.user) {
    pool = pool.filter((w) => req.user.ratings && Object.prototype.hasOwnProperty.call(req.user.ratings, w.id));
  } else if (source === 'list' && listId && req.user) {
    const list = (req.user.customLists || []).find((l) => l.id === listId);
    pool = list ? pool.filter((w) => (list.workIds || []).includes(w.id)) : [];
  }

  if (type && type !== 'all') pool = pool.filter((w) => w.type === type);
  if (genre) pool = pool.filter((w) => (w.genres || []).includes(String(genre)));
  if (status === 'ongoing') pool = pool.filter((w) => w.isOngoing);
  if (status === 'completed') pool = pool.filter((w) => !w.isOngoing && w.type !== 'movie');
  if (status === 'shortSeason') pool = pool.filter((w) => (w.episodes?.length || 0) <= 10);
  if (dubbed === 'true') pool = pool.filter((w) => w.isDubbed);
  if (era === 'recent2024') pool = pool.filter((w) => Number(w.year) >= 2024);
  else if (era === 'mid2020') pool = pool.filter((w) => Number(w.year) >= 2020 && Number(w.year) <= 2023);
  else if (era === 'classic') pool = pool.filter((w) => Number(w.year) < 2020);
  if (minRating) pool = pool.filter((w) => Number(w.rating) >= Number(minRating));
  if (maxEpisodes) pool = pool.filter((w) => (w.episodes?.length || 0) <= Number(maxEpisodes));

  if (pool.length === 0) return res.status(404).json({ error: 'لا توجد أعمال مطابقة للاختيار العشوائي' });
  const picked = pool[Math.floor(Math.random() * pool.length)];
  return res.json({ work: serializeWork(picked, { includeEpisodes: false }) });
});

app.get('/api/works/:workId', (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });

  let userState = null;
  if (req.user) {
    const sl = req.user.statusLists || { watching: [], plan: [], favorites: [], completed: [] };
    const savedLists = Array.from(VALID_STATUS_LISTS).filter((k) => (sl[k] || []).includes(work.id));
    const customListIds = (req.user.customLists || [])
      .filter((l) => (l.workIds || []).includes(work.id))
      .map((l) => l.id);
    userState = {
      isFavorite: (req.user.favorites || []).includes(work.id),
      isLiked: (req.user.likes || []).includes(work.id),
      isRecommended: (req.user.recommendations || []).includes(work.id),
      isWatchLater: (req.user.watchLater || []).includes(work.id),
      isReminded: (req.user.remindedWorkIds || []).includes(work.id),
      userRating: req.user.ratings?.[work.id] ?? null,
      savedLists,
      customListIds,
      watchProgress: (req.user.watchHistory || []).find((h) => h.workId === work.id) || null,
    };
  }
  const comments = (db.commentsByKey[work.id] || []).map((c) => serializeComment(c, work.id, req.user));
  res.json({ work: serializeWork(work, { includeEpisodes: true }), userState, comments });
});

app.get('/api/works/:workId/similar', (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const genres = new Set(work.genres || []);
  const items = db.works
    .filter((w) => w.id !== work.id && !w.isUpcoming)
    .map((w) => ({
      work: w,
      overlap: (w.genres || []).filter((g) => genres.has(g)).length + (w.type === work.type ? 1 : 0),
    }))
    .sort((a, b) => (b.overlap - a.overlap) || ((b.work.rating || 0) - (a.work.rating || 0)))
    .slice(0, clamp(Number(req.query.limit) || 8, 1, 20))
    .map((x) => serializeWork(x.work, { includeEpisodes: false }));
  res.json({ total: items.length, items });
});

app.post('/api/works/:workId/view', (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  work.views = Number(work.views || 0) + 1;
  if (req.user) recordUserActivity(req.user, 'watch', 'تصفح عمل', work.titleAr);
  saveDb();
  res.json({ workId: work.id, views: work.views });
});

app.post('/api/works/:workId/share', (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  res.json({
    workId: work.id,
    titleAr: work.titleAr,
    shareUrl: `https://anivio.app/work/${work.id}`,
    shareText: `شاهد ${work.titleAr} على تطبيق Anivio`,
  });
});

app.get('/api/works/:workId/lists', requireAuth, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const sl = req.user.statusLists || { watching: [], plan: [], favorites: [], completed: [] };
  const statusLists = Array.from(VALID_STATUS_LISTS).filter((k) => (sl[k] || []).includes(work.id));
  const customListIds = (req.user.customLists || [])
    .filter((l) => (l.workIds || []).includes(work.id))
    .map((l) => l.id);
  res.json({ workId: work.id, statusLists, customListIds });
});

app.put('/api/works/:workId/lists', requireAuth, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });

  const requestedStatus = Array.isArray(req.body?.statusLists)
    ? req.body.statusLists.filter((k) => VALID_STATUS_LISTS.has(k))
    : [];
  req.user.statusLists = req.user.statusLists || { watching: [], plan: [], favorites: [], completed: [] };
  for (const key of VALID_STATUS_LISTS) {
    const arr = (req.user.statusLists[key] || []).filter((id) => id !== work.id);
    if (requestedStatus.includes(key)) arr.push(work.id);
    req.user.statusLists[key] = arr;
  }

  // Keep user.favorites synced with statusLists.favorites
  req.user.favorites = (req.user.favorites || []).filter((id) => id !== work.id);
  if (requestedStatus.includes('favorites')) req.user.favorites.unshift(work.id);

  if (Array.isArray(req.body?.customListIds)) {
    const targetIds = new Set(req.body.customListIds);
    for (const cl of req.user.customLists || []) {
      const has = (cl.workIds || []).includes(work.id);
      if (targetIds.has(cl.id) && !has) cl.workIds.push(work.id);
      if (!targetIds.has(cl.id) && has) cl.workIds = cl.workIds.filter((id) => id !== work.id);
    }
  }

  saveDb();
  res.json({
    workId: work.id,
    statusLists: requestedStatus,
    customListIds: (req.user.customLists || []).filter((l) => (l.workIds || []).includes(work.id)).map((l) => l.id),
    isFavorite: req.user.favorites.includes(work.id),
  });
});

// Search utilities
app.get('/api/search/recent', requireAuth, (req, res) => {
  res.json({ items: req.user.recentSearches || [] });
});

app.post('/api/search/recent', requireAuth, (req, res) => {
  const q = String(req.body?.query || '').trim().slice(0, 80);
  if (!q) return res.status(400).json({ error: 'كلمة البحث مطلوبة' });
  req.user.recentSearches = [q, ...(req.user.recentSearches || []).filter((x) => x !== q)].slice(0, 15);
  saveDb();
  res.json({ items: req.user.recentSearches });
});

app.delete('/api/search/recent', requireAuth, (req, res) => {
  const q = req.query.query ? String(req.query.query) : null;
  if (q) req.user.recentSearches = (req.user.recentSearches || []).filter((x) => x !== q);
  else req.user.recentSearches = [];
  saveDb();
  res.json({ ok: true, items: req.user.recentSearches });
});

app.get('/api/search/trending', (_req, res) => {
  const items = sortWorksList(db.works.filter((w) => !w.isUpcoming), 'views')
    .slice(0, 8)
    .map((w) => ({ id: w.id, titleAr: w.titleAr, type: w.type, rating: w.rating }));
  res.json({ items });
});

app.get('/api/search/suggestions', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (!q) return res.json({ items: [] });
  const items = db.works
    .filter((w) =>
      String(w.titleAr || '').toLowerCase().includes(q) ||
      String(w.titleEn || '').toLowerCase().includes(q) ||
      (w.genres || []).some((g) => g.toLowerCase().includes(q))
    )
    .slice(0, 8)
    .map((w) => ({ id: w.id, titleAr: w.titleAr, titleEn: w.titleEn, type: w.type, posterUrl: w.posterUrl }));
  res.json({ items });
});

app.get('/api/genres', (req, res) => {
  const { type } = req.query;
  let works = db.works.filter((w) => !w.isUpcoming);
  if (type && type !== 'all') works = works.filter((w) => w.type === type);
  const countsMap = {};
  for (const w of works) {
    for (const g of w.genres || []) countsMap[g] = (countsMap[g] || 0) + 1;
  }
  const items = Object.entries(countsMap)
    .sort((a, b) => b[1] - a[1])
    .map(([genre, count]) => ({ genre, count }));
  res.json({ genres: items.map((x) => x.genre), items });
});

// Schedule & Reminders (static /reminders MUST be before /:dayAr)
app.get('/api/schedule/reminders', requireAuth, (req, res) => {
  const workIds = (req.user.remindedWorkIds || []).filter((id) => db.works.some((w) => w.id === id));
  const reminders = workIds.map((id) => {
    const w = db.works.find((x) => x.id === id);
    return {
      workId: w.id,
      titleAr: w.titleAr,
      releaseDayAr: w.releaseDayAr || null,
      releaseTimeAr: w.releaseTimeAr || '20:00',
    };
  });
  res.json({ workIds, reminders });
});

app.post('/api/schedule/:workId/remind', requireAuth, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  req.user.remindedWorkIds = req.user.remindedWorkIds || [];
  const idx = req.user.remindedWorkIds.indexOf(work.id);
  let reminded = false;
  if (idx === -1) {
    req.user.remindedWorkIds.push(work.id);
    reminded = true;
  } else {
    req.user.remindedWorkIds.splice(idx, 1);
  }
  saveDb();
  res.json({
    workId: work.id,
    reminded,
    releaseDayAr: work.releaseDayAr || null,
    releaseTimeAr: work.releaseTimeAr || '20:00',
  });
});

app.get('/api/schedule', (req, res) => {
  const { type } = req.query;
  const schedule = {};
  const counts = {};
  for (const day of SCHEDULE_DAYS) {
    let dayWorks = db.works.filter((w) => w.releaseDayAr === day);
    if (type && type !== 'all') dayWorks = dayWorks.filter((w) => w.type === type);
    schedule[day] = dayWorks.map((w) => serializeWork(w, { includeEpisodes: false }));
    counts[day] = dayWorks.length;
  }
  res.json({
    days: SCHEDULE_DAYS,
    counts,
    remindedWorkIds: req.user ? (req.user.remindedWorkIds || []) : [],
    schedule,
  });
});

app.get('/api/schedule/:dayAr', (req, res) => {
  const { type } = req.query;
  let day = req.params.dayAr;
  try {
    day = decodeURIComponent(day);
  } catch {
    return res.status(400).json({ error: 'صيغة اليوم غير صالحة' });
  }
  let items = db.works.filter((w) => w.releaseDayAr === day);
  if (type && type !== 'all') items = items.filter((w) => w.type === type);
  res.json({
    day,
    total: items.length,
    remindedWorkIds: req.user ? (req.user.remindedWorkIds || []) : [],
    items: items.map((w) => serializeWork(w, { includeEpisodes: false })),
  });
});

// ============================================================================
// MODULE 5: SEASONS, EPISODES, SERVERS & STREAM RESOLUTION
// ============================================================================
app.get('/api/works/:workId/seasons', (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const map = {};
  for (const ep of work.episodes || []) {
    const s = ep.seasonNumber || 1;
    map[s] = (map[s] || 0) + 1;
  }
  const seasons = Object.keys(map)
    .map(Number)
    .sort((a, b) => a - b)
    .map((seasonNumber) => ({ seasonNumber, episodesCount: map[seasonNumber] }));
  res.json({ workId: work.id, seasons });
});

app.get('/api/works/:workId/episodes', (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  let episodes = [...(work.episodes || [])];
  if (req.query.season) episodes = episodes.filter((e) => Number(e.seasonNumber || 1) === Number(req.query.season));
  if (req.query.order === 'desc') episodes.reverse();
  res.json({ workId: work.id, total: episodes.length, episodes });
});

app.get('/api/works/:workId/episodes/by-index/:episodeIndex', (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const idx = Number(req.params.episodeIndex);
  const episodes = work.episodes || [];
  if (Number.isNaN(idx) || idx < 0 || idx >= episodes.length) {
    return res.status(404).json({ error: 'فهرس الحلقة غير صالح' });
  }
  const ep = episodes[idx];
  const epKey = `${work.id}::${ep.id}`;
  const comments = (db.commentsByKey[epKey] || []).map((c) => serializeComment(c, epKey, req.user));
  res.json({
    workId: work.id,
    episodeIndex: idx,
    episode: ep,
    prevEpisodeId: idx > 0 ? episodes[idx - 1].id : null,
    nextEpisodeId: idx < episodes.length - 1 ? episodes[idx + 1].id : null,
    prevEpisodeIndex: idx > 0 ? idx - 1 : null,
    nextEpisodeIndex: idx < episodes.length - 1 ? idx + 1 : null,
    comments,
  });
});

app.get('/api/works/:workId/episodes/:episodeId', (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const episodes = work.episodes || [];
  const idx = episodes.findIndex((e) => e.id === req.params.episodeId);
  if (idx === -1) return res.status(404).json({ error: 'الحلقة غير موجودة' });
  const ep = episodes[idx];
  const epKey = `${work.id}::${ep.id}`;
  const comments = (db.commentsByKey[epKey] || []).map((c) => serializeComment(c, epKey, req.user));
  res.json({
    workId: work.id,
    episodeIndex: idx,
    episode: ep,
    prevEpisodeId: idx > 0 ? episodes[idx - 1].id : null,
    nextEpisodeId: idx < episodes.length - 1 ? episodes[idx + 1].id : null,
    prevEpisodeIndex: idx > 0 ? idx - 1 : null,
    nextEpisodeIndex: idx < episodes.length - 1 ? idx + 1 : null,
    comments,
  });
});

app.get('/api/works/:workId/episodes/:episodeId/servers', (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const ep = (work.episodes || []).find((e) => e.id === req.params.episodeId);
  if (!ep) return res.status(404).json({ error: 'الحلقة غير موجودة' });
  const servers = (ep.servers || []).map(serializeServer);
  res.json({ workId: work.id, episodeId: ep.id, servers });
});

app.get('/api/works/:workId/episodes/:episodeId/stream', (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const ep = (work.episodes || []).find((e) => e.id === req.params.episodeId);
  if (!ep) return res.status(404).json({ error: 'الحلقة غير موجودة' });
  const servers = ep.servers || [];
  if (servers.length === 0) return res.status(404).json({ error: 'لا توجد سيرفرات متاحة لهذه الحلقة' });
  const chosen = (req.query.serverId && servers.find((s) => s.id === req.query.serverId)) || servers[0];
  res.json({
    workId: work.id,
    episodeId: ep.id,
    serverId: chosen.id,
    name: chosen.name,
    quality: chosen.quality || '1080p',
    url: chosen.url,
    isWebEmbed: Boolean(chosen.isWebEmbed),
    referer: chosen.referer || '',
    headers: chosen.referer ? { Referer: chosen.referer } : {},
    subtitles: ep.subtitles || [],
    skipIntro: { startSec: ep.introStartSec ?? 0, endSec: ep.introEndSec ?? 85 },
  });
});

app.post('/api/works/:workId/episodes/:episodeId/servers/:serverId/report', requireAuth, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const ep = (work.episodes || []).find((e) => e.id === req.params.episodeId);
  if (!ep) return res.status(404).json({ error: 'الحلقة غير موجودة' });
  const server = (ep.servers || []).find((s) => s.id === req.params.serverId);
  if (!server) return res.status(404).json({ error: 'السيرفر غير موجود' });

  const report = {
    id: uid('rep'),
    targetType: 'server',
    targetId: server.id,
    workId: work.id,
    episodeId: ep.id,
    reporterId: req.user.id,
    reporterName: req.user.displayName,
    reason: String(req.body?.reason || 'رابط لا يعمل').trim().slice(0, 120),
    details: String(req.body?.details || '').trim().slice(0, 500),
    status: 'open',
    createdAt: nowIso(),
  };
  db.reports.unshift(report);
  saveDb();
  res.status(201).json({ ok: true, reportId: report.id, report });
});

// ============================================================================
// MODULE 6: INTERACTIONS, WATCH LATER, RATINGS, SUGGESTIONS & WATCHLIST HUB
// ============================================================================
function filterUserWorks(works, { q, type, sort = 'recent' }) {
  let items = [...works];
  if (type && type !== 'all') items = items.filter((w) => w.type === type);
  if (q && String(q).trim()) {
    const query = String(q).trim().toLowerCase();
    items = items.filter((w) =>
      String(w.titleAr || '').toLowerCase().includes(query) ||
      String(w.titleEn || '').toLowerCase().includes(query) ||
      (w.genres || []).some((g) => g.toLowerCase().includes(query))
    );
  }
  if (sort !== 'recent') return sortWorksList(items, sort);
  return items;
}

app.get('/api/favorites', requireAuth, (req, res) => {
  const works = (req.user.favorites || [])
    .map((id) => db.works.find((w) => w.id === id))
    .filter(Boolean);
  const filtered = filterUserWorks(works, req.query).map((w) => serializeWork(w, { includeEpisodes: false }));
  res.json({ total: filtered.length, items: filtered });
});

app.post('/api/favorites/:workId/toggle', requireAuth, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  req.user.favorites = req.user.favorites || [];
  req.user.statusLists = req.user.statusLists || { watching: [], plan: [], favorites: [], completed: [] };

  const idx = req.user.favorites.indexOf(work.id);
  let isFavorite = false;
  if (idx === -1) {
    req.user.favorites.unshift(work.id);
    if (!req.user.statusLists.favorites.includes(work.id)) req.user.statusLists.favorites.unshift(work.id);
    isFavorite = true;
    recordUserActivity(req.user, 'favorite', 'أضاف للمفضلة', work.titleAr);
  } else {
    req.user.favorites.splice(idx, 1);
    req.user.statusLists.favorites = req.user.statusLists.favorites.filter((id) => id !== work.id);
  }
  saveDb();
  res.json({ workId: work.id, isFavorite, count: req.user.favorites.length });
});

app.post('/api/works/:workId/like', requireAuth, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  req.user.likes = req.user.likes || [];
  const idx = req.user.likes.indexOf(work.id);
  let isLiked = false;
  if (idx === -1) {
    req.user.likes.push(work.id);
    work.likes = Number(work.likes || 0) + 1;
    isLiked = true;
  } else {
    req.user.likes.splice(idx, 1);
    work.likes = Math.max(0, Number(work.likes || 0) - 1);
  }
  saveDb();
  res.json({ workId: work.id, isLiked, likes: work.likes });
});

app.get('/api/watch-later', requireAuth, (req, res) => {
  const works = (req.user.watchLater || [])
    .map((id) => db.works.find((w) => w.id === id))
    .filter(Boolean);
  const filtered = filterUserWorks(works, req.query).map((w) => serializeWork(w, { includeEpisodes: false }));
  res.json({ total: filtered.length, items: filtered });
});

app.post('/api/watch-later/:workId/toggle', requireAuth, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  req.user.watchLater = req.user.watchLater || [];
  const idx = req.user.watchLater.indexOf(work.id);
  let isWatchLater = false;
  if (idx === -1) {
    req.user.watchLater.unshift(work.id);
    isWatchLater = true;
  } else {
    req.user.watchLater.splice(idx, 1);
  }
  saveDb();
  res.json({ workId: work.id, isWatchLater, count: req.user.watchLater.length });
});

app.get('/api/ratings', requireAuth, (req, res) => {
  const entries = Object.entries(req.user.ratings || {})
    .map(([workId, score]) => {
      const work = db.works.find((w) => w.id === workId);
      return work ? { work, score } : null;
    })
    .filter(Boolean);
  const worksFiltered = new Set(filterUserWorks(entries.map((e) => e.work), req.query).map((w) => w.id));
  const items = entries
    .filter((e) => worksFiltered.has(e.work.id))
    .map((e) => ({
      workId: e.work.id,
      score: e.score,
      work: serializeWork(e.work, { includeEpisodes: false }),
    }));
  res.json({ total: items.length, ratings: req.user.ratings || {}, items });
});

app.post('/api/works/:workId/rate', requireAuth, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  if (!isSafeKey(work.id)) return res.status(400).json({ error: 'معرف العمل غير صالح' });
  const rawScore = Number(req.body?.score);
  if (!Number.isFinite(rawScore) || rawScore < 1 || rawScore > 10) {
    return res.status(400).json({ error: 'التقييم يجب أن يكون رقماً بين 1 و 10' });
  }
  const score = Math.round(rawScore);
  req.user.ratings = req.user.ratings || {};
  req.user.ratings[work.id] = score;
  recalculateWorkRating(work);
  recordUserActivity(req.user, 'favorite', `قيّم ${score}/10`, work.titleAr);
  saveDb();
  res.json({
    workId: work.id,
    score,
    workRating: work.rating,
    workRatingCount: work.ratingCount,
  });
});

app.delete('/api/works/:workId/rate', requireAuth, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  req.user.ratings = req.user.ratings || {};
  delete req.user.ratings[work.id];
  recalculateWorkRating(work);
  saveDb();
  res.json({
    workId: work.id,
    deleted: true,
    ratingsCount: Object.keys(req.user.ratings).length,
    workRating: work.rating,
  });
});

app.get('/api/recommendations', requireAuth, (req, res) => {
  const works = (req.user.recommendations || [])
    .map((id) => db.works.find((w) => w.id === id))
    .filter(Boolean);
  const filtered = filterUserWorks(works, req.query).map((w) => serializeWork(w, { includeEpisodes: false }));
  res.json({ total: filtered.length, items: filtered });
});

app.post('/api/recommendations/:workId/toggle', requireAuth, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  req.user.recommendations = req.user.recommendations || [];
  const idx = req.user.recommendations.indexOf(work.id);
  let isRecommended = false;
  if (idx === -1) {
    req.user.recommendations.unshift(work.id);
    isRecommended = true;
    recordUserActivity(req.user, 'favorite', 'أوصى بعمل', work.titleAr);
  } else {
    req.user.recommendations.splice(idx, 1);
  }
  saveDb();
  res.json({ workId: work.id, isRecommended, count: req.user.recommendations.length });
});

app.get('/api/suggestions', (req, res) => {
  const limit = clamp(Number(req.query.limit) || 6, 1, 24);
  const items = computeSmartSuggestions(req.user, limit).map((w) => serializeWork(w, { includeEpisodes: false }));
  res.json({ total: items.length, items });
});

app.get('/api/suggestions/random', (req, res) => {
  const { type, genre } = req.query;
  let pool = computeSmartSuggestions(req.user, 12);
  if (type && type !== 'all') pool = pool.filter((w) => w.type === type);
  if (genre) pool = pool.filter((w) => (w.genres || []).includes(String(genre)));
  if (pool.length === 0) pool = db.works.filter((w) => !w.isUpcoming);
  if (pool.length === 0) return res.status(404).json({ error: 'لا توجد اقتراحات متاحة' });
  const picked = pool[Math.floor(Math.random() * pool.length)];
  res.json({ work: serializeWork(picked, { includeEpisodes: false }) });
});

app.get('/api/watchlist/stats', requireAuth, (req, res) => {
  const u = req.user;
  res.json({
    favoritesCount: (u.favorites || []).filter((id) => db.works.some((w) => w.id === id)).length,
    watchHistoryCount: (u.watchHistory || []).length,
    totalWatchMinutes: computeWatchMinutes(u),
    customListsCount: (u.customLists || []).length,
    ratingsCount: Object.keys(u.ratings || {}).length,
    recommendationsCount: (u.recommendations || []).filter((id) => db.works.some((w) => w.id === id)).length,
    watchLaterCount: (u.watchLater || []).filter((id) => db.works.some((w) => w.id === id)).length,
  });
});

app.get('/api/watchlist/rated-and-recommended', requireAuth, (req, res) => {
  const ratedIds = Object.keys(req.user.ratings || {});
  const recSet = new Set(req.user.recommendations || []);
  const combinedIds = Array.from(new Set([...ratedIds, ...recSet]));
  const works = combinedIds.map((id) => db.works.find((w) => w.id === id)).filter(Boolean);
  const filtered = filterUserWorks(works, req.query);
  const items = filtered.map((w) => ({
    work: serializeWork(w, { includeEpisodes: false }),
    userScore: req.user.ratings?.[w.id] ?? null,
    isRecommended: recSet.has(w.id),
  }));
  res.json({ total: items.length, items });
});

// ============================================================================
// MODULE 7: WATCH HISTORY
// ============================================================================
app.get('/api/watch-history', requireAuth, (req, res) => {
  const { q, type } = req.query;
  let items = (req.user.watchHistory || [])
    .map((h) => {
      const work = db.works.find((w) => w.id === h.workId);
      if (!work) return null;
      return { ...h, work: serializeWork(work, { includeEpisodes: false }) };
    })
    .filter(Boolean);

  if (type && type !== 'all') items = items.filter((i) => i.work.type === type);
  if (q && String(q).trim()) {
    const query = String(q).trim().toLowerCase();
    items = items.filter((i) =>
      String(i.work.titleAr || '').toLowerCase().includes(query) ||
      String(i.work.titleEn || '').toLowerCase().includes(query)
    );
  }
  res.json({ total: items.length, items });
});

app.put('/api/watch-history/:workId', requireAuth, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });

  const episodes = work.episodes || [];
  let episodeIndex = Number(req.body?.episodeIndex ?? 0);
  if (episodes.length > 0) episodeIndex = clamp(episodeIndex, 0, episodes.length - 1);
  else episodeIndex = Math.max(0, episodeIndex);

  const ep = episodes[episodeIndex];
  const progress = Number(clamp(Number(req.body?.progress ?? 0.05), 0.05, 0.98).toFixed(3));
  const positionLabel = String(req.body?.positionLabel || `${Math.round(progress * 24)}:00 / 24:00`);
  const watchedMinutes = Math.round(progress * 24);

  const entry = {
    workId: work.id,
    episodeIndex,
    episodeId: req.body?.episodeId || ep?.id || null,
    seasonNumber: Number(req.body?.seasonNumber || ep?.seasonNumber || 1),
    progress,
    positionLabel,
    watchedMinutes,
    updatedAt: nowIso(),
  };

  req.user.watchHistory = [
    entry,
    ...(req.user.watchHistory || []).filter((h) => h.workId !== work.id),
  ].slice(0, 100);

  recordUserActivity(req.user, 'watch', 'شاهد حلقة', `${work.titleAr} — الحلقة ${episodeIndex + 1}`);
  saveDb();
  res.json({ item: entry, totalWatchMinutes: computeWatchMinutes(req.user) });
});

app.delete('/api/watch-history/:workId', requireAuth, (req, res) => {
  const removedItems = (req.user.watchHistory || []).filter((h) => h.workId === req.params.workId);
  req.user.watchHistory = (req.user.watchHistory || []).filter((h) => h.workId !== req.params.workId);
  if (removedItems.length > 0) {
    req.user.deletedWatchHistory = [
      ...removedItems.map((h) => ({ ...h, deletedAt: nowIso() })),
      ...(req.user.deletedWatchHistory || []),
    ].slice(0, 100);
  }
  saveDb({ collection: 'users', id: req.user.id, doc: req.user });
  res.json({ ok: true, removed: removedItems.length, softDeleted: true });
});

app.delete('/api/watch-history', requireAuth, (req, res) => {
  req.user.watchHistory = [];
  saveDb();
  res.json({ ok: true, cleared: true });
});

// ============================================================================
// MODULE 8: CUSTOM WATCHLISTS
// ============================================================================
app.get('/api/lists', requireAuth, (req, res) => {
  const lists = (req.user.customLists || []).map((l) => ({
    ...l,
    works: (l.workIds || [])
      .map((id) => db.works.find((w) => w.id === id))
      .filter(Boolean)
      .map((w) => serializeWork(w, { includeEpisodes: false })),
  }));
  res.json({ total: lists.length, lists });
});

app.post('/api/lists', requireAuth, (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 60);
  if (!name) return res.status(400).json({ error: 'اسم القائمة مطلوب' });
  const emoji = String(req.body?.emoji || '📌').trim().slice(0, 8);
  const list = {
    id: uid('list'),
    name,
    emoji,
    workIds: Array.isArray(req.body?.workIds) ? req.body.workIds.filter((id) => db.works.some((w) => w.id === id)) : [],
    createdAt: nowIso(),
  };
  req.user.customLists = req.user.customLists || [];
  req.user.customLists.unshift(list);
  saveDb();
  res.status(201).json({ list });
});

app.get('/api/lists/:listId', requireAuth, (req, res) => {
  const list = (req.user.customLists || []).find((l) => l.id === req.params.listId);
  if (!list) return res.status(404).json({ error: 'القائمة غير موجودة' });
  const works = (list.workIds || [])
    .map((id) => db.works.find((w) => w.id === id))
    .filter(Boolean)
    .map((w) => serializeWork(w, { includeEpisodes: false }));
  res.json({ list: { ...list, works } });
});

app.patch('/api/lists/:listId', requireAuth, (req, res) => {
  const list = (req.user.customLists || []).find((l) => l.id === req.params.listId);
  if (!list) return res.status(404).json({ error: 'القائمة غير موجودة' });
  if (req.body?.name !== undefined) {
    const clean = String(req.body.name).trim().slice(0, 60);
    if (!clean) return res.status(400).json({ error: 'اسم القائمة لا يمكن أن يكون فارغاً' });
    list.name = clean;
  }
  if (req.body?.emoji !== undefined) list.emoji = String(req.body.emoji).trim().slice(0, 8) || '📌';
  saveDb();
  res.json({ list });
});

app.delete('/api/lists/:listId', requireAuth, (req, res) => {
  const idx = (req.user.customLists || []).findIndex((l) => l.id === req.params.listId);
  if (idx === -1) return res.status(404).json({ error: 'القائمة غير موجودة' });
  const [removed] = req.user.customLists.splice(idx, 1);
  removed.deletedAt = nowIso();
  req.user.deletedCustomLists = [removed, ...(req.user.deletedCustomLists || [])].slice(0, 50);
  saveDb({ collection: 'users', id: req.user.id, doc: req.user });
  res.json({ ok: true, deleted: true, softDeleted: true });
});

app.post('/api/lists/:listId/restore', requireAuth, (req, res) => {
  req.user.deletedCustomLists = req.user.deletedCustomLists || [];
  const idx = req.user.deletedCustomLists.findIndex((l) => l.id === req.params.listId);
  if (idx === -1) return res.status(404).json({ error: 'القائمة غير موجودة في سلة المحذوفات' });
  const [restored] = req.user.deletedCustomLists.splice(idx, 1);
  delete restored.deletedAt;
  req.user.customLists = req.user.customLists || [];
  req.user.customLists.unshift(restored);
  saveDb({ collection: 'users', id: req.user.id, doc: req.user });
  res.json({ ok: true, list: restored });
});

app.post('/api/lists/:listId/works/:workId/toggle', requireAuth, (req, res) => {
  const list = (req.user.customLists || []).find((l) => l.id === req.params.listId);
  if (!list) return res.status(404).json({ error: 'القائمة غير موجودة' });
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });

  list.workIds = list.workIds || [];
  const idx = list.workIds.indexOf(work.id);
  let added = false;
  if (idx === -1) {
    list.workIds.unshift(work.id);
    added = true;
  } else {
    list.workIds.splice(idx, 1);
  }
  saveDb();
  res.json({ listId: list.id, workId: work.id, added, count: list.workIds.length });
});

// ============================================================================
// MODULE 9: COMMENTS (WORK & EPISODE-SCOPED)
// ============================================================================
app.get('/api/works/:workKey/comments', (req, res) => {
  const key = req.params.workKey;
  if (!isSafeKey(key)) return res.status(400).json({ error: 'مفتاح التعليقات غير صالح' });
  const sort = String(req.query.sort || 'newest');
  let list = (db.commentsByKey[key] || []).map((c) => serializeComment(c, key, req.user));
  if (sort === 'likes') {
    list.sort((a, b) => (b.likes - a.likes) || (new Date(b.createdAt) - new Date(a.createdAt)));
  } else {
    list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }
  const paged = paginate(list, req.query.page, req.query.limit);
  res.json({ workKey: key, ...paged, comments: paged.items });
});

app.post('/api/works/:workKey/comments', requireAuth, (req, res) => {
  const key = req.params.workKey;
  if (!isSafeKey(key)) return res.status(400).json({ error: 'مفتاح التعليقات غير صالح' });
  const text = String(req.body?.text || '').trim().slice(0, 1000);
  if (!text) return res.status(400).json({ error: 'نص التعليق مطلوب' });

  const workId = key.split('::')[0];
  const comment = {
    id: uid('cmt'),
    workId,
    userId: req.user.id,
    authorName: req.user.displayName,
    authorBadge: req.user.badge || null,
    isAdmin: req.user.role === 'admin',
    text,
    isSpoiler: Boolean(req.body?.isSpoiler),
    likes: 0,
    likedBy: [],
    createdAt: nowIso(),
  };
  if (!Array.isArray(db.commentsByKey[key])) db.commentsByKey[key] = [];
  db.commentsByKey[key].unshift(comment);

  const work = db.works.find((w) => w.id === workId);
  recordUserActivity(req.user, 'comment', 'علّق على عمل', work?.titleAr || workId);
  saveDb();
  res.status(201).json({ comment: serializeComment(comment, key, req.user) });
});

app.post('/api/works/:workKey/comments/:commentId/like', requireAuth, (req, res) => {
  const key = req.params.workKey;
  if (!isSafeKey(key)) return res.status(400).json({ error: 'مفتاح التعليقات غير صالح' });
  const list = db.commentsByKey[key] || [];
  const c = list.find((item) => item.id === req.params.commentId);
  if (!c) return res.status(404).json({ error: 'التعليق غير موجود' });

  c.likedBy = c.likedBy || [];
  const idx = c.likedBy.indexOf(req.user.id);
  let isLikedByMe = false;
  if (idx === -1) {
    c.likedBy.push(req.user.id);
    isLikedByMe = true;
  } else {
    c.likedBy.splice(idx, 1);
  }
  c.likes = c.likedBy.length;
  saveDb();
  res.json({ commentId: c.id, isLikedByMe, likes: c.likes });
});

app.delete('/api/works/:workKey/comments/:commentId', requireAuth, (req, res) => {
  const key = req.params.workKey;
  if (!isSafeKey(key)) return res.status(400).json({ error: 'مفتاح التعليقات غير صالح' });
  const list = db.commentsByKey[key] || [];
  const idx = list.findIndex((item) => item.id === req.params.commentId);
  if (idx === -1) return res.status(404).json({ error: 'التعليق غير موجود' });
  const target = list[idx];
  if (target.userId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'غير مصرح لك بحذف هذا التعليق' });
  }
  const [removedCmt] = list.splice(idx, 1);
  mongoSoftDelete('comments', removedCmt.id, req.user.id);
  saveDb();
  res.json({ ok: true, deleted: true, softDeleted: true });
});

// ============================================================================
// MODULE 10: DOWNLOADS & BATCH MANIFEST (FULL DownloadTask SCHEMA)
// ============================================================================
function typeToLabelAr(type) {
  if (type === 'series') return 'مسلسل';
  if (type === 'movie') return 'فيلم';
  return 'أنمي';
}

app.get('/api/downloads', requireAuth, (req, res) => {
  const { q, completed, sort = 'recent', workId } = req.query;
  let items = (req.user.downloads || []).map(serializeDownload);
  if (workId) items = items.filter((d) => d.workId === workId);
  if (completed === 'true') items = items.filter((d) => d.status === 'completed');
  if (q && String(q).trim()) {
    const query = String(q).trim().toLowerCase();
    items = items.filter((d) =>
      String(d.workTitle || '').toLowerCase().includes(query) ||
      String(d.episodeLabel || '').toLowerCase().includes(query)
    );
  }
  if (sort === 'size') items.sort((a, b) => b.sizeMb - a.sizeMb);
  else items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const totalSizeMb = Number(items.reduce((sum, d) => sum + (d.sizeMb || 0), 0).toFixed(2));
  const completedCount = items.filter((d) => d.status === 'completed').length;
  const worksCount = new Set(items.map((d) => d.workId)).size;
  res.json({
    total: items.length,
    summary: { totalSizeMb, completedCount, worksCount },
    downloads: items,
  });
});

app.put('/api/downloads/sync', requireAuth, (req, res) => {
  const incoming = Array.isArray(req.body?.tasks) ? req.body.tasks : null;
  if (!incoming) return res.status(400).json({ error: 'حقل tasks مطلوب كمصفوفة' });
  req.user.downloads = incoming.slice(0, 500).map((t) => serializeDownload({
    ...t,
    id: t.id || uid('dl'),
    createdAt: t.createdAt || nowIso(),
  }));
  saveDb();
  res.json({ count: req.user.downloads.length, downloads: req.user.downloads });
});

app.post('/api/downloads', requireAuth, (req, res) => {
  const body = req.body || {};
  const work = db.works.find((w) => w.id === body.workId);
  const workId = body.workId || work?.id;
  if (!workId) return res.status(400).json({ error: 'معرف العمل (workId) مطلوب' });

  const episodeLabel = String(body.episodeLabel || body.episodeTitle || 'الحلقة 1');
  const episodeNumber = Number(body.episodeNumber || 1);
  req.user.downloads = req.user.downloads || [];

  // Deduplicate active/completed task for same work+episode; replace failed task
  const existingIdx = req.user.downloads.findIndex(
    (d) => d.workId === workId && ((body.episodeId && d.episodeId === body.episodeId) || d.episodeNumber === episodeNumber)
  );
  if (existingIdx !== -1 && req.user.downloads[existingIdx].status !== 'failed') {
    return res.status(409).json({
      error: 'هذه الحلقة موجودة بالفعل في قائمة التحميلات',
      task: serializeDownload(req.user.downloads[existingIdx]),
    });
  }

  const task = serializeDownload({
    id: uid('dl'),
    workId,
    workTitle: body.workTitle || work?.titleAr || '',
    episodeId: body.episodeId || null,
    episodeLabel,
    episodeNumber,
    posterUrl: body.posterUrl || work?.posterUrl || '',
    typeLabelAr: body.typeLabelAr || typeToLabelAr(work?.type),
    quality: body.quality || '720p',
    url: body.url || '',
    status: VALID_DOWNLOAD_STATUSES.has(body.status) ? body.status : 'queued',
    progress: body.progress ?? 0,
    sizeMb: body.sizeMb ?? 0,
    downloadedBytes: body.downloadedBytes ?? 0,
    totalBytes: body.totalBytes ?? 0,
    localPath: body.localPath || null,
    errorMessage: null,
    isHls: Boolean(body.isHls || String(body.url || '').includes('.m3u8')),
    segmentsDone: body.segmentsDone ?? 0,
    segmentsTotal: body.segmentsTotal ?? 0,
    watched: Boolean(body.watched),
    createdAt: nowIso(),
  });

  if (existingIdx !== -1) req.user.downloads[existingIdx] = task;
  else req.user.downloads.unshift(task);

  saveDb();
  res.status(201).json({ task });
});

app.post('/api/downloads/batch', requireAuth, (req, res) => {
  const { workId, episodeIds, quality = '720p' } = req.body || {};
  const work = db.works.find((w) => w.id === workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });

  const targetEpisodes = Array.isArray(episodeIds) && episodeIds.length > 0
    ? (work.episodes || []).filter((e) => episodeIds.includes(e.id))
    : (work.episodes || []);

  req.user.downloads = req.user.downloads || [];
  const started = [];
  const skipped = [];
  const failed = [];

  for (const ep of targetEpisodes) {
    const existing = req.user.downloads.find(
      (d) => d.workId === work.id && d.episodeId === ep.id && d.status !== 'failed'
    );
    if (existing) {
      skipped.push({ episodeId: ep.id, reason: 'موجود مسبقاً' });
      continue;
    }
    const directServers = (ep.servers || []).filter((s) => !s.isWebEmbed && s.url);
    if (directServers.length === 0) {
      failed.push({ episodeId: ep.id, reason: 'لا يوجد سيرفر تحميل مباشر (تضمين فقط)' });
      continue;
    }
    const chosen = directServers.find((s) => s.quality === quality) || directServers[0];
    const task = serializeDownload({
      id: uid('dl'),
      workId: work.id,
      workTitle: work.titleAr,
      episodeId: ep.id,
      episodeLabel: ep.titleAr || `الحلقة ${ep.number}`,
      episodeNumber: ep.number,
      posterUrl: work.posterUrl || '',
      typeLabelAr: typeToLabelAr(work.type),
      quality: chosen.quality || quality,
      url: chosen.url,
      status: 'queued',
      progress: 0,
      sizeMb: 0,
      isHls: String(chosen.url).includes('.m3u8'),
      watched: false,
      createdAt: nowIso(),
    });
    req.user.downloads.unshift(task);
    started.push(task);
  }

  saveDb();
  res.status(201).json({
    startedCount: started.length,
    skippedCount: skipped.length,
    failedCount: failed.length,
    tasks: started,
    skipped,
    failed,
  });
});

// Static /work/:workId BEFORE /:taskId
app.delete('/api/downloads/work/:workId', requireAuth, (req, res) => {
  const key = req.params.workId;
  const before = (req.user.downloads || []).length;
  req.user.downloads = (req.user.downloads || []).filter((d) => d.workId !== key && d.workTitle !== key);
  saveDb();
  res.json({ ok: true, removed: before - req.user.downloads.length });
});

app.patch('/api/downloads/:taskId', requireAuth, (req, res) => {
  const task = (req.user.downloads || []).find((d) => d.id === req.params.taskId);
  if (!task) return res.status(404).json({ error: 'مهمة التحميل غير موجودة' });
  const b = req.body || {};

  if (b.status !== undefined) {
    if (!VALID_DOWNLOAD_STATUSES.has(b.status)) {
      return res.status(400).json({ error: 'حالة تحميل غير صالحة' });
    }
    task.status = b.status;
  }
  if (b.progress !== undefined) task.progress = clamp(Number(b.progress) || 0, 0, 1);
  if (b.downloadedBytes !== undefined) task.downloadedBytes = Math.max(0, Number(b.downloadedBytes) || 0);
  if (b.totalBytes !== undefined) task.totalBytes = Math.max(0, Number(b.totalBytes) || 0);
  if (b.sizeMb !== undefined) task.sizeMb = Math.max(0, Number(b.sizeMb) || 0);
  if (b.localPath !== undefined) task.localPath = b.localPath ? String(b.localPath) : null;
  if (b.errorMessage !== undefined) task.errorMessage = b.errorMessage ? String(b.errorMessage) : null;
  if (b.isHls !== undefined) task.isHls = Boolean(b.isHls);
  if (b.segmentsDone !== undefined) task.segmentsDone = Math.max(0, Number(b.segmentsDone) || 0);
  if (b.segmentsTotal !== undefined) task.segmentsTotal = Math.max(0, Number(b.segmentsTotal) || 0);
  if (b.watched !== undefined) task.watched = Boolean(b.watched);

  saveDb();
  res.json({ task: serializeDownload(task) });
});

app.patch('/api/downloads/:taskId/watched', requireAuth, (req, res) => {
  const task = (req.user.downloads || []).find((d) => d.id === req.params.taskId);
  if (!task) return res.status(404).json({ error: 'مهمة التحميل غير موجودة' });
  task.watched = req.body?.watched !== undefined ? Boolean(req.body.watched) : !task.watched;
  saveDb();
  res.json({ task: serializeDownload(task) });
});

app.post('/api/downloads/:taskId/pause', requireAuth, (req, res) => {
  const task = (req.user.downloads || []).find((d) => d.id === req.params.taskId);
  if (!task) return res.status(404).json({ error: 'مهمة التحميل غير موجودة' });
  task.status = 'paused';
  if (req.body?.downloadedBytes !== undefined) task.downloadedBytes = Number(req.body.downloadedBytes) || 0;
  if (req.body?.segmentsDone !== undefined) task.segmentsDone = Number(req.body.segmentsDone) || 0;
  if (req.body?.progress !== undefined) task.progress = clamp(Number(req.body.progress) || 0, 0, 1);
  saveDb();
  res.json({ task: serializeDownload(task) });
});

app.post('/api/downloads/:taskId/resume', requireAuth, (req, res) => {
  const task = (req.user.downloads || []).find((d) => d.id === req.params.taskId);
  if (!task) return res.status(404).json({ error: 'مهمة التحميل غير موجودة' });
  task.status = 'downloading';
  task.errorMessage = null;
  saveDb();
  res.json({ task: serializeDownload(task) });
});

app.post('/api/downloads/:taskId/retry', requireAuth, (req, res) => {
  const task = (req.user.downloads || []).find((d) => d.id === req.params.taskId);
  if (!task) return res.status(404).json({ error: 'مهمة التحميل غير موجودة' });
  task.status = 'queued';
  task.errorMessage = null;
  saveDb();
  res.json({ task: serializeDownload(task) });
});

app.delete('/api/downloads/:taskId', requireAuth, (req, res) => {
  const idx = (req.user.downloads || []).findIndex((d) => d.id === req.params.taskId);
  if (idx === -1) return res.status(404).json({ error: 'مهمة التحميل غير موجودة' });
  req.user.downloads.splice(idx, 1);
  saveDb();
  res.json({ ok: true, deleted: true });
});

app.delete('/api/downloads', requireAuth, (req, res) => {
  req.user.downloads = [];
  saveDb();
  res.json({ ok: true, cleared: true });
});

// ============================================================================
// MODULE 11: NOTIFICATIONS (FILTERS, RESTORE/UNDO, SETTINGS & PUSH TOKENS)
// ============================================================================
app.get('/api/notifications', requireAuth, (req, res) => {
  const all = (req.user.notifications || []).map(serializeNotification);
  const { filter = 'all', category, unreadOnly } = req.query;
  let filtered = [...all];
  if (filter === 'unread' || unreadOnly === 'true') filtered = filtered.filter((n) => !n.isRead);
  else if (filter === 'episode' || category === 'episode') filtered = filtered.filter((n) => n.category === 'episode');
  else if (filter === 'system' || category === 'system') filtered = filtered.filter((n) => n.category === 'system');

  res.json({
    total: all.length,
    unreadCount: all.filter((n) => !n.isRead).length,
    episodesCount: all.filter((n) => n.category === 'episode').length,
    systemCount: all.filter((n) => n.category === 'system').length,
    notifications: filtered,
  });
});

app.post('/api/notifications/read-all', requireAuth, (req, res) => {
  for (const n of req.user.notifications || []) n.isRead = true;
  saveDb();
  res.json({ ok: true, unreadCount: 0 });
});

app.post('/api/notifications/restore', requireAuth, (req, res) => {
  const { index, notification } = req.body || {};
  if (!notification || !notification.title) {
    return res.status(400).json({ error: 'بيانات الإشعار مطلوبة للاستعادة' });
  }
  req.user.notifications = req.user.notifications || [];
  const item = {
    id: notification.id || uid('notif'),
    category: VALID_NOTIF_CATEGORIES.has(notification.category) ? notification.category : 'system',
    title: String(notification.title),
    body: String(notification.body || ''),
    isRead: Boolean(notification.isRead),
    workId: notification.workId || null,
    episodeIndex: notification.episodeIndex != null ? Number(notification.episodeIndex) : null,
    openPlayerDirectly: Boolean(notification.openPlayerDirectly),
    createdAt: notification.createdAt || nowIso(),
  };
  const insertAt = clamp(Number(index ?? 0), 0, req.user.notifications.length);
  req.user.notifications.splice(insertAt, 0, item);
  saveDb();
  res.json({
    ok: true,
    notification: serializeNotification(item),
    unreadCount: req.user.notifications.filter((n) => !n.isRead).length,
  });
});

app.post('/api/notifications/:id/restore', requireAuth, (req, res) => {
  req.user.deletedNotifications = req.user.deletedNotifications || [];
  const idx = req.user.deletedNotifications.findIndex((n) => n.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'الإشعار غير موجود في سلة الاستعادة' });
  const [restored] = req.user.deletedNotifications.splice(idx, 1);
  req.user.notifications = req.user.notifications || [];
  const insertAt = clamp(Number(req.body?.index ?? 0), 0, req.user.notifications.length);
  req.user.notifications.splice(insertAt, 0, restored);
  saveDb();
  res.json({
    ok: true,
    notification: serializeNotification(restored),
    unreadCount: req.user.notifications.filter((n) => !n.isRead).length,
  });
});

app.get('/api/notifications/settings', requireAuth, (req, res) => {
  res.json({
    settings: req.user.notificationSettings || { episodes: true, system: true, community: true },
  });
});

app.patch('/api/notifications/settings', requireAuth, (req, res) => {
  const s = req.user.notificationSettings || { episodes: true, system: true, community: true };
  if (req.body?.episodes !== undefined) s.episodes = Boolean(req.body.episodes);
  if (req.body?.system !== undefined) s.system = Boolean(req.body.system);
  if (req.body?.community !== undefined) s.community = Boolean(req.body.community);
  req.user.notificationSettings = s;
  saveDb();
  res.json({ settings: s });
});

app.post('/api/notifications/device-token', requireAuth, (req, res) => {
  const token = String(req.body?.token || '').trim();
  const platform = String(req.body?.platform || 'android').trim();
  if (!token) return res.status(400).json({ error: 'رمز الجهاز (token) مطلوب' });
  req.user.deviceTokens = (req.user.deviceTokens || []).filter((t) => t.token !== token);
  req.user.deviceTokens.push({ token, platform, updatedAt: nowIso() });
  saveDb();
  res.json({ ok: true, count: req.user.deviceTokens.length });
});

app.patch('/api/notifications/:id', requireAuth, (req, res) => {
  const n = (req.user.notifications || []).find((item) => item.id === req.params.id);
  if (!n) return res.status(404).json({ error: 'الإشعار غير موجود' });
  n.isRead = req.body?.isRead !== undefined ? Boolean(req.body.isRead) : true;
  saveDb();
  res.json({
    notification: serializeNotification(n),
    unreadCount: (req.user.notifications || []).filter((x) => !x.isRead).length,
  });
});

app.delete('/api/notifications/:id', requireAuth, (req, res) => {
  const idx = (req.user.notifications || []).findIndex((item) => item.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'الإشعار غير موجود' });
  const [removed] = req.user.notifications.splice(idx, 1);
  req.user.deletedNotifications = [removed, ...(req.user.deletedNotifications || [])].slice(0, 20);
  saveDb();
  res.json({ ok: true, deleted: true });
});

app.delete('/api/notifications', requireAuth, (req, res) => {
  req.user.notifications = [];
  saveDb();
  res.json({ ok: true, cleared: true });
});

// ============================================================================
// MODULE 12: COMMUNITY HUB & CONTENT REPORTS
// ============================================================================
app.get('/api/community/settings', (_req, res) => {
  res.json({ settings: db.community.settings });
});

app.get('/api/community/posts', (req, res) => {
  const { type, q, saved, workId, userId, tag, page = 1, limit = 50 } = req.query;
  if (saved === 'true' && !req.user) {
    return res.status(401).json({ error: 'يجب تسجيل الدخول لعرض المنشورات المحفوظة' });
  }

  let posts = db.community.posts.filter((p) => !p.isHidden || req.user?.role === 'admin');
  if (type && type !== 'all') {
    if (type === 'discussions') {
      posts = posts.filter((p) => p.type === 'discussion' || p.type === 'announcement');
    } else {
      const types = String(type).split(',').map((t) => t.trim());
      posts = posts.filter((p) => types.includes(p.type));
    }
  }
  if (workId) posts = posts.filter((p) => p.workId === workId);
  if (userId) posts = posts.filter((p) => p.userId === userId);
  if (tag) posts = posts.filter((p) => (p.tags || []).includes(String(tag)));
  if (saved === 'true' && req.user) {
    posts = posts.filter((p) => (p.savedBy || []).includes(req.user.id));
  }
  if (q && String(q).trim()) {
    const query = String(q).trim().toLowerCase();
    posts = posts.filter((p) =>
      String(p.title || '').toLowerCase().includes(query) ||
      String(p.body || '').toLowerCase().includes(query) ||
      String(p.authorName || '').toLowerCase().includes(query)
    );
  }

  posts.sort((a, b) => (Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned))) || (new Date(b.createdAt) - new Date(a.createdAt)));
  const serialized = posts.map((p) => serializePost(p, req.user));
  const paged = paginate(serialized, page, limit);
  res.json({ ...paged, posts: paged.items });
});

app.get('/api/community/users/:userId/posts', (req, res) => {
  const { page = 1, limit = 50 } = req.query;
  const posts = db.community.posts
    .filter((p) => p.userId === req.params.userId && (!p.isHidden || req.user?.role === 'admin'))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map((p) => serializePost(p, req.user));
  const paged = paginate(posts, page, limit);
  res.json({ ...paged, posts: paged.items });
});

app.post('/api/community/posts', requireAuth, (req, res) => {
  if (!db.community.settings.allowNewPosts && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'النشر في المجتمع متوقف حالياً من قبل الإدارة' });
  }
  const { title, body, type = 'discussion', workId = null, ratingScore = null, isSpoiler = false, tags = [] } = req.body || {};
  if (!title || !body) return res.status(400).json({ error: 'العنوان والمحتوى مطلوبان' });
  const safeType = VALID_POST_TYPES.has(type) ? type : 'discussion';
  if (safeType === 'announcement' && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'الإعلانات الرسمية مخصصة للإدارة فقط' });
  }

  const post = {
    id: uid('post'),
    userId: req.user.id,
    authorName: req.user.displayName,
    authorBadge: req.user.badge || null,
    avatarColorValues: req.user.avatarColorValues || [0xFFE11D48, 0xFF9333EA],
    isAdmin: req.user.role === 'admin',
    type: safeType,
    title: String(title).trim().slice(0, 140),
    body: String(body).trim().slice(0, 3000),
    workId: workId || null,
    ratingScore: ratingScore != null ? clamp(Number(ratingScore), 1, 10) : null,
    tags: Array.isArray(tags) ? tags.slice(0, 8).map((t) => String(t).trim()) : [],
    isSpoiler: Boolean(isSpoiler),
    isPinned: false,
    isHidden: false,
    likedBy: [req.user.id],
    savedBy: [],
    replies: [],
    createdAt: nowIso(),
  };

  db.community.posts.unshift(post);
  recordUserActivity(req.user, 'community', 'نشر منشوراً', post.title);
  saveDb();
  res.status(201).json({ post: serializePost(post, req.user) });
});

app.get('/api/community/posts/:postId', (req, res) => {
  const post = db.community.posts.find((p) => p.id === req.params.postId);
  if (!post || (post.isHidden && req.user?.role !== 'admin')) {
    return res.status(404).json({ error: 'المنشور غير موجود' });
  }
  res.json({ post: serializePost(post, req.user) });
});

app.patch('/api/community/posts/:postId', requireAuth, (req, res) => {
  const post = db.community.posts.find((p) => p.id === req.params.postId);
  if (!post) return res.status(404).json({ error: 'المنشور غير موجود' });
  if (post.userId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'غير مصرح لك بتعديل هذا المنشور' });
  }

  const b = req.body || {};
  if (b.title !== undefined) post.title = String(b.title).trim().slice(0, 140);
  if (b.body !== undefined) post.body = String(b.body).trim().slice(0, 3000);
  if (b.type !== undefined && VALID_POST_TYPES.has(b.type)) post.type = b.type;
  if (b.clearWorkId === true || b.workId === null) post.workId = null;
  else if (b.workId !== undefined) post.workId = String(b.workId);
  if (b.ratingScore !== undefined) post.ratingScore = b.ratingScore == null ? null : clamp(Number(b.ratingScore), 1, 10);
  if (b.isSpoiler !== undefined) post.isSpoiler = Boolean(b.isSpoiler);
  if (Array.isArray(b.tags)) post.tags = b.tags.slice(0, 8).map((t) => String(t).trim());
  if (req.user.role === 'admin') {
    if (b.isPinned !== undefined) post.isPinned = Boolean(b.isPinned);
    if (b.isHidden !== undefined) post.isHidden = Boolean(b.isHidden);
  }
  saveDb();
  res.json({ post: serializePost(post, req.user) });
});

app.delete('/api/community/posts/:postId', requireAuth, (req, res) => {
  const idx = db.community.posts.findIndex((p) => p.id === req.params.postId);
  if (idx === -1) return res.status(404).json({ error: 'المنشور غير موجود' });
  if (db.community.posts[idx].userId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'غير مصرح لك بحذف هذا المنشور' });
  }
  db.community.posts.splice(idx, 1);
  mongoSoftDelete('community_posts', req.params.postId, req.user.id);
  saveDb();
  res.json({ ok: true, deleted: true, softDeleted: true });
});

app.post('/api/community/posts/:postId/like', requireAuth, (req, res) => {
  const post = db.community.posts.find((p) => p.id === req.params.postId);
  if (!post || (post.isHidden && req.user.role !== 'admin')) {
    return res.status(404).json({ error: 'المنشور غير موجود' });
  }
  post.likedBy = post.likedBy || [];
  const idx = post.likedBy.indexOf(req.user.id);
  let isLiked = false;
  if (idx === -1) {
    post.likedBy.push(req.user.id);
    isLiked = true;
  } else {
    post.likedBy.splice(idx, 1);
  }
  saveDb();
  res.json({ postId: post.id, isLiked, likes: post.likedBy.length });
});

app.post('/api/community/posts/:postId/save', requireAuth, (req, res) => {
  const post = db.community.posts.find((p) => p.id === req.params.postId);
  if (!post || (post.isHidden && req.user.role !== 'admin')) {
    return res.status(404).json({ error: 'المنشور غير موجود' });
  }
  post.savedBy = post.savedBy || [];
  const idx = post.savedBy.indexOf(req.user.id);
  let isSaved = false;
  if (idx === -1) {
    post.savedBy.push(req.user.id);
    isSaved = true;
  } else {
    post.savedBy.splice(idx, 1);
  }
  saveDb();
  res.json({ postId: post.id, isSaved });
});

app.get('/api/community/posts/:postId/replies', (req, res) => {
  const post = db.community.posts.find((p) => p.id === req.params.postId);
  if (!post || (post.isHidden && req.user?.role !== 'admin')) {
    return res.status(404).json({ error: 'المنشور غير موجود' });
  }
  const replies = (post.replies || []).map(serializeReply);
  const paged = paginate(replies, req.query.page, req.query.limit);
  res.json({ ...paged, replies: paged.items });
});

app.post('/api/community/posts/:postId/replies', requireAuth, (req, res) => {
  if (!db.community.settings.allowReplies && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'الردود متوقفة حالياً من قبل الإدارة' });
  }
  const post = db.community.posts.find((p) => p.id === req.params.postId);
  if (!post || (post.isHidden && req.user.role !== 'admin')) {
    return res.status(404).json({ error: 'المنشور غير موجود' });
  }
  const text = String(req.body?.text || '').trim().slice(0, 1000);
  if (!text) return res.status(400).json({ error: 'نص الرد مطلوب' });

  const asAdmin = Boolean(req.body?.asAdmin) && req.user.role === 'admin';
  const reply = {
    id: uid('rep'),
    userId: req.user.id,
    author: asAdmin ? 'إدارة Anivio' : req.user.displayName,
    authorName: asAdmin ? 'إدارة Anivio' : req.user.displayName,
    authorBadge: asAdmin ? 'مدير' : (req.user.badge || null),
    isAdmin: asAdmin || req.user.role === 'admin',
    text,
    createdAt: nowIso(),
  };
  post.replies = post.replies || [];
  post.replies.push(reply);
  recordUserActivity(req.user, 'community', 'رد على منشور', post.title);
  saveDb();
  res.status(201).json({ reply: serializeReply(reply), repliesCount: post.replies.length });
});

app.delete('/api/community/posts/:postId/replies/:replyId', requireAuth, (req, res) => {
  const post = db.community.posts.find((p) => p.id === req.params.postId);
  if (!post) return res.status(404).json({ error: 'المنشور غير موجود' });
  const idx = (post.replies || []).findIndex((r) => r.id === req.params.replyId);
  if (idx === -1) return res.status(404).json({ error: 'الرد غير موجود' });
  if (post.replies[idx].userId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'غير مصرح لك بحذف هذا الرد' });
  }
  post.replies.splice(idx, 1);
  saveDb();
  res.json({ ok: true, deleted: true });
});

app.post('/api/community/posts/:postId/report', requireAuth, (req, res) => {
  const post = db.community.posts.find((p) => p.id === req.params.postId);
  if (!post) return res.status(404).json({ error: 'المنشور غير موجود' });
  const report = {
    id: uid('rep'),
    targetType: 'post',
    targetId: post.id,
    reporterId: req.user.id,
    reporterName: req.user.displayName,
    reason: String(req.body?.reason || 'محتوى مخالف').trim().slice(0, 120),
    details: String(req.body?.note || req.body?.details || '').trim().slice(0, 500),
    status: 'open',
    createdAt: nowIso(),
  };
  db.reports.unshift(report);
  saveDb();
  res.status(201).json({ ok: true, reportId: report.id });
});

app.post('/api/reports', requireAuth, (req, res) => {
  const { targetType, targetId, reason, details } = req.body || {};
  if (!targetType || !targetId) {
    return res.status(400).json({ error: 'نوع البلاغ ومعرف العنصر مطلوبان' });
  }
  const report = {
    id: uid('rep'),
    targetType: String(targetType).slice(0, 32),
    targetId: String(targetId).slice(0, 120),
    reporterId: req.user.id,
    reporterName: req.user.displayName,
    reason: String(reason || 'بلاغ مستخدم').trim().slice(0, 120),
    details: String(details || '').trim().slice(0, 500),
    status: 'open',
    createdAt: nowIso(),
  };
  db.reports.unshift(report);
  saveDb();
  res.status(201).json({ ok: true, reportId: report.id, report });
});

app.get('/api/community/polls', (req, res) => {
  const polls = db.community.polls
    .filter((p) => p.isActive)
    .sort((a, b) => (Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned))) || (new Date(b.createdAt) - new Date(a.createdAt)))
    .map((p) => serializePoll(p, req.user));
  res.json({ total: polls.length, polls });
});

app.post('/api/community/polls/:pollId/vote', requireAuth, (req, res) => {
  if (!db.community.settings.allowPolls && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'التصويت متوقف حالياً' });
  }
  const poll = db.community.polls.find((p) => p.id === req.params.pollId);
  if (!poll) return res.status(404).json({ error: 'الاستطلاع غير موجود' });
  if (!poll.isActive) return res.status(400).json({ error: 'هذا الاستطلاع مغلق حالياً' });

  const optionId = req.body?.optionId;
  const opt = (poll.options || []).find((o) => o.id === optionId);
  if (!opt) return res.status(400).json({ error: 'خيار التصويت غير موجود' });

  for (const o of poll.options) {
    o.voterIds = (o.voterIds || []).filter((id) => id !== req.user.id);
  }
  opt.voterIds.push(req.user.id);
  recordUserActivity(req.user, 'community', 'صوّت في استطلاع', poll.question);
  saveDb();
  res.json({ poll: serializePoll(poll, req.user) });
});

// ============================================================================
// MODULE 13: ADMIN CONTROL CENTER & SYSTEM GOVERNANCE
// ============================================================================

// --- 13.1 Overview KPIs ---
app.get('/api/admin/overview', requireAdmin, (req, res) => {
  const allComments = [];
  for (const [workKey, list] of Object.entries(db.commentsByKey || {})) {
    for (const c of list || []) allComments.push(serializeComment(c, workKey, req.user));
  }
  allComments.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const totalEpisodes = db.works.reduce((sum, w) => sum + (w.episodes?.length || 0), 0);
  const totalServers = db.works.reduce(
    (sum, w) => sum + (w.episodes || []).reduce((s2, ep) => s2 + (ep.servers?.length || 0), 0),
    0
  );

  res.json({
    usersCount: db.users.length,
    onlineUsersCount: db.users.filter(isUserCurrentlyOnline).length,
    recentVisitorsCount: db.users.filter(isRecentVisitor).length,
    bannedUsersCount: db.users.filter((u) => u.isBanned).length,
    guestsCount: db.users.filter((u) => u.isGuest).length,
    worksCount: db.works.length,
    animeCount: db.works.filter((w) => w.type === 'anime' && !w.isUpcoming).length,
    seriesCount: db.works.filter((w) => w.type === 'series' && !w.isUpcoming).length,
    moviesCount: db.works.filter((w) => w.type === 'movie' && !w.isUpcoming).length,
    upcomingWorksCount: db.works.filter((w) => w.isUpcoming).length,
    totalEpisodes,
    totalServers,
    totalComments: allComments.length,
    latestComments: allComments.slice(0, 3),
    postsCount: db.community.posts.length,
    hiddenPostsCount: db.community.posts.filter((p) => p.isHidden).length,
    pollsCount: db.community.polls.length,
    activePollsCount: db.community.polls.filter((p) => p.isActive).length,
    pausedPollsCount: db.community.polls.filter((p) => !p.isActive).length,
    openReportsCount: (db.reports || []).filter((r) => r.status === 'open').length,
    maintenanceMode: Boolean(db.appConfig.maintenanceMode),
  });
});

// --- 13.2 Catalog, Works, Seasons, Episodes, Servers & Schedule ---
app.get('/api/admin/works', requireAdmin, (req, res) => {
  const { filter = 'all', q = '' } = req.query;
  let items = [...db.works];
  if (filter === 'anime') items = items.filter((w) => w.type === 'anime');
  else if (filter === 'series') items = items.filter((w) => w.type === 'series');
  else if (filter === 'movie') items = items.filter((w) => w.type === 'movie');
  else if (filter === 'featured') items = items.filter((w) => w.isFeatured);
  else if (filter === 'upcoming') items = items.filter((w) => w.isUpcoming);

  if (String(q).trim()) {
    const query = String(q).trim().toLowerCase();
    items = items.filter((w) =>
      String(w.titleAr || '').toLowerCase().includes(query) ||
      String(w.titleEn || '').toLowerCase().includes(query) ||
      String(w.id).toLowerCase().includes(query)
    );
  }
  const enriched = items.map((w) => ({
    ...serializeWork(w, { includeEpisodes: false }),
    serversCount: (w.episodes || []).reduce((sum, e) => sum + (e.servers?.length || 0), 0),
  }));
  res.json({ total: enriched.length, items: enriched });
});

app.get('/api/admin/works/:workId', requireAdmin, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  res.json({ work: serializeWork(work, { includeEpisodes: true }) });
});

app.post('/api/admin/works', requireAdmin, (req, res) => {
  const b = req.body || {};
  if (!b.titleAr || !b.type) return res.status(400).json({ error: 'العنوان العربي ونوع العمل مطلوبان' });
  const id = b.id && isSafeKey(b.id) ? String(b.id) : uid('work');
  if (db.works.some((w) => w.id === id)) return res.status(409).json({ error: 'معرف العمل مستخدم بالفعل' });

  const work = {
    id,
    type: ['anime', 'series', 'movie'].includes(b.type) ? b.type : 'anime',
    titleAr: String(b.titleAr).trim().slice(0, 140),
    titleEn: String(b.titleEn || b.titleAr).trim().slice(0, 140),
    overviewAr: String(b.overviewAr || '').trim().slice(0, 2000),
    posterUrl: String(b.posterUrl || '').trim(),
    bannerUrl: String(b.bannerUrl || b.posterUrl || '').trim(),
    year: Number(b.year || new Date().getFullYear()),
    rating: clamp(Number(b.rating || 8.0), 0, 10),
    ratingCount: Number(b.ratingCount || 0),
    views: Number(b.views || 0),
    likes: Number(b.likes || 0),
    genres: Array.isArray(b.genres) ? b.genres.map((g) => String(g).trim()).filter(Boolean) : [],
    isFeatured: Boolean(b.isFeatured),
    isOngoing: b.isOngoing !== undefined ? Boolean(b.isOngoing) : true,
    isUpcoming: Boolean(b.isUpcoming),
    isDubbed: Boolean(b.isDubbed),
    comingSoonLabelAr: b.isUpcoming ? String(b.comingSoonLabelAr || 'قريباً 2027') : (b.comingSoonLabelAr || null),
    releaseDayAr: b.releaseDayAr || null,
    releaseTimeAr: b.releaseTimeAr || null,
    episodes: Array.isArray(b.episodes) ? b.episodes : [],
    createdAt: nowIso(),
  };

  db.works.unshift(work);
  recordAudit(req.user, 'work.create', 'work', work.id, { titleAr: work.titleAr });
  saveDb();
  res.status(201).json({ work: serializeWork(work, { includeEpisodes: true }) });
});

app.put('/api/admin/works/:workId', requireAdmin, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const b = req.body || {};

  // Explicit field allowlist (no mass assignment)
  if (b.type !== undefined && ['anime', 'series', 'movie'].includes(b.type)) work.type = b.type;
  if (b.titleAr !== undefined) work.titleAr = String(b.titleAr).trim().slice(0, 140);
  if (b.titleEn !== undefined) work.titleEn = String(b.titleEn).trim().slice(0, 140);
  if (b.overviewAr !== undefined) work.overviewAr = String(b.overviewAr).trim().slice(0, 2000);
  if (b.posterUrl !== undefined) work.posterUrl = String(b.posterUrl).trim();
  if (b.bannerUrl !== undefined) work.bannerUrl = String(b.bannerUrl).trim();
  if (b.year !== undefined) work.year = Number(b.year) || work.year;
  if (b.rating !== undefined) work.rating = clamp(Number(b.rating) || 0, 0, 10);
  if (Array.isArray(b.genres)) work.genres = b.genres.map((g) => String(g).trim()).filter(Boolean);
  if (b.isFeatured !== undefined) work.isFeatured = Boolean(b.isFeatured);
  if (b.isOngoing !== undefined) work.isOngoing = Boolean(b.isOngoing);
  if (b.isUpcoming !== undefined) work.isUpcoming = Boolean(b.isUpcoming);
  if (b.isDubbed !== undefined) work.isDubbed = Boolean(b.isDubbed);
  if (b.comingSoonLabelAr !== undefined) work.comingSoonLabelAr = b.comingSoonLabelAr ? String(b.comingSoonLabelAr) : null;
  if (b.releaseDayAr !== undefined) work.releaseDayAr = b.releaseDayAr ? String(b.releaseDayAr) : null;
  if (b.releaseTimeAr !== undefined) work.releaseTimeAr = b.releaseTimeAr ? String(b.releaseTimeAr) : null;

  recordAudit(req.user, 'work.update', 'work', work.id, { titleAr: work.titleAr });
  saveDb();
  res.json({ work: serializeWork(work, { includeEpisodes: true }) });
});

app.delete('/api/admin/works/:workId', requireAdmin, (req, res) => {
  const workId = req.params.workId;
  const idx = db.works.findIndex((w) => w.id === workId);
  if (idx === -1) return res.status(404).json({ error: 'العمل غير موجود' });
  const [removed] = db.works.splice(idx, 1);
  mongoSoftDelete('works', workId, req.user.id);

  // Cascading cleanup across users and comments
  for (const u of db.users) {
    u.favorites = (u.favorites || []).filter((id) => id !== workId);
    u.likes = (u.likes || []).filter((id) => id !== workId);
    u.recommendations = (u.recommendations || []).filter((id) => id !== workId);
    u.watchLater = (u.watchLater || []).filter((id) => id !== workId);
    u.remindedWorkIds = (u.remindedWorkIds || []).filter((id) => id !== workId);
    u.watchHistory = (u.watchHistory || []).filter((h) => h.workId !== workId);
    if (u.ratings) delete u.ratings[workId];
    if (u.statusLists) {
      for (const k of VALID_STATUS_LISTS) {
        u.statusLists[k] = (u.statusLists[k] || []).filter((id) => id !== workId);
      }
    }
    for (const cl of u.customLists || []) {
      cl.workIds = (cl.workIds || []).filter((id) => id !== workId);
    }
  }
  for (const key of Object.keys(db.commentsByKey || {})) {
    if (key === workId || key.startsWith(`${workId}::`)) delete db.commentsByKey[key];
  }

  recordAudit(req.user, 'work.delete', 'work', workId, { titleAr: removed.titleAr });
  saveDb();
  res.json({ ok: true, deleted: true });
});

app.patch('/api/admin/works/:workId/featured', requireAdmin, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  work.isFeatured = req.body?.isFeatured !== undefined ? Boolean(req.body.isFeatured) : !work.isFeatured;
  recordAudit(req.user, 'work.featured', 'work', work.id, { isFeatured: work.isFeatured });
  saveDb();
  res.json({ id: work.id, isFeatured: work.isFeatured });
});

app.patch('/api/admin/works/:workId/upcoming', requireAdmin, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  work.isUpcoming = req.body?.isUpcoming !== undefined ? Boolean(req.body.isUpcoming) : !work.isUpcoming;
  if (work.isUpcoming) {
    work.comingSoonLabelAr = String(req.body?.comingSoonLabelAr || work.comingSoonLabelAr || 'قريباً 2027');
  } else if (req.body?.comingSoonLabelAr === null) {
    work.comingSoonLabelAr = null;
  }
  recordAudit(req.user, 'work.upcoming', 'work', work.id, { isUpcoming: work.isUpcoming });
  saveDb();
  res.json({ id: work.id, isUpcoming: work.isUpcoming, comingSoonLabelAr: work.comingSoonLabelAr });
});

app.patch('/api/admin/works/:workId/ongoing', requireAdmin, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  work.isOngoing = req.body?.isOngoing !== undefined ? Boolean(req.body.isOngoing) : !work.isOngoing;
  recordAudit(req.user, 'work.ongoing', 'work', work.id, { isOngoing: work.isOngoing });
  saveDb();
  res.json({ id: work.id, isOngoing: work.isOngoing });
});

app.patch('/api/admin/works/:workId/dubbed', requireAdmin, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  work.isDubbed = req.body?.isDubbed !== undefined ? Boolean(req.body.isDubbed) : !work.isDubbed;
  recordAudit(req.user, 'work.dubbed', 'work', work.id, { isDubbed: work.isDubbed });
  saveDb();
  res.json({ id: work.id, isDubbed: work.isDubbed });
});

app.get('/api/admin/schedule', requireAdmin, (_req, res) => {
  const schedule = {};
  for (const day of SCHEDULE_DAYS) {
    schedule[day] = db.works
      .filter((w) => w.releaseDayAr === day)
      .map((w) => serializeWork(w, { includeEpisodes: false }));
  }
  const unscheduled = db.works
    .filter((w) => !w.releaseDayAr)
    .map((w) => serializeWork(w, { includeEpisodes: false }));
  res.json({ days: SCHEDULE_DAYS, schedule, unscheduled });
});

app.patch('/api/admin/works/:workId/schedule', requireAdmin, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  work.releaseDayAr = req.body?.releaseDayAr ? String(req.body.releaseDayAr) : null;
  work.releaseTimeAr = req.body?.releaseTimeAr ? String(req.body.releaseTimeAr) : null;
  recordAudit(req.user, 'work.schedule', 'work', work.id, {
    releaseDayAr: work.releaseDayAr,
    releaseTimeAr: work.releaseTimeAr,
  });
  saveDb();
  res.json({ id: work.id, releaseDayAr: work.releaseDayAr, releaseTimeAr: work.releaseTimeAr });
});

app.patch('/api/admin/works/:workId/seasons/:seasonNumber', requireAdmin, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const oldSeason = Number(req.params.seasonNumber);
  const newSeason = Number(req.body?.newSeasonNumber);
  if (!newSeason || newSeason < 1) return res.status(400).json({ error: 'رقم الموسم الجديد غير صالح' });
  let updated = 0;
  for (const ep of work.episodes || []) {
    if (Number(ep.seasonNumber || 1) === oldSeason) {
      ep.seasonNumber = newSeason;
      updated += 1;
    }
  }
  recordAudit(req.user, 'season.renumber', 'work', work.id, { oldSeason, newSeason, updated });
  saveDb();
  res.json({ ok: true, updated });
});

app.delete('/api/admin/works/:workId/seasons/:seasonNumber', requireAdmin, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const seasonNum = Number(req.params.seasonNumber);
  const before = (work.episodes || []).length;
  work.episodes = (work.episodes || []).filter((e) => Number(e.seasonNumber || 1) !== seasonNum);
  const removed = before - work.episodes.length;
  recordAudit(req.user, 'season.delete', 'work', work.id, { seasonNumber: seasonNum, removed });
  saveDb();
  res.json({ ok: true, removed });
});

app.post('/api/admin/works/:workId/episodes', requireAdmin, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const b = req.body || {};
  work.episodes = work.episodes || [];
  const ep = {
    id: b.id && isSafeKey(b.id) ? String(b.id) : uid('ep'),
    seasonNumber: Number(b.seasonNumber || 1),
    number: Number(b.number || work.episodes.length + 1),
    titleAr: String(b.titleAr || `الحلقة ${work.episodes.length + 1}`).trim(),
    durationMin: Number(b.durationMin || 24),
    thumbnailUrl: String(b.thumbnailUrl || ''),
    introStartSec: b.introStartSec != null ? Number(b.introStartSec) : 0,
    introEndSec: b.introEndSec != null ? Number(b.introEndSec) : 85,
    subtitles: Array.isArray(b.subtitles) ? b.subtitles : [],
    playerUrls: sanitizeUrlMap(b.playerUrls),
    downloadUrls: sanitizeUrlMap(b.downloadUrls),
    isNew: Boolean(b.isNew),
    servers: Array.isArray(b.servers)
      ? b.servers.map((s) => ({
          id: s.id || uid('srv'),
          name: String(s.name || 'سيرفر Anivio السريع'),
          quality: String(s.quality || '1080p'),
          url: String(s.url || ''),
          playerId: String(s.playerId || ''),
          downloadUrl: String(s.downloadUrl || ''),
          isWebEmbed: Boolean(s.isWebEmbed),
          referer: String(s.referer || ''),
        }))
      : [],
  };
  work.episodes.push(ep);
  const epIndex = work.episodes.length - 1;

  // Optional automatic episode-release notification
  if (b.notifyUsers === true) {
    const now = nowIso();
    for (const u of db.users) {
      if (u.notificationSettings?.episodes === false) continue;
      u.notifications = u.notifications || [];
      u.notifications.unshift({
        id: uid('notif'),
        category: 'episode',
        title: `حلقة جديدة: ${work.titleAr}`,
        body: `تمت إضافة ${ep.titleAr} الآن بجودة عالية.`,
        isRead: false,
        workId: work.id,
        episodeIndex: epIndex,
        openPlayerDirectly: true,
        createdAt: now,
      });
    }
  }

  recordAudit(req.user, 'episode.create', 'episode', ep.id, { workId: work.id, number: ep.number });
  saveDb();
  res.status(201).json({ episode: ep, episodeIndex: epIndex });
});

app.put('/api/admin/works/:workId/episodes/:episodeId', requireAdmin, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const ep = (work.episodes || []).find((e) => e.id === req.params.episodeId);
  if (!ep) return res.status(404).json({ error: 'الحلقة غير موجودة' });
  const b = req.body || {};

  if (b.seasonNumber !== undefined) ep.seasonNumber = Number(b.seasonNumber) || 1;
  if (b.number !== undefined) ep.number = Number(b.number) || ep.number;
  if (b.titleAr !== undefined) ep.titleAr = String(b.titleAr).trim();
  if (b.durationMin !== undefined) ep.durationMin = Number(b.durationMin) || 24;
  if (b.thumbnailUrl !== undefined) ep.thumbnailUrl = String(b.thumbnailUrl);
  if (b.introStartSec !== undefined) ep.introStartSec = Number(b.introStartSec) || 0;
  if (b.introEndSec !== undefined) ep.introEndSec = Number(b.introEndSec) || 85;
  if (Array.isArray(b.subtitles)) ep.subtitles = b.subtitles;
  if (b.playerUrls !== undefined) ep.playerUrls = sanitizeUrlMap(b.playerUrls);
  if (b.downloadUrls !== undefined) ep.downloadUrls = sanitizeUrlMap(b.downloadUrls);
  if (b.isNew !== undefined) ep.isNew = Boolean(b.isNew);
  if (Array.isArray(b.servers)) {
    ep.servers = b.servers.map((s) => ({
      id: s.id || uid('srv'),
      name: String(s.name || 'سيرفر Anivio السريع'),
      quality: String(s.quality || '1080p'),
      url: String(s.url || ''),
      playerId: String(s.playerId || ''),
      downloadUrl: String(s.downloadUrl || ''),
      isWebEmbed: Boolean(s.isWebEmbed),
      referer: String(s.referer || ''),
    }));
  }

  recordAudit(req.user, 'episode.update', 'episode', ep.id, { workId: work.id });
  saveDb();
  res.json({ episode: ep });
});

app.delete('/api/admin/works/:workId/episodes/:episodeId', requireAdmin, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const idx = (work.episodes || []).findIndex((e) => e.id === req.params.episodeId);
  if (idx === -1) return res.status(404).json({ error: 'الحلقة غير موجودة' });
  work.episodes.splice(idx, 1);
  delete db.commentsByKey[`${work.id}::${req.params.episodeId}`];
  recordAudit(req.user, 'episode.delete', 'episode', req.params.episodeId, { workId: work.id });
  saveDb();
  res.json({ ok: true, deleted: true });
});

app.post('/api/admin/works/:workId/episodes/:episodeId/servers', requireAdmin, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const ep = (work.episodes || []).find((e) => e.id === req.params.episodeId);
  if (!ep) return res.status(404).json({ error: 'الحلقة غير موجودة' });
  const b = req.body || {};
  if (!b.url) return res.status(400).json({ error: 'رابط السيرفر (url) مطلوب' });

  const server = {
    id: uid('srv'),
    name: String(b.name || 'سيرفر Anivio السريع').trim(),
    quality: String(b.quality || '1080p').trim(),
    url: String(b.url).trim(),
    playerId: String(b.playerId || '').trim(),
    downloadUrl: String(b.downloadUrl || '').trim(),
    isWebEmbed: Boolean(b.isWebEmbed),
    referer: String(b.referer || '').trim(),
  };
  ep.servers = ep.servers || [];
  ep.servers.push(server);
  recordAudit(req.user, 'server.create', 'server', server.id, { workId: work.id, episodeId: ep.id });
  saveDb();
  res.status(201).json({ server });
});

app.put('/api/admin/works/:workId/episodes/:episodeId/servers/:serverId', requireAdmin, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const ep = (work.episodes || []).find((e) => e.id === req.params.episodeId);
  if (!ep) return res.status(404).json({ error: 'الحلقة غير موجودة' });
  const srv = (ep.servers || []).find((s) => s.id === req.params.serverId);
  if (!srv) return res.status(404).json({ error: 'السيرفر غير موجود' });
  const b = req.body || {};

  if (b.name !== undefined) srv.name = String(b.name).trim();
  if (b.quality !== undefined) srv.quality = String(b.quality).trim();
  if (b.url !== undefined) srv.url = String(b.url).trim();
  if (b.playerId !== undefined) srv.playerId = String(b.playerId).trim();
  if (b.downloadUrl !== undefined) srv.downloadUrl = String(b.downloadUrl).trim();
  if (b.isWebEmbed !== undefined) srv.isWebEmbed = Boolean(b.isWebEmbed);
  if (b.referer !== undefined) srv.referer = String(b.referer).trim();

  recordAudit(req.user, 'server.update', 'server', srv.id, { workId: work.id, episodeId: ep.id });
  saveDb();
  res.json({ server: srv });
});

app.delete('/api/admin/works/:workId/episodes/:episodeId/servers/:serverId', requireAdmin, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  const ep = (work.episodes || []).find((e) => e.id === req.params.episodeId);
  if (!ep) return res.status(404).json({ error: 'الحلقة غير موجودة' });
  const idx = (ep.servers || []).findIndex((s) => s.id === req.params.serverId);
  if (idx === -1) return res.status(404).json({ error: 'السيرفر غير موجود' });
  ep.servers.splice(idx, 1);
  recordAudit(req.user, 'server.delete', 'server', req.params.serverId, { workId: work.id, episodeId: ep.id });
  saveDb();
  res.json({ ok: true, deleted: true });
});

// --- 13.3 Users Management & Deep Inspector ---
app.get('/api/admin/users', requireAdmin, (req, res) => {
  const { q = '', filter = 'all' } = req.query;
  let users = [...db.users];
  if (filter === 'online') users = users.filter(isUserCurrentlyOnline);
  else if (filter === 'offline') users = users.filter((u) => !isUserCurrentlyOnline(u));
  else if (filter === 'banned') users = users.filter((u) => u.isBanned);
  else if (filter === 'guests') users = users.filter((u) => u.isGuest);
  else if (filter === 'admins') users = users.filter((u) => u.role === 'admin');

  if (String(q).trim()) {
    const query = String(q).trim().toLowerCase();
    users = users.filter((u) =>
      String(u.displayName || '').toLowerCase().includes(query) ||
      String(u.username || '').toLowerCase().includes(query) ||
      String(u.email || '').toLowerCase().includes(query) ||
      String(u.phone || '').toLowerCase().includes(query) ||
      String(u.country || '').toLowerCase().includes(query)
    );
  }

  res.json({
    total: users.length,
    onlineCount: db.users.filter(isUserCurrentlyOnline).length,
    recentVisitorsCount: db.users.filter(isRecentVisitor).length,
    bannedCount: db.users.filter((u) => u.isBanned).length,
    users: users.map((u) => sanitizeUser(u, req.user.id)),
  });
});

app.get('/api/admin/users/:userId', requireAdmin, (req, res) => {
  const u = db.users.find((x) => x.id === req.params.userId);
  if (!u) return res.status(404).json({ error: 'المستخدم غير موجود' });

  const comments = [];
  for (const [workKey, list] of Object.entries(db.commentsByKey || {})) {
    for (const c of list || []) {
      if (c.userId === u.id) comments.push(serializeComment(c, workKey, req.user));
    }
  }

  const posts = db.community.posts
    .filter((p) => p.userId === u.id)
    .map((p) => serializePost(p, req.user));

  const replies = [];
  for (const p of db.community.posts) {
    for (const r of p.replies || []) {
      if (r.userId === u.id) replies.push({ postId: p.id, postTitle: p.title, reply: serializeReply(r) });
    }
  }

  const watchedItems = (u.watchHistory || []).map((h) => {
    const work = db.works.find((w) => w.id === h.workId);
    return {
      workId: h.workId,
      workTitle: work?.titleAr || h.workId,
      episodeIndex: h.episodeIndex,
      episodeLabel: `الحلقة ${(h.episodeIndex || 0) + 1}`,
      progress: h.progress,
      positionLabel: h.positionLabel,
      watchedAt: formatTimeAgoAr(h.updatedAt),
      updatedAt: h.updatedAt,
    };
  });

  const activityLog = (u.activities || []).map((a) => ({
    id: a.id,
    category: a.category,
    actionLabel: a.actionLabel,
    targetTitle: a.targetTitle,
    timeAgo: formatTimeAgoAr(a.createdAt),
    createdAt: a.createdAt,
  }));

  res.json({
    user: sanitizeUser(u, req.user.id),
    watchedItems,
    watchHistory: watchedItems,
    activityLog,
    activities: activityLog,
    comments,
    posts,
    replies,
    customLists: u.customLists || [],
    downloads: (u.downloads || []).map(serializeDownload),
  });
});

app.patch('/api/admin/users/:userId', requireAdmin, (req, res) => {
  const u = db.users.find((x) => x.id === req.params.userId);
  if (!u) return res.status(404).json({ error: 'المستخدم غير موجود' });
  const b = req.body || {};

  if (b.displayName !== undefined) u.displayName = String(b.displayName).trim().slice(0, 60);
  if (b.bio !== undefined) u.bio = String(b.bio).trim().slice(0, 120);
  if (b.phone !== undefined) u.phone = String(b.phone).trim().slice(0, 30);
  if (b.country !== undefined) u.country = String(b.country).trim().slice(0, 60);
  if (b.username !== undefined) {
    const handle = normalizeUsername(b.username, '');
    if (handle.length >= 3 && !db.users.some((x) => x.id !== u.id && x.username.toLowerCase() === handle.toLowerCase())) {
      u.username = handle;
    }
  }
  recordAudit(req.user, 'user.update', 'user', u.id);
  saveDb();
  res.json({ user: sanitizeUser(u, req.user.id) });
});

app.patch('/api/admin/users/:userId/role', requireAdmin, (req, res) => {
  const u = db.users.find((x) => x.id === req.params.userId);
  if (!u) return res.status(404).json({ error: 'المستخدم غير موجود' });
  if (u.id === req.user.id) return res.status(400).json({ error: 'لا يمكنك تغيير دورك الخاص' });
  const role = String(req.body?.role || '');
  if (!['user', 'moderator', 'admin'].includes(role)) {
    return res.status(400).json({ error: 'الدور يجب أن يكون user أو moderator أو admin' });
  }
  u.role = role;
  recordAudit(req.user, 'user.role', 'user', u.id, { role });
  saveDb();
  res.json({ user: sanitizeUser(u, req.user.id) });
});

app.patch('/api/admin/users/:userId/ban', requireAdmin, (req, res) => {
  const u = db.users.find((x) => x.id === req.params.userId);
  if (!u) return res.status(404).json({ error: 'المستخدم غير موجود' });
  if (u.role === 'admin') return res.status(400).json({ error: 'لا يمكن حظر حساب الإدارة' });
  u.isBanned = req.body?.isBanned !== undefined ? Boolean(req.body.isBanned) : !u.isBanned;
  u.banReason = u.isBanned ? String(req.body?.reason || 'مخالفة سياسات المنصة').slice(0, 200) : '';
  if (u.isBanned) {
    u.isOnline = false;
    u.tokenVersion = (u.tokenVersion || 1) + 1;
  }
  recordAudit(req.user, u.isBanned ? 'user.ban' : 'user.unban', 'user', u.id, { reason: u.banReason });
  saveDb();
  res.json({ id: u.id, isBanned: u.isBanned, banReason: u.banReason });
});

app.patch('/api/admin/users/:userId/badge', requireAdmin, (req, res) => {
  const u = db.users.find((x) => x.id === req.params.userId);
  if (!u) return res.status(404).json({ error: 'المستخدم غير موجود' });
  u.badge = req.body?.badge ? String(req.body.badge).trim().slice(0, 40) : null;
  recordAudit(req.user, 'user.badge', 'user', u.id, { badge: u.badge });
  saveDb();
  res.json({ id: u.id, badge: u.badge });
});

app.post('/api/admin/users/:userId/notify', requireAdmin, (req, res) => {
  const u = db.users.find((x) => x.id === req.params.userId);
  if (!u) return res.status(404).json({ error: 'المستخدم غير موجود' });
  const { title, body, category = 'system', workId = null, episodeIndex = null, openPlayerDirectly = false } = req.body || {};
  if (!title || !body) return res.status(400).json({ error: 'العنوان ونص الإشعار مطلوبان' });

  const notif = {
    id: uid('notif'),
    category: VALID_NOTIF_CATEGORIES.has(category) ? category : 'system',
    title: String(title).trim().slice(0, 120),
    body: String(body).trim().slice(0, 500),
    isRead: false,
    workId: workId || null,
    episodeIndex: episodeIndex != null ? Number(episodeIndex) : null,
    openPlayerDirectly: Boolean(openPlayerDirectly),
    createdAt: nowIso(),
  };
  u.notifications = u.notifications || [];
  u.notifications.unshift(notif);
  recordAudit(req.user, 'user.notify', 'user', u.id, { title: notif.title });
  saveDb();
  res.status(201).json({ notification: serializeNotification(notif) });
});

app.post('/api/admin/users/:userId/revoke-sessions', requireAdmin, (req, res) => {
  const u = db.users.find((x) => x.id === req.params.userId);
  if (!u) return res.status(404).json({ error: 'المستخدم غير موجود' });
  u.tokenVersion = (u.tokenVersion || 1) + 1;
  u.isOnline = false;
  recordAudit(req.user, 'user.revoke_sessions', 'user', u.id);
  saveDb();
  res.json({ ok: true, tokenVersion: u.tokenVersion });
});

app.post('/api/admin/users/:userId/reset-password', requireAdmin, (req, res) => {
  const u = db.users.find((x) => x.id === req.params.userId);
  if (!u) return res.status(404).json({ error: 'المستخدم غير موجود' });
  const newPass = String(req.body?.newPassword || '').trim();
  if (newPass.length < 6) return res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل' });
  u.passwordHash = hashPassword(newPass);
  u.tokenVersion = (u.tokenVersion || 1) + 1;
  recordAudit(req.user, 'user.reset_password', 'user', u.id);
  saveDb();
  res.json({ ok: true });
});

app.delete('/api/admin/users/:userId', requireAdmin, (req, res) => {
  const targetId = req.params.userId;
  const idx = db.users.findIndex((x) => x.id === targetId);
  if (idx === -1) return res.status(404).json({ error: 'المستخدم غير موجود' });
  if (db.users[idx].role === 'admin') return res.status(400).json({ error: 'لا يمكن حذف حساب الإدارة' });
  db.users.splice(idx, 1);
  mongoSoftDelete('users', targetId, req.user.id);
  for (const u of db.users) {
    u.followers = (u.followers || []).filter((id) => id !== targetId);
    u.following = (u.following || []).filter((id) => id !== targetId);
  }
  for (const poll of db.community.polls || []) {
    for (const opt of poll.options || []) {
      opt.voterIds = (opt.voterIds || []).filter((id) => id !== targetId);
    }
  }
  recordAudit(req.user, 'user.delete', 'user', targetId);
  saveDb();
  res.json({ ok: true, deleted: true });
});

// --- 13.4 Community, Posts, Replies & Polls Admin ---
app.get('/api/admin/community/settings', requireAdmin, (_req, res) => {
  res.json({ settings: db.community.settings });
});

app.patch('/api/admin/community/settings', requireAdmin, (req, res) => {
  const b = req.body || {};
  const s = db.community.settings;
  if (b.onlineCountLabel !== undefined) s.onlineCountLabel = String(b.onlineCountLabel).trim().slice(0, 80);
  if (b.clearBanner === true) {
    s.bannerAnnouncement = '';
    s.announcementText = '';
    s.showAnnouncement = false;
  } else {
    const banner = b.bannerAnnouncement !== undefined ? b.bannerAnnouncement : b.announcementText;
    if (banner !== undefined) {
      s.bannerAnnouncement = String(banner).trim().slice(0, 300);
      s.announcementText = s.bannerAnnouncement;
      s.showAnnouncement = s.bannerAnnouncement.length > 0;
    }
  }
  if (b.showAnnouncement !== undefined) s.showAnnouncement = Boolean(b.showAnnouncement);
  if (b.allowNewPosts !== undefined) s.allowNewPosts = Boolean(b.allowNewPosts);
  if (b.allowReplies !== undefined) s.allowReplies = Boolean(b.allowReplies);
  if (b.allowPolls !== undefined) s.allowPolls = Boolean(b.allowPolls);

  recordAudit(req.user, 'community.settings', 'community', 'settings');
  saveDb();
  res.json({ settings: s });
});

app.get('/api/admin/community/posts', requireAdmin, (req, res) => {
  const posts = [...db.community.posts]
    .sort((a, b) => (Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned))) || (new Date(b.createdAt) - new Date(a.createdAt)))
    .map((p) => serializePost(p, req.user));
  res.json({ total: posts.length, posts });
});

app.post('/api/admin/community/posts', requireAdmin, (req, res) => {
  const b = req.body || {};
  if (!b.title || !b.body) return res.status(400).json({ error: 'العنوان والمحتوى مطلوبان' });
  const post = {
    id: uid('post'),
    userId: req.user.id,
    authorName: String(b.authorName || 'إدارة Anivio'),
    authorBadge: 'مدير',
    avatarColorValues: req.user.avatarColorValues || [0xFFE11D48, 0xFF9333EA],
    isAdmin: true,
    type: VALID_POST_TYPES.has(b.type) ? b.type : 'announcement',
    title: String(b.title).trim().slice(0, 140),
    body: String(b.body).trim().slice(0, 3000),
    workId: b.workId || null,
    ratingScore: b.ratingScore != null ? clamp(Number(b.ratingScore), 1, 10) : null,
    tags: Array.isArray(b.tags) ? b.tags.slice(0, 8) : [],
    isSpoiler: Boolean(b.isSpoiler),
    isPinned: Boolean(b.isPinned),
    isHidden: Boolean(b.isHidden),
    likedBy: [req.user.id],
    savedBy: [],
    replies: [],
    createdAt: nowIso(),
  };
  db.community.posts.unshift(post);
  recordAudit(req.user, 'post.create', 'post', post.id, { title: post.title });
  saveDb();
  res.status(201).json({ post: serializePost(post, req.user) });
});

app.put('/api/admin/community/posts/:postId', requireAdmin, (req, res) => {
  const post = db.community.posts.find((p) => p.id === req.params.postId);
  if (!post) return res.status(404).json({ error: 'المنشور غير موجود' });
  const b = req.body || {};
  if (b.title !== undefined) post.title = String(b.title).trim().slice(0, 140);
  if (b.body !== undefined) post.body = String(b.body).trim().slice(0, 3000);
  if (b.type !== undefined && VALID_POST_TYPES.has(b.type)) post.type = b.type;
  if (b.clearWorkId === true || b.workId === null) post.workId = null;
  else if (b.workId !== undefined) post.workId = String(b.workId);
  if (b.ratingScore !== undefined) post.ratingScore = b.ratingScore == null ? null : clamp(Number(b.ratingScore), 1, 10);
  if (b.isSpoiler !== undefined) post.isSpoiler = Boolean(b.isSpoiler);
  if (b.isPinned !== undefined) post.isPinned = Boolean(b.isPinned);
  if (b.isHidden !== undefined) post.isHidden = Boolean(b.isHidden);
  recordAudit(req.user, 'post.update', 'post', post.id);
  saveDb();
  res.json({ post: serializePost(post, req.user) });
});

app.delete('/api/admin/community/posts/:postId', requireAdmin, (req, res) => {
  const idx = db.community.posts.findIndex((p) => p.id === req.params.postId);
  if (idx === -1) return res.status(404).json({ error: 'المنشور غير موجود' });
  db.community.posts.splice(idx, 1);
  recordAudit(req.user, 'post.delete', 'post', req.params.postId);
  saveDb();
  res.json({ ok: true, deleted: true });
});

app.patch('/api/admin/community/posts/:postId/pin', requireAdmin, (req, res) => {
  const post = db.community.posts.find((p) => p.id === req.params.postId);
  if (!post) return res.status(404).json({ error: 'المنشور غير موجود' });
  post.isPinned = req.body?.isPinned !== undefined ? Boolean(req.body.isPinned) : !post.isPinned;
  recordAudit(req.user, 'post.pin', 'post', post.id, { isPinned: post.isPinned });
  saveDb();
  res.json({ id: post.id, isPinned: post.isPinned });
});

app.patch('/api/admin/community/posts/:postId/spoiler', requireAdmin, (req, res) => {
  const post = db.community.posts.find((p) => p.id === req.params.postId);
  if (!post) return res.status(404).json({ error: 'المنشور غير موجود' });
  post.isSpoiler = req.body?.isSpoiler !== undefined ? Boolean(req.body.isSpoiler) : !post.isSpoiler;
  recordAudit(req.user, 'post.spoiler', 'post', post.id, { isSpoiler: post.isSpoiler });
  saveDb();
  res.json({ id: post.id, isSpoiler: post.isSpoiler });
});

app.patch('/api/admin/community/posts/:postId/hide', requireAdmin, (req, res) => {
  const post = db.community.posts.find((p) => p.id === req.params.postId);
  if (!post) return res.status(404).json({ error: 'المنشور غير موجود' });
  post.isHidden = req.body?.isHidden !== undefined ? Boolean(req.body.isHidden) : !post.isHidden;
  recordAudit(req.user, 'post.hide', 'post', post.id, { isHidden: post.isHidden });
  saveDb();
  res.json({ id: post.id, isHidden: post.isHidden });
});

app.get('/api/admin/community/posts/:postId/replies', requireAdmin, (req, res) => {
  const post = db.community.posts.find((p) => p.id === req.params.postId);
  if (!post) return res.status(404).json({ error: 'المنشور غير موجود' });
  res.json({ total: (post.replies || []).length, replies: (post.replies || []).map(serializeReply) });
});

app.post('/api/admin/community/posts/:postId/replies', requireAdmin, (req, res) => {
  const post = db.community.posts.find((p) => p.id === req.params.postId);
  if (!post) return res.status(404).json({ error: 'المنشور غير موجود' });
  const text = String(req.body?.text || '').trim().slice(0, 1000);
  if (!text) return res.status(400).json({ error: 'نص الرد مطلوب' });
  const reply = {
    id: uid('rep'),
    userId: req.user.id,
    author: 'إدارة Anivio',
    authorName: 'إدارة Anivio',
    authorBadge: 'مدير',
    isAdmin: true,
    text,
    createdAt: nowIso(),
  };
  post.replies = post.replies || [];
  post.replies.push(reply);
  recordAudit(req.user, 'reply.create', 'post', post.id);
  saveDb();
  res.status(201).json({ reply: serializeReply(reply) });
});

app.delete('/api/admin/community/posts/:postId/replies/:replyId', requireAdmin, (req, res) => {
  const post = db.community.posts.find((p) => p.id === req.params.postId);
  if (!post) return res.status(404).json({ error: 'المنشور غير موجود' });
  const idx = (post.replies || []).findIndex((r) => r.id === req.params.replyId);
  if (idx === -1) return res.status(404).json({ error: 'الرد غير موجود' });
  post.replies.splice(idx, 1);
  recordAudit(req.user, 'reply.delete', 'reply', req.params.replyId, { postId: post.id });
  saveDb();
  res.json({ ok: true, deleted: true });
});

// Polls Admin
app.get('/api/admin/community/polls', requireAdmin, (req, res) => {
  const { status = 'all' } = req.query;
  let polls = [...db.community.polls];
  if (status === 'active') polls = polls.filter((p) => p.isActive);
  else if (status === 'inactive') polls = polls.filter((p) => !p.isActive);
  polls.sort((a, b) => (Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned))) || (new Date(b.createdAt) - new Date(a.createdAt)));
  res.json({ total: polls.length, polls: polls.map((p) => serializePoll(p, req.user)) });
});

app.post('/api/admin/community/polls', requireAdmin, (req, res) => {
  const { question, endsIn, endsLabel, options = [], isActive = true, isPinned = false } = req.body || {};
  if (!question || !Array.isArray(options) || options.length < 2) {
    return res.status(400).json({ error: 'السؤال وخياران على الأقل مطلوبان' });
  }
  const poll = {
    id: uid('poll'),
    question: String(question).trim().slice(0, 200),
    endsIn: String(endsIn || endsLabel || 'ينتهي خلال 7 أيام').trim(),
    isActive: Boolean(isActive),
    isPinned: Boolean(isPinned),
    createdAt: nowIso(),
    options: options.map((label) => ({
      id: uid('opt'),
      label: String(typeof label === 'string' ? label : label.label || '').trim(),
      voterIds: [],
    })),
  };
  db.community.polls.unshift(poll);
  recordAudit(req.user, 'poll.create', 'poll', poll.id, { question: poll.question });
  saveDb();
  res.status(201).json({ poll: serializePoll(poll, req.user) });
});

app.put('/api/admin/community/polls/:pollId', requireAdmin, (req, res) => {
  const poll = db.community.polls.find((p) => p.id === req.params.pollId);
  if (!poll) return res.status(404).json({ error: 'الاستطلاع غير موجود' });
  const b = req.body || {};
  if (b.question !== undefined) poll.question = String(b.question).trim().slice(0, 200);
  if (b.endsIn !== undefined || b.endsLabel !== undefined) poll.endsIn = String(b.endsIn || b.endsLabel).trim();
  if (b.isActive !== undefined) poll.isActive = Boolean(b.isActive);
  if (b.isPinned !== undefined) poll.isPinned = Boolean(b.isPinned);
  recordAudit(req.user, 'poll.update', 'poll', poll.id);
  saveDb();
  res.json({ poll: serializePoll(poll, req.user) });
});

app.patch('/api/admin/community/polls/:pollId/pin', requireAdmin, (req, res) => {
  const poll = db.community.polls.find((p) => p.id === req.params.pollId);
  if (!poll) return res.status(404).json({ error: 'الاستطلاع غير موجود' });
  poll.isPinned = req.body?.isPinned !== undefined ? Boolean(req.body.isPinned) : !poll.isPinned;
  recordAudit(req.user, 'poll.pin', 'poll', poll.id, { isPinned: poll.isPinned });
  saveDb();
  res.json({ id: poll.id, isPinned: poll.isPinned });
});

app.post('/api/admin/community/polls/:pollId/options', requireAdmin, (req, res) => {
  const poll = db.community.polls.find((p) => p.id === req.params.pollId);
  if (!poll) return res.status(404).json({ error: 'الاستطلاع غير موجود' });
  const label = String(req.body?.label || '').trim();
  if (!label) return res.status(400).json({ error: 'نص الخيار مطلوب' });
  const opt = { id: uid('opt'), label, voterIds: [] };
  poll.options.push(opt);
  recordAudit(req.user, 'poll.option.add', 'poll', poll.id, { label });
  saveDb();
  res.status(201).json({ option: { id: opt.id, label: opt.label, votes: 0 }, poll: serializePoll(poll, req.user) });
});

app.delete('/api/admin/community/polls/:pollId/options/:optionId', requireAdmin, (req, res) => {
  const poll = db.community.polls.find((p) => p.id === req.params.pollId);
  if (!poll) return res.status(404).json({ error: 'الاستطلاع غير موجود' });
  if ((poll.options || []).length <= 2) {
    return res.status(400).json({ error: 'يجب أن يحتوي الاستطلاع على خيارين على الأقل' });
  }
  const idx = poll.options.findIndex((o) => o.id === req.params.optionId);
  if (idx === -1) return res.status(404).json({ error: 'الخيار غير موجود' });
  poll.options.splice(idx, 1);
  recordAudit(req.user, 'poll.option.delete', 'poll', poll.id);
  saveDb();
  res.json({ ok: true, poll: serializePoll(poll, req.user) });
});

app.post('/api/admin/community/polls/:pollId/reset', requireAdmin, (req, res) => {
  const poll = db.community.polls.find((p) => p.id === req.params.pollId);
  if (!poll) return res.status(404).json({ error: 'الاستطلاع غير موجود' });
  for (const o of poll.options || []) o.voterIds = [];
  recordAudit(req.user, 'poll.reset', 'poll', poll.id);
  saveDb();
  res.json({ ok: true, poll: serializePoll(poll, req.user) });
});

app.delete('/api/admin/community/polls/:pollId', requireAdmin, (req, res) => {
  const idx = db.community.polls.findIndex((p) => p.id === req.params.pollId);
  if (idx === -1) return res.status(404).json({ error: 'الاستطلاع غير موجود' });
  db.community.polls.splice(idx, 1);
  mongoSoftDelete('community_polls', req.params.pollId, req.user.id);
  recordAudit(req.user, 'poll.delete', 'poll', req.params.pollId);
  saveDb();
  res.json({ ok: true, deleted: true });
});

// --- 13.5 Broadcast Notifications & History ---
app.get('/api/admin/notifications/broadcast', requireAdmin, (_req, res) => {
  const logs = (db.broadcastLogs || []).map((b) => ({
    ...b,
    timeAgo: formatTimeAgoAr(b.createdAt),
    groupLabel: computeNotifGroupLabel(b.createdAt),
  }));
  res.json({ total: logs.length, broadcasts: logs });
});

app.post('/api/admin/notifications/broadcast', requireAdmin, (req, res) => {
  const { title, body, category = 'system', workId = null, episodeIndex = null, openPlayerDirectly = false } = req.body || {};
  if (!title || !body) return res.status(400).json({ error: 'العنوان ونص الإشعار مطلوبان' });

  const safeCategory = VALID_NOTIF_CATEGORIES.has(category) ? category : 'system';
  const now = nowIso();
  const broadcastId = uid('bcast');

  for (const u of db.users) {
    u.notifications = u.notifications || [];
    u.notifications.unshift({
      id: uid('notif'),
      broadcastId,
      category: safeCategory,
      title: String(title).trim().slice(0, 120),
      body: String(body).trim().slice(0, 500),
      isRead: false,
      workId: workId || null,
      episodeIndex: episodeIndex != null ? Number(episodeIndex) : null,
      openPlayerDirectly: Boolean(openPlayerDirectly),
      createdAt: now,
    });
  }

  const logEntry = {
    id: broadcastId,
    category: safeCategory,
    title: String(title).trim().slice(0, 120),
    body: String(body).trim().slice(0, 500),
    workId: workId || null,
    episodeIndex: episodeIndex != null ? Number(episodeIndex) : null,
    openPlayerDirectly: Boolean(openPlayerDirectly),
    sentCount: db.users.length,
    createdAt: now,
  };
  db.broadcastLogs = [logEntry, ...(db.broadcastLogs || [])].slice(0, 200);
  recordAudit(req.user, 'notification.broadcast', 'broadcast', broadcastId, { sentCount: db.users.length });
  saveDb();
  res.status(201).json({ ok: true, sentCount: db.users.length, broadcast: logEntry });
});

app.delete('/api/admin/notifications/broadcast/:id', requireAdmin, (req, res) => {
  const idx = (db.broadcastLogs || []).findIndex((b) => b.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'سجل البث غير موجود' });
  db.broadcastLogs.splice(idx, 1);
  recordAudit(req.user, 'broadcast.delete', 'broadcast', req.params.id);
  saveDb();
  res.json({ ok: true, deleted: true });
});

app.delete('/api/admin/notifications/broadcast', requireAdmin, (req, res) => {
  db.broadcastLogs = [];
  recordAudit(req.user, 'broadcast.clear', 'broadcast', 'all');
  saveDb();
  res.json({ ok: true, cleared: true });
});

// --- 13.6 Comments Moderation ---
app.get('/api/admin/comments', requireAdmin, (req, res) => {
  const { q = '', filter = 'all' } = req.query;
  let all = [];
  for (const [workKey, list] of Object.entries(db.commentsByKey || {})) {
    for (const c of list || []) {
      all.push({ workKey, ...serializeComment(c, workKey, req.user) });
    }
  }
  if (filter === 'spoiler') all = all.filter((c) => c.isSpoiler);
  else if (filter === 'admin') all = all.filter((c) => c.isAdmin);

  if (String(q).trim()) {
    const query = String(q).trim().toLowerCase();
    all = all.filter((c) =>
      String(c.text || '').toLowerCase().includes(query) ||
      String(c.authorName || '').toLowerCase().includes(query) ||
      String(c.workId || '').toLowerCase().includes(query)
    );
  }
  all.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ total: all.length, comments: all });
});

app.post('/api/admin/comments/bulk-delete', requireAdmin, (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  let deleted = 0;
  for (const { workKey, commentId } of items) {
    if (!isSafeKey(workKey) || !Array.isArray(db.commentsByKey[workKey])) continue;
    const before = db.commentsByKey[workKey].length;
    db.commentsByKey[workKey] = db.commentsByKey[workKey].filter((c) => c.id !== commentId);
    deleted += before - db.commentsByKey[workKey].length;
  }
  recordAudit(req.user, 'comment.bulk_delete', 'comment', 'bulk', { deleted });
  saveDb();
  res.json({ ok: true, deleted });
});

app.patch('/api/admin/comments/:workKey/:commentId/spoiler', requireAdmin, (req, res) => {
  const key = req.params.workKey;
  if (!isSafeKey(key)) return res.status(400).json({ error: 'مفتاح غير صالح' });
  const c = (db.commentsByKey[key] || []).find((x) => x.id === req.params.commentId);
  if (!c) return res.status(404).json({ error: 'التعليق غير موجود' });
  c.isSpoiler = req.body?.isSpoiler !== undefined ? Boolean(req.body.isSpoiler) : !c.isSpoiler;
  recordAudit(req.user, 'comment.spoiler', 'comment', c.id, { isSpoiler: c.isSpoiler });
  saveDb();
  res.json({ id: c.id, isSpoiler: c.isSpoiler });
});

app.delete('/api/admin/comments/:workKey/:commentId', requireAdmin, (req, res) => {
  const key = req.params.workKey;
  if (!isSafeKey(key)) return res.status(400).json({ error: 'مفتاح غير صالح' });
  const list = db.commentsByKey[key] || [];
  const idx = list.findIndex((c) => c.id === req.params.commentId);
  if (idx === -1) return res.status(404).json({ error: 'التعليق غير موجود' });
  list.splice(idx, 1);
  recordAudit(req.user, 'comment.delete', 'comment', req.params.commentId, { workKey: key });
  saveDb();
  res.json({ ok: true, deleted: true });
});

// --- 13.7 Reports, Audit Logs, App Config & DB Backup/Restore ---
app.get('/api/admin/reports', requireAdmin, (req, res) => {
  const { status = 'all', targetType = 'all' } = req.query;
  let items = [...(db.reports || [])];
  if (status !== 'all') items = items.filter((r) => r.status === status);
  if (targetType !== 'all') items = items.filter((r) => r.targetType === targetType);
  res.json({ total: items.length, reports: items });
});

app.patch('/api/admin/reports/:reportId', requireAdmin, (req, res) => {
  const rep = (db.reports || []).find((r) => r.id === req.params.reportId);
  if (!rep) return res.status(404).json({ error: 'البلاغ غير موجود' });
  const status = String(req.body?.status || 'resolved');
  if (!['open', 'reviewing', 'resolved', 'dismissed'].includes(status)) {
    return res.status(400).json({ error: 'حالة بلاغ غير صالحة' });
  }
  rep.status = status;
  rep.resolutionNote = String(req.body?.resolutionNote || '').slice(0, 300);
  rep.resolvedBy = req.user.id;
  rep.resolvedAt = nowIso();
  recordAudit(req.user, 'report.update', 'report', rep.id, { status });
  saveDb();
  res.json({ report: rep });
});

app.delete('/api/admin/reports/:reportId', requireAdmin, (req, res) => {
  const idx = (db.reports || []).findIndex((r) => r.id === req.params.reportId);
  if (idx === -1) return res.status(404).json({ error: 'البلاغ غير موجود' });
  db.reports.splice(idx, 1);
  recordAudit(req.user, 'report.delete', 'report', req.params.reportId);
  saveDb();
  res.json({ ok: true, deleted: true });
});

app.get('/api/admin/audit-logs', requireAdmin, (req, res) => {
  const { action, targetType, page = 1, limit = 50 } = req.query;
  let logs = [...(db.auditLogs || [])];
  if (action) logs = logs.filter((l) => l.action === action);
  if (targetType) logs = logs.filter((l) => l.targetType === targetType);
  const paged = paginate(logs, page, limit);
  res.json({ ...paged, logs: paged.items });
});

app.get('/api/admin/config', requireAdmin, (_req, res) => {
  res.json({ config: db.appConfig, meta: db.meta });
});

app.patch('/api/admin/config', requireAdmin, (req, res) => {
  const b = req.body || {};
  const c = db.appConfig;
  if (b.maintenanceMode !== undefined) c.maintenanceMode = Boolean(b.maintenanceMode);
  if (b.maintenanceMessage !== undefined) c.maintenanceMessage = String(b.maintenanceMessage).slice(0, 300);
  if (b.minAppVersion !== undefined) c.minAppVersion = String(b.minAppVersion).slice(0, 32);
  if (b.latestAppVersion !== undefined) c.latestAppVersion = String(b.latestAppVersion).slice(0, 32);
  if (b.forceUpdate !== undefined) c.forceUpdate = Boolean(b.forceUpdate);
  if (b.updateUrl !== undefined) c.updateUrl = String(b.updateUrl).slice(0, 300);
  if (b.features && typeof b.features === 'object') {
    c.features = {
      ...c.features,
      ...(b.features.downloadsEnabled !== undefined ? { downloadsEnabled: Boolean(b.features.downloadsEnabled) } : {}),
      ...(b.features.communityEnabled !== undefined ? { communityEnabled: Boolean(b.features.communityEnabled) } : {}),
      ...(b.features.guestModeEnabled !== undefined ? { guestModeEnabled: Boolean(b.features.guestModeEnabled) } : {}),
      ...(b.features.googleAuthEnabled !== undefined ? { googleAuthEnabled: Boolean(b.features.googleAuthEnabled) } : {}),
    };
  }
  recordAudit(req.user, 'config.update', 'system', 'appConfig', { maintenanceMode: c.maintenanceMode });
  saveDb();
  res.json({ config: c });
});

app.get('/api/admin/system/db/export', requireAdmin, (req, res) => {
  recordAudit(req.user, 'system.db_export', 'system', 'db');
  res.setHeader('Content-Disposition', `attachment; filename="anivio-backup-${Date.now()}.json"`);
  res.json(db);
});

app.post('/api/admin/system/db/backup', requireAdmin, (req, res) => {
  ensureDir(BACKUP_DIR);
  const filename = `anivio-backup-${Date.now()}.json`;
  const fullPath = path.join(BACKUP_DIR, filename);
  fs.writeFileSync(fullPath, JSON.stringify(db, null, 2), 'utf8');
  recordAudit(req.user, 'system.db_backup', 'system', filename);
  saveDb();
  res.status(201).json({ ok: true, filename, createdAt: nowIso() });
});

app.get('/api/admin/system/db/backups', requireAdmin, (_req, res) => {
  ensureDir(BACKUP_DIR);
  const files = fs.readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse()
    .map((f) => {
      const stat = fs.statSync(path.join(BACKUP_DIR, f));
      return { filename: f, sizeBytes: stat.size, modifiedAt: stat.mtime.toISOString() };
    });
  res.json({ total: files.length, backups: files });
});

app.post('/api/admin/system/db/restore', requireAdmin, (req, res) => {
  const filename = path.basename(String(req.body?.filename || ''));
  if (!filename.endsWith('.json')) return res.status(400).json({ error: 'اسم ملف النسخة الاحتياطية غير صالح' });
  const fullPath = path.join(BACKUP_DIR, filename);
  if (!fs.existsSync(fullPath)) return res.status(404).json({ error: 'النسخة الاحتياطية غير موجودة' });
  const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  db = parsed;
  persistDbSync(db);
  recordAudit(req.user, 'system.db_restore', 'system', filename);
  res.json({ ok: true, restoredFrom: filename });
});

app.post('/api/admin/system/db/reset', requireAdmin, (req, res) => {
  if (req.body?.confirm !== 'RESET_ANIVIO_DB') {
    return res.status(400).json({ error: 'يرجى تمرير confirm: "RESET_ANIVIO_DB" للتأكيد' });
  }
  db = createInitialDb();
  persistDbSync(db);
  res.json({ ok: true, reset: true });
});

// ============================================================================
// 14. 404 & GLOBAL ERROR HANDLERS + SERVER START
// ============================================================================
app.use((req, res) => {
  res.status(404).json({ error: `المسار غير موجود: ${req.method} ${req.originalUrl}` });
});

app.use((err, _req, res, _next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'صيغة JSON غير صالحة في جسم الطلب' });
  }
  console.error('[Anivio Error]', err);
  return res.status(500).json({ error: 'حدث خطأ داخلي في السيرفر' });
});

app.post('/api/admin/restore/:collection/:id', requireAdmin, async (req, res) => {
  const allowed = new Set(['users', 'works', 'comments', 'community_posts', 'community_polls']);
  const col = String(req.params.collection || '');
  const id = String(req.params.id || '');
  if (!allowed.has(col)) return res.status(400).json({ error: 'مجموعة غير صالحة للاستعادة' });
  if (!mongoDb) return res.status(503).json({ error: 'قاعدة بيانات MongoDB غير متصلة حالياً' });

  const result = await mongoDb.collection(col).findOneAndUpdate(
    { _id: id, deletedAt: { $ne: null } },
    { $set: { deletedAt: null }, $unset: { deletedBy: '' } },
    { returnDocument: 'after' }
  );
  if (!result) return res.status(404).json({ error: 'العنصر المحذوف غير موجود' });
  await hydrateFromMongo(mongoDb);
  recordAudit(req.user, 'system.restore', col, id);
  res.json({ ok: true, restored: true, collection: col, id });
});

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Anivio] API Server v${db.meta.apiVersion} listening on port ${PORT}`);
    connectMongoWithRetry();
  });
}

module.exports = app;