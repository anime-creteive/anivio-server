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
  latest_version: '1.2.6',
  build_number: 3005,
  download_url: 'https://github.com/anime-creteive/anivio-releases/releases/download/v1.2.6/anivio-arm64.apk',
  force_update: false,
  notes: 'تحسينات في الأداء وسلاسة التصفح وإصلاحات عامة.',
});

// سجل المشغلات الـ113 (نفس سجل التطبيق بما فيه uqload وdoodstream؛
// السيرفر يقبل أي playerId، والقائمة خانات لوحة الويب والتحقق)
const PLAYER_IDS = Object.freeze([
  'mp4plus', 'anafast', 'streamzo', 'anaplayer', 'vidmoly', 'arabhd', 'estream', 'okhd', 'film77', 'cimanow', 'vidtube', 'updown', '1vid', 'cybervynx', 'mp4upload', 'vdesk', 'vidspeed', 'vidoba', 'cdnplus', 'ok.ru', 'youdbox', 'filemoon', 'mixdrop', 'fembed', 'voe', 'streamwish', 'vidshare', 'vidbm', 'extreamnow', 'ryderjet', 'hgcloud', 'streamhide', 'lulustream', 'byse', 'upzur', 'vk', 'abstream', 'uptostream', 'streamtape', 'firestream', 'okstream', 'vidara', 'streamhls', 'upnshare', 'abyssplayer', 'listeamed', 'dintezuvio', 'uploady', 'goodstream', 'vinovo', 'contentst', 'earnvids', 'upbolt', 'hexload', 'ghbrisk', 'wishfast', 'sfastwish', 'jodwish', 'sbanh', 'sbchill', 'sbbrisk', 'viewsb', 'sblongvu', 'likessb', 'sbsonic', 'hailindihg', 'filelions', 'fviplions', 'vidhidepro', 'hglink', 'gradehgplus', 'yonaplay', 'rakufy', 'soraplay', 'burstcloud', 'dailymotion', 'rutube', 'sibnet', 'yourupload', 'hqq', 'megamax', '4shared', 'vidyard', 'videas', 'michi', 'iplayerhls', '4meplayer', 'highload', 'vidrco', 'mega', 'videa', 'embedwish', 'wishembed', 'mwish', 'dwish', 'flaswish', 'kswplayer', 'strwish', 'awish', 'streamhg', 'vidhidevip', 'vidhidepre', 'smoothpre', 'uqload', 'doodstream', 'playmate', 'megaup', 'solidfiles', 'vidbam', 'qiwi', 'snoanime', 'sendvid', 'upstream',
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
app.use(express.json({ limit: '50mb' }));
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
    if (rateBuckets.size > 5000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now > v.resetAt) rateBuckets.delete(k);
      }
    }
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
      apiVersion: '8.8.0',
      appVersion: APP_UPDATE_CONFIG.latest_version,
      createdAt: now,
      updatedAt: now,
    },
    appConfig: {
      maintenanceMode: false,
      maintenanceMessage: 'التطبيق قيد الصيانة حالياً، سنعود قريباً.',
      minAppVersion: '1.2.0',
      latestAppVersion: APP_UPDATE_CONFIG.latest_version,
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

function ensureUser(u) {
  if (!u || typeof u !== 'object') return u;
  if (typeof u.isPrivate !== 'boolean') u.isPrivate = false;
  if (!Array.isArray(u.blockedUsers)) u.blockedUsers = [];
  if (!Array.isArray(u.followers)) u.followers = [];
  if (!Array.isArray(u.following)) u.following = [];
  if (!Array.isArray(u.favorites)) u.favorites = [];
  if (!Array.isArray(u.likes)) u.likes = [];
  if (!Array.isArray(u.recommendations)) u.recommendations = [];
  if (!Array.isArray(u.watchHistory)) u.watchHistory = [];
  if (!Array.isArray(u.customLists)) u.customLists = [];
  if (!Array.isArray(u.downloads)) u.downloads = [];
  if (!Array.isArray(u.notifications)) u.notifications = [];
  if (!u.ratings || typeof u.ratings !== 'object') u.ratings = {};
  return u;
}

function normalizeDbObject(parsed) {
  const defaults = createInitialDb();
  const merged = {
    ...defaults,
    ...(parsed || {}),
    meta: { ...defaults.meta, ...(parsed?.meta || {}), appVersion: APP_UPDATE_CONFIG.latest_version },
    appConfig: {
      ...defaults.appConfig,
      ...(parsed?.appConfig || {}),
      latestAppVersion: parsed?.appConfig?.latestAppVersion || APP_UPDATE_CONFIG.latest_version,
      features: { ...defaults.appConfig.features, ...(parsed?.appConfig?.features || {}) },
    },
    community: {
      settings: { ...defaults.community.settings, ...(parsed?.community?.settings || {}) },
      posts: Array.isArray(parsed?.community?.posts) ? parsed.community.posts : defaults.community.posts,
      polls: Array.isArray(parsed?.community?.polls) ? parsed.community.polls : defaults.community.polls,
    },
    users: (Array.isArray(parsed?.users) ? parsed.users : defaults.users).map(ensureUser),
    works: Array.isArray(parsed?.works) ? parsed.works : defaults.works,
    commentsByKey: (parsed?.commentsByKey && typeof parsed.commentsByKey === 'object') ? parsed.commentsByKey : defaults.commentsByKey,
    revokedTokens: Array.isArray(parsed?.revokedTokens) ? parsed.revokedTokens : [],
    broadcastLogs: Array.isArray(parsed?.broadcastLogs) ? parsed.broadcastLogs : [],
    reports: Array.isArray(parsed?.reports) ? parsed.reports : [],
    auditLogs: Array.isArray(parsed?.auditLogs) ? parsed.auditLogs : [],
    passwordResets: Array.isArray(parsed?.passwordResets) ? parsed.passwordResets : [],
  };
  return merged;
}

function loadDb() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      return normalizeDbObject(parsed);
    }
  } catch (err) {
    console.error('[Anivio DB] Failed to load DB, initializing fresh:', err.message);
  }
  const initial = normalizeDbObject(createInitialDb());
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
    if ((db.reports || []).length > 0) {
      await database.collection('reports').bulkWrite(
        db.reports.map((rep) => ({
          updateOne: {
            filter: { _id: rep.id },
            update: { $set: { ...rep, _id: rep.id, deletedAt: rep.deletedAt || null } },
            upsert: true,
          },
        })),
        { ordered: false }
      );
    }
    if ((db.auditLogs || []).length > 0) {
      await database.collection('audit_logs').bulkWrite(
        db.auditLogs.slice(0, 500).map((log) => ({
          updateOne: {
            filter: { _id: log.id },
            update: { $set: { ...log, _id: log.id, deletedAt: log.deletedAt || null } },
            upsert: true,
          },
        })),
        { ordered: false }
      );
    }
    if ((db.broadcastLogs || []).length > 0) {
      await database.collection('broadcast_logs').bulkWrite(
        db.broadcastLogs.slice(0, 200).map((b) => ({
          updateOne: {
            filter: { _id: b.id },
            update: { $set: { ...b, _id: b.id, deletedAt: b.deletedAt || null } },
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
    const key = String(k);
    if (!isSafeKey(key)) continue;
    if (typeof val === 'string' && val.trim()) out[key] = val.trim();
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

function seasonNameOf(episodes, seasonNumber) {
  const ep = (episodes || []).find((e) =>
    Number(e.seasonNumber || 1) === Number(seasonNumber) &&
    typeof e.seasonName === 'string' && e.seasonName.trim());
  return ep ? ep.seasonName.trim() : '';
}

function cleanSeasonName(v) {
  return String(v ?? '').trim().slice(0, 120);
}

function serializeWork(work, { includeEpisodes = true } = {}) {
  const episodes = Array.isArray(work.episodes) ? work.episodes : [];
  const seasonsSet = new Set(episodes.map((e) => e.seasonNumber || 1));
  const seasons = [...seasonsSet].map(Number).sort((a, b) => a - b).map((seasonNumber) => ({
    seasonNumber,
    seasonName: seasonNameOf(episodes, seasonNumber),
    episodesCount: episodes.filter((e) => Number(e.seasonNumber || 1) === seasonNumber).length,
  }));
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
    seasons,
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
    isEdited: Boolean(c.isEdited),
    editedAt: c.editedAt || null,
    parentId: c.parentId || null,
    replyToName: c.replyToName || null,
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
    isPrivate: Boolean(u.isPrivate),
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
    isPrivate: Boolean(u.isPrivate),
    blockedUsers: Array.isArray(u.blockedUsers) ? u.blockedUsers : [],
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
:root{--bg:#0b0e14;--surface:#141926;--surface2:#1b2233;--border:#28324a;--text:#e8ecf4;--muted:#93a0b8;--accent:#e11d48;--accent2:#9333ea;--ok:#2ce59b;--err:#e5484d;--info:#38bdf8;--warn:#f59e0b;--purple:#a855f7;--gold:#f5c542}
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--bg);color:var(--text);font-family:system-ui,-apple-system,"Segoe UI",Tahoma,Arial,sans-serif;min-height:100vh}
button{font:inherit;cursor:pointer;border-radius:10px;padding:9px 16px;background:var(--surface2);color:var(--text);border:1px solid var(--border)}
button:hover{border-color:var(--accent)}
button:disabled{opacity:.45;cursor:not-allowed}
button.primary{background:linear-gradient(135deg,var(--accent),var(--accent2));color:#fff;border:0;font-weight:700}
button.gold{background:linear-gradient(135deg,#b8860b,var(--gold));color:#1a1400;border:0;font-weight:700}
button.danger{background:transparent;color:var(--err);border-color:var(--err)}
button.okbtn{color:var(--ok);border-color:var(--ok)}
button.warnbtn{color:var(--warn);border-color:var(--warn)}
button.infobtn{color:var(--info);border-color:var(--info)}
button.small{padding:5px 10px;font-size:13px;border-radius:8px}
input,select,textarea{font:inherit;width:100%;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:10px;padding:10px 12px}
input:focus,select:focus,textarea:focus{outline:2px solid var(--accent);border-color:transparent}
label{display:block;font-size:13px;color:var(--muted);margin:12px 0 5px}
header{position:sticky;top:0;z-index:20;background:rgba(11,14,20,.94);backdrop-filter:blur(8px);border-bottom:1px solid var(--border);padding:12px 16px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header h1{font-size:18px;font-weight:800}
header .sp{flex:1}
.live{font-size:13px;color:var(--muted)}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--ok);margin-inline-end:5px}
nav.tabs{position:sticky;top:57px;z-index:19;background:rgba(11,14,20,.94);backdrop-filter:blur(8px);border-bottom:1px solid var(--border);display:flex;gap:6px;padding:8px 16px;overflow-x:auto}
nav.tabs button{white-space:nowrap;border-radius:20px}
nav.tabs button.active{background:linear-gradient(135deg,var(--accent),var(--accent2));color:#fff;border:0;font-weight:700}
.subtabs{display:flex;gap:6px;margin-bottom:14px;overflow-x:auto;padding-bottom:2px}
.subtabs button{white-space:nowrap;border-radius:20px}
.subtabs button.active{background:var(--surface2);border-color:var(--info);color:var(--info);font-weight:700}
main{max-width:1150px;margin:0 auto;padding:16px}
.card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:16px;margin-bottom:14px}
.card.attn{border-color:var(--warn);cursor:pointer}
.card.clickable{cursor:pointer}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.row>*{flex:1}
.row>.fixed{flex:0 0 auto}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
.statgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;margin-bottom:14px}
.stat{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:16px;cursor:pointer}
.stat .v{font-size:28px;font-weight:800}
.stat .t{font-weight:700;margin-top:2px}
.stat .h{font-size:12px;color:var(--muted);margin-top:3px}
.work{display:flex;gap:12px;align-items:flex-start}
.work img{width:56px;height:80px;object-fit:cover;border-radius:8px;background:var(--surface2);flex:0 0 auto}
.work h3{font-size:15px;margin-bottom:4px}
.meta{font-size:12px;color:var(--muted);line-height:1.7}
.badge{display:inline-block;background:var(--surface2);border:1px solid var(--border);border-radius:20px;padding:1px 9px;font-size:11px;color:var(--muted);margin-inline-end:4px}
.badge.on{color:var(--ok);border-color:var(--ok)}
.badge.warn{color:var(--warn);border-color:var(--warn)}
.badge.err{color:var(--err);border-color:var(--err)}
.badge.info{color:var(--info);border-color:var(--info)}
.badge.purple{color:var(--purple);border-color:var(--purple)}
.badge.gold{color:var(--gold);border-color:var(--gold)}
.ep{display:flex;gap:10px;align-items:center;padding:10px 12px;border:1px solid var(--border);border-radius:10px;margin-bottom:8px;background:var(--surface);flex-wrap:wrap}
.ep .num{font-weight:800;min-width:64px;text-align:center;background:var(--surface2);border-radius:8px;padding:6px 4px;font-size:13px}
h2{font-size:17px;margin:18px 0 10px}
h2:first-child{margin-top:0}
h3.sec{font-size:15px;margin:16px 0 8px}
details.player{border:1px solid var(--border);border-radius:10px;margin-bottom:8px;background:var(--surface)}
details.player summary{cursor:pointer;padding:11px 14px;font-weight:700;list-style:none;display:flex;gap:8px;align-items:center}
details.player summary::-webkit-details-marker{display:none}
details.player .body{padding:0 14px 14px}
.qgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:0 12px}
.pills{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0}
.pills button{border-radius:20px;padding:6px 14px;font-size:13px}
.pills button.active{background:var(--surface2);border-color:var(--accent);color:#fff;font-weight:700}
.chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.chips button{border-radius:20px;padding:6px 14px;font-size:13px}
.chips button.active{background:linear-gradient(135deg,var(--accent),var(--accent2));color:#fff;border:0;font-weight:700}
#toast{position:fixed;bottom:18px;right:18px;left:18px;max-width:560px;margin:auto;z-index:60;display:none;padding:13px 16px;border-radius:12px;font-weight:700;text-align:center}
#toast.ok{display:block;background:#0c2b1e;color:#d1fae5;border:1px solid var(--ok)}
#toast.err{display:block;background:#450a0a;color:#fee2e2;border:1px solid var(--err)}
.login{max-width:400px;margin:8vh auto;padding:0 16px}
.hidden{display:none!important}
.check{display:flex;align-items:center;gap:8px;margin-top:14px;font-size:14px;color:var(--text)}
.check input{width:auto}
.switchrow{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--border)}
.switchrow:last-child{border-bottom:0}
.switchrow .grow{flex:1}
.switchrow input[type=checkbox]{width:22px;height:22px;flex:0 0 auto;accent-color:var(--accent)}
.bar{height:8px;background:var(--surface2);border-radius:6px;overflow:hidden;margin:6px 0}
.bar>div{height:100%;background:linear-gradient(90deg,var(--accent),var(--accent2))}
.kv{display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--border);font-size:14px}
.kv:last-child{border-bottom:0}
.kv .k{color:var(--muted);min-width:150px}
.kv .val{flex:1;word-break:break-word}
.avatar{width:46px;height:46px;border-radius:50%;background:linear-gradient(135deg,var(--accent),var(--accent2));display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;flex:0 0 auto;position:relative}
.sdot{position:absolute;bottom:0;inset-inline-end:0;width:12px;height:12px;border-radius:50%;border:2px solid var(--bg)}
.empty{text-align:center;color:var(--muted);padding:28px 12px}
.empty .t{font-weight:700;color:var(--text);margin-bottom:4px}
.dim{opacity:.55}
.goldname{color:var(--gold);font-weight:700}
.preview{background:var(--surface2);border:1px solid var(--border);border-radius:14px;padding:16px}
.daycard h3{margin-bottom:8px}
.timebadge{background:var(--surface2);border:1px solid var(--border);border-radius:8px;padding:4px 10px;font-weight:700;min-width:64px;text-align:center}
@media(max-width:640px){main{padding:12px}header h1{font-size:16px}nav.tabs{top:53px}.kv .k{min-width:110px}}
</style>
</head>
<body>
<header>
  <h1>Anime Striker — لوحة الأدمن</h1>
  <span class="live" id="liveLine"></span>
  <span class="badge" id="who"></span>
  <div class="sp"></div>
  <button id="guideBtn" class="hidden">دليل المشرف</button>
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

<nav class="tabs hidden" id="mainTabs">
  <button data-tab="overview">نظرة عامة</button>
  <button data-tab="content">المحتوى</button>
  <button data-tab="community">المجتمع</button>
  <button data-tab="members">الأعضاء</button>
  <button data-tab="notifications">الإشعارات</button>
  <button data-tab="seed">البذر</button>
  <button data-tab="guide">الدليل</button>
</nav>

<main id="appView" class="hidden">

  <!-- ===== نظرة عامة ===== -->
  <section id="tab-overview" class="tabpage hidden">
    <h2 id="ovGreeting">نظرة عامة</h2>
    <p class="meta" style="margin-bottom:14px">هذه نظرة سريعة على حالة التطبيق الآن.</p>
    <div class="statgrid" id="ovStats"></div>
    <div class="card">
      <h2>إجراءات سريعة</h2>
      <p class="meta" style="margin-bottom:12px">أكثر المهام استخداماً بضغطة واحدة</p>
      <div class="row">
        <button class="primary" id="qaWork">إضافة عمل</button>
        <button class="gold" id="qaPost">منشور رسمي</button>
        <button id="qaPoll">تصويت</button>
        <button id="qaNotif">إشعار</button>
      </div>
    </div>
    <h2>يحتاج انتباهك <span class="badge warn" id="ovAttnCount"></span></h2>
    <div id="ovAttn"></div>
    <div class="card">
      <div class="row"><h2 style="flex:1;margin:0">آخر التعليقات</h2>
      <button class="small infobtn fixed" id="ovAllComments">عرض الكل</button></div>
      <p class="meta" style="margin:6px 0 10px">على صفحات الأعمال</p>
      <div id="ovComments"></div>
    </div>
  </section>

  <!-- ===== المحتوى ===== -->
  <section id="tab-content" class="tabpage hidden">
    <div class="subtabs" id="contentSubtabs">
      <button data-sub="catalog" class="active">الأعمال والحلقات</button>
      <button data-sub="schedule">جدول البث</button>
    </div>

    <div id="content-catalog">
      <section id="worksView">
        <div class="row">
          <input id="workSearch" placeholder="ابحث باسم العمل...">
          <button id="newWorkBtn" class="primary fixed">إضافة عمل جديد</button>
        </div>
        <div class="pills" id="workFilters"></div>
        <div id="worksGrid" class="grid"></div>
        <div id="worksEmpty" class="empty hidden"><div class="t">لا توجد أعمال مطابقة</div>جرّب تغيير البحث أو الفلتر.</div>
      </section>

      <section id="workFormView" class="hidden">
        <div class="card">
          <h2 id="workFormTitle">إضافة عمل جديد كامل</h2>
          <label>اسم العمل *</label><input id="wfTitle" dir="auto" placeholder="مثال: سولو ليفلينغ أو Solo Leveling">
          <label>قصة العمل والملخص الكامل *</label><textarea id="wfOverview" rows="4" placeholder="اكتب قصة العمل وتفاصيله التي ستظهر للمستخدم..."></textarea>
          <label>نوع العمل</label>
          <div class="chips" id="wfTypeChips">
            <button data-type="anime">أنمي</button>
            <button data-type="series">مسلسل</button>
            <button data-type="movie">فيلم</button>
          </div>
          <div class="row">
            <div><label>سنة الإصدار</label><input id="wfYear" type="number" dir="ltr"></div>
            <div><label>التقييم (من 10)</label><input id="wfRating" type="number" step="0.1" min="0" max="10" dir="ltr"></div>
          </div>
          <label>رابط صورة البوستر</label><input id="wfPoster" dir="ltr" placeholder="https://...">
          <label>رابط صورة الخلفية العريضة (اختياري)</label><input id="wfBanner" dir="ltr" placeholder="https://...">
          <label>التصنيفات</label>
          <div class="chips" id="wfGenreChips"></div>
          <h3 class="sec">جدول البث الأسبوعي</h3>
          <div class="row">
            <div><label>يوم الصدور</label><select id="wfDay"></select></div>
            <div><label>وقت الصدور</label><input id="wfTime" dir="ltr" placeholder="21:00"></div>
          </div>
          <label class="check"><input type="checkbox" id="wfFeatured"> عرض في البانر الرئيسي (Hero)</label>
          <label class="check"><input type="checkbox" id="wfOngoing"> العمل مستمر (حلقات أسبوعية)</label>
          <label class="check"><input type="checkbox" id="wfDubbed"> مدبلج للعربية</label>
          <label class="check"><input type="checkbox" id="wfUpcoming"> عمل قادم (قسم «أعمال ستعرض قريباً»)</label>
          <div id="wfComingWrap" class="hidden">
            <label>موعد العرض القادم</label><input id="wfComingSoon" placeholder="مثال: ربيع 2027">
          </div>
          <div style="height:16px"></div>
          <div class="row">
            <button id="workSaveBtn" class="primary">نشر العمل في التطبيق</button>
            <button id="workCancelBtn">إلغاء</button>
          </div>
        </div>
      </section>

      <section id="episodesView" class="hidden">
        <div class="row">
          <button id="backWorksBtn" class="fixed">رجوع للأعمال</button>
          <h2 id="episodesTitle" style="flex:1;margin:0"></h2>
          <button id="newEpBtn" class="primary fixed">+ حلقة / موسم</button>
        </div>
        <p class="meta" id="episodesSub" style="margin:8px 0"></p>
        <div class="pills" id="seasonPills"></div>
        <div id="episodesList"></div>
      </section>

      <section id="epFormView" class="hidden">
        <div class="card">
          <h2 id="epFormTitle">إضافة حلقة / موسم جديد</h2>
          <div class="row">
            <div><label>رقم الموسم</label><input id="efSeason" type="number" min="1" max="99" dir="ltr"></div>
            <div><label>اسم الموسم (اختياري)</label><input id="efSeasonName" placeholder="مثال: Naruto Shippuden"></div>
            <div><label>رقم الحلقة</label><input id="efNumber" type="number" min="1" dir="ltr"></div>
            <div><label>المدة (د)</label><input id="efDuration" type="number" min="1" max="300" dir="ltr"></div>
          </div>
          <label>عنوان الحلقة</label><input id="efTitle" placeholder="مثال: بداية الصعود">
          <label>رابط الصورة المصغرة (اختياري)</label><input id="efThumb" dir="ltr" placeholder="https://...">
          <div class="row">
            <div><label>بداية المقدمة (ثانية)</label><input id="efIntroStart" type="number" min="0" dir="ltr"></div>
            <div><label>نهاية المقدمة (ثانية)</label><input id="efIntroEnd" type="number" min="0" dir="ltr"></div>
          </div>
          <label class="check"><input type="checkbox" id="efIsNew"> إظهار شارة «جديد» على الحلقة</label>
          <label class="check hidden" id="efNotifyWrap"><input type="checkbox" id="efNotify"> إشعار الأعضاء بحلقة جديدة</label>
          <div style="height:16px"></div>
          <div class="row">
            <button id="epSaveBtn" class="primary">إضافة الحلقة فوراً</button>
            <button id="epCancelBtn">إلغاء</button>
          </div>
        </div>
      </section>

      <section id="serversView" class="hidden">
        <div class="row">
          <button id="backEpsBtn" class="fixed">رجوع للحلقات</button>
          <h2 id="serversTitle" style="flex:1;margin:0"></h2>
          <button id="serversSaveBtn" class="primary fixed">حفظ الخانات</button>
        </div>
        <div style="height:12px"></div>
        <div class="card">
          <h2 id="manualTitle">سيرفرات المشاهدة اليدوية (0)</h2>
          <p class="meta" style="margin-bottom:10px">خوادم خارج خانات المشغلات الـ113؛ تبقى كما هي عند حفظ الخانات.</p>
          <div id="manualList"></div>
          <h3 class="sec">إضافة سيرفر جديد للحلقة</h3>
          <div class="row">
            <div><label>اسم السيرفر</label><input id="msName" placeholder="سيرفر VIP"></div>
            <div><label>الجودة</label><input id="msQuality" placeholder="1080p FHD"></div>
          </div>
          <label>رابط الفيديو (MP4 أو Embed)</label><input id="msUrl" dir="ltr" placeholder="https://...">
          <label>رابط التحميل (اختياري)</label><input id="msDownload" dir="ltr" placeholder="https://...">
          <label>Referer (اختياري)</label><input id="msReferer" dir="ltr" placeholder="https://...">
          <label class="check"><input type="checkbox" id="msEmbed"> مشغّل ويب مدمج (Web Embed)</label>
          <div style="height:12px"></div>
          <button id="msAddBtn" class="primary">إضافة السيرفر</button>
        </div>
        <h2 id="playersHeading">خانات المشغلات والمولدات (113) بجوداتها</h2>
        <input id="playerSearch" placeholder="ابحث عن مشغّل بالاسم أو المعرّف...">
        <p class="meta" style="margin:10px 0">لكل مشغل: رابط مشاهدة ورابط تحميل ومشاهدة وتحميل لكل جودة 1080p–240p. الرابط الموضوع في خانة جودة يولّد تلك الجودة بالضبط عند اختيارها.</p>
        <div id="playersList"></div>
      </section>
    </div>

    <div id="content-schedule" class="hidden">
      <h2>جدول البث الأسبوعي</h2>
      <p class="meta" style="margin-bottom:12px">يظهر للأعضاء في شاشة الجدول. اضغط على العمل لتعديل موعده. <span id="scheduleCount"></span></p>
      <div id="scheduleDays"></div>
      <h2>بدون موعد</h2>
      <div id="scheduleUnscheduled"></div>
    </div>
  </section>

  <!-- ===== المجتمع ===== -->
  <section id="tab-community" class="tabpage hidden">
    <div class="subtabs" id="communitySubtabs">
      <button data-sub="posts" class="active">المنشورات</button>
      <button data-sub="polls">التصويتات</button>
      <button data-sub="comments">التعليقات</button>
      <button data-sub="reports">البلاغات</button>
      <button data-sub="settings">الإعدادات</button>
    </div>

    <div id="community-posts">
      <div id="postsListView">
        <div class="row">
          <input id="postSearch" placeholder="ابحث في العنوان أو النص أو الكاتب...">
          <button id="newPostBtn" class="gold fixed">نشر منشور أو إعلان رسمي</button>
        </div>
        <div class="pills" id="postFilters"></div>
        <div id="postsList"></div>
      </div>
      <div id="postFormView" class="hidden">
        <div class="card">
          <h2 id="postFormTitle">نشر منشور رسمي في المجتمع</h2>
          <label>نوع المنشور</label>
          <div class="chips" id="pfTypeChips">
            <button data-type="announcement">إعلان رسمي</button>
            <button data-type="discussion">نقاش</button>
            <button data-type="review">مراجعة</button>
            <button data-type="theory">نظرية</button>
          </div>
          <label>عنوان المنشور *</label><input id="pfTitle">
          <label>محتوى المنشور *</label><textarea id="pfBody" rows="4"></textarea>
          <label>ربط المنشور بعمل (اختياري)</label><select id="pfWork"></select>
          <div class="row">
            <div><label>تقييم (اختياري، من 10)</label><input id="pfRating" type="number" step="0.5" min="1" max="10" dir="ltr"></div>
            <div><label>وسوم (افصل بفاصلة)</label><input id="pfTags"></div>
          </div>
          <label class="check"><input type="checkbox" id="pfPinned"> تثبيت المنشور أعلى المجتمع</label>
          <label class="check"><input type="checkbox" id="pfSpoiler"> تفعيل حجب الحرق (Spoiler Blur)</label>
          <label class="check hidden" id="pfHiddenWrap"><input type="checkbox" id="pfHidden"> إخفاء المنشور عن المستخدمين</label>
          <div style="height:16px"></div>
          <div class="row">
            <button id="postSaveBtn" class="primary">نشر الآن</button>
            <button id="postCancelBtn">إلغاء</button>
          </div>
        </div>
      </div>
      <div id="repliesView" class="hidden">
        <div class="row">
          <button id="backPostsBtn" class="fixed">رجوع للمنشورات</button>
          <h2 id="repliesTitle" style="flex:1;margin:0">إدارة الردود</h2>
        </div>
        <div style="height:12px"></div>
        <div id="repliesList"></div>
        <div class="card">
          <label>رد رسمي</label>
          <textarea id="replyText" rows="2" placeholder="اكتب رداً رسمياً باسم إدارة Anime Striker..."></textarea>
          <div style="height:12px"></div>
          <button id="replySendBtn" class="primary">إرسال الرد</button>
        </div>
      </div>
    </div>

    <div id="community-polls" class="hidden">
      <div id="pollsListView">
        <div class="row">
          <div><h2 style="margin:0">جميع التصويتات</h2>
          <p class="meta">التصويت المثبّت يظهر أولاً للأعضاء</p></div>
          <button id="newPollBtn" class="primary fixed">إنشاء تصويت جديد</button>
        </div>
        <div class="pills" id="pollFilters"></div>
        <div id="pollsList"></div>
      </div>
      <div id="pollFormView" class="hidden">
        <div class="card">
          <h2 id="pollFormTitle">إنشاء تصويت جديد في المجتمع</h2>
          <label>سؤال التصويت *</label><input id="plQuestion" placeholder="مثال: ما أفضل حلقة هذا الأسبوع؟">
          <div class="row">
            <div><label>الوسم</label><input id="plTag"></div>
            <div><label>المدة</label><input id="plEnds"></div>
          </div>
          <div id="plOptionsWrap">
            <label>خيارات التصويت (خياران على الأقل)</label>
            <div id="plOptions"></div>
            <button class="small" id="plAddOptionBtn" style="margin-top:8px">إضافة حقل خيار</button>
          </div>
          <label class="check"><input type="checkbox" id="plPinned"> تثبيت التصويت أولاً</label>
          <label class="check"><input type="checkbox" id="plActive"> التصويت نشط</label>
          <div style="height:16px"></div>
          <div class="row">
            <button id="pollSaveBtn" class="primary">نشر التصويت فوراً</button>
            <button id="pollCancelBtn">إلغاء</button>
          </div>
        </div>
      </div>
    </div>

    <div id="community-comments" class="hidden">
      <input id="commentSearch" placeholder="ابحث في نص التعليق أو اسم الكاتب أو العمل...">
      <div class="pills" id="commentFilters"></div>
      <div class="row" style="margin-bottom:12px">
        <span class="meta" id="commentSelInfo" style="flex:1"></span>
        <button class="small danger fixed hidden" id="commentBulkBtn">حذف المحدد</button>
      </div>
      <div id="commentsList"></div>
    </div>

    <div id="community-settings" class="hidden">
      <div class="card">
        <h2>صلاحيات الأعضاء</h2>
        <p class="meta">تُطبَّق فوراً على جميع الأعضاء</p>
        <div class="switchrow"><div class="grow"><div>نشر منشورات جديدة</div>
          <div class="meta">عند الإيقاف لن يستطيع الأعضاء إنشاء منشورات.</div></div>
          <input type="checkbox" id="csAllowPosts"></div>
        <div class="switchrow"><div class="grow"><div>التصويت في الاستطلاعات</div>
          <div class="meta">عند الإيقاف تُعرض النتائج دون إمكانية التصويت.</div></div>
          <input type="checkbox" id="csAllowPolls"></div>
        <div class="switchrow"><div class="grow"><div>الردود والتعليقات</div>
          <div class="meta">عند الإيقاف يُغلق الرد على كل المنشورات.</div></div>
          <input type="checkbox" id="csAllowReplies"></div>
      </div>
      <div class="card">
        <h2>واجهة صفحة المجتمع</h2>
        <p class="meta">النصوص التي تظهر أعلى صفحة المجتمع</p>
        <label>نص عدد المتصلين</label><input id="csOnlineLabel">
        <label>الإعلان المثبّت (اختياري)</label>
        <textarea id="csBanner" rows="3" placeholder="مثال: مرحباً بكم في مسابقة أفضل مراجعة هذا الأسبوع!"></textarea>
        <p class="meta" style="margin-top:5px">يظهر كشريط ثابت أعلى صفحة المجتمع.</p>
        <div style="height:14px"></div>
        <div class="row">
          <button id="csSaveBtn" class="primary">حفظ التغييرات</button>
          <button id="csClearBannerBtn" class="danger">إزالة الإعلان</button>
        </div>
      </div>
    </div>

    <div id="community-reports" class="hidden">
      <div class="pills" id="reportFilters"></div>
      <div class="pills" id="reportTypeFilters"></div>
      <div id="reportsList"></div>
    </div>
  </section>

  <!-- ===== الأعضاء ===== -->
  <section id="tab-members" class="tabpage hidden">
    <div id="membersListView">
      <div class="statgrid" id="memberStats"></div>
      <input id="memberSearch" placeholder="ابحث بالاسم، البريد، الدولة أو الجهاز...">
      <div class="pills" id="memberFilters"></div>
      <div id="membersList"></div>
    </div>
    <div id="memberInspector" class="hidden">
      <div class="row">
        <button id="backMembersBtn" class="fixed">رجوع للأعضاء</button>
        <h2 style="flex:1;margin:0">ملف العضو</h2>
      </div>
      <div style="height:12px"></div>
      <div id="inspectorBody"></div>
    </div>
  </section>

  <!-- ===== الإشعارات ===== -->
  <section id="tab-notifications" class="tabpage hidden">
    <div class="card">
      <h2>إشعار جديد</h2>
      <p class="meta">يصل لجميع المستخدمين فوراً</p>
      <label>العنوان *</label><input id="nfTitle" placeholder="مثال: نزلت الحلقة الجديدة بجودة 1080p!">
      <label>نص الإشعار *</label><textarea id="nfBody" rows="3" placeholder="التفاصيل التي تظهر للمستخدم..."></textarea>
      <label>الشارة</label><input id="nfBadge">
      <p class="meta" style="margin-top:5px">كلمة قصيرة تظهر فوق الإشعار، مثل: إعلان الإدارة</p>
      <label>ربط بعمل (اختياري)</label><select id="nfWork"></select>
      <p class="meta" style="margin-top:5px">عند الضغط على الإشعار يفتح صفحة هذا العمل.</p>
      <label class="check hidden" id="nfOpenWrap"><input type="checkbox" id="nfOpenPlayer"> فتح المشغّل مباشرة عند الضغط</label>
      <h3 class="sec">معاينة كما سيراها المستخدم</h3>
      <div class="preview">
        <span class="badge gold" id="nfPrevBadge"></span>
        <div style="font-weight:800;margin:6px 0 4px" id="nfPrevTitle">عنوان الإشعار يظهر هنا</div>
        <div class="meta" id="nfPrevBody">نص الإشعار يظهر هنا أثناء الكتابة.</div>
      </div>
      <div style="height:14px"></div>
      <button id="nfSendBtn" class="primary" style="width:100%" disabled>إرسال إلى جميع المستخدمين</button>
    </div>
    <div class="row">
      <h2 style="flex:1;margin:0">سجل الإشعارات <span class="badge" id="nfHistCount"></span></h2>
      <button class="small danger fixed" id="nfClearBtn">مسح الكل</button>
    </div>
    <div style="height:12px"></div>
    <div id="nfHistory"></div>
  </section>


  <!-- ===== البذر ===== -->
  <section id="tab-seed" class="tabpage hidden">
    <div class="card">
      <h2>بذر الأعمال والحلقات</h2>
      <p class="meta" style="margin-bottom:12px">الصق JSON أو ارفع ملف .json لإضافة أعمال وحلقات وروابط مشغلات دفعة واحدة. العمل الموجود يُحدَّث بالعنوان العربي والنوع (أو بالمعرف)، والحلقة الموجودة تُحدَّث بالموسم والرقم، والروابط تُدمج دون حذف الموجود إلا عند تفعيل الاستبدال.</p>
      <div class="row">
        <button id="seedTemplateBtn" class="fixed">قالب مثال</button>
        <label class="fixed" style="margin:0">رفع ملف JSON
          <input id="seedFile" type="file" accept=".json,application/json" style="margin-top:6px">
        </label>
      </div>
      <label>بيانات البذر (JSON)</label>
      <textarea id="seedJson" rows="16" dir="ltr" spellcheck="false" placeholder='{"works":[{"titleAr":"...","type":"anime","episodes":[{"seasonNumber":1,"number":1,"playerUrls":{"uqload_1080":"https://..."}}]}]}'></textarea>
      <label class="check"><input type="checkbox" id="seedReplace"> استبدال روابط الحلقات الموجودة بدل دمجها</label>
      <div style="height:14px"></div>
      <button id="seedBtn" class="primary" style="width:100%">بذر الآن</button>
      <p class="meta hidden" id="seedProgress" style="margin-top:10px">جارٍ البذر...</p>
    </div>
    <div id="seedResult"></div>
  </section>

  <!-- ===== الدليل ===== -->
  <section id="tab-guide" class="tabpage hidden">
    <h2>دليل المشرف</h2>
    <div class="card"><h3 class="sec" style="margin-top:0">نظرة عامة</h3>
      <p class="meta">أرقام التطبيق الحية، وما يحتاج مراجعتك، واختصارات للمهام اليومية.</p></div>
    <div class="card"><h3 class="sec" style="margin-top:0">المحتوى</h3>
      <p class="meta">إضافة الأعمال وتعديلها، إدارة المواسم والحلقات وسيرفرات المشاهدة، وجدول البث الأسبوعي.</p></div>
    <div class="card"><h3 class="sec" style="margin-top:0">المجتمع</h3>
      <p class="meta">المنشورات (تثبيت، إخفاء، حذف)، التصويتات، رقابة التعليقات، وإعدادات المجتمع والإعلان المثبّت.</p></div>
    <div class="card"><h3 class="sec" style="margin-top:0">الأعضاء</h3>
      <p class="meta">قائمة الأعضاء ومن هو متصل الآن، وملف كل عضو بنشاطه، مع الحظر والشارات والإشعار الخاص.</p></div>
    <div class="card"><h3 class="sec" style="margin-top:0">الإشعارات</h3>
      <p class="meta">إرسال إشعار لجميع المستخدمين، ومراجعة الإشعارات التي أُرسلت.</p></div>
    <div class="card"><h3 class="sec" style="margin-top:0">البذر</h3>
      <p class="meta">إضافة أعمال وحلقات وروابط دفعة واحدة بلصق JSON أو رفع ملف. الموجود يُحدَّث ولا يُكرَّر، والروابط تُدمج ما لم تفعّل الاستبدال.</p></div>
    <div class="card"><h3 class="sec" style="margin-top:0">خانات المشغلات والجودات</h3>
      <p class="meta">لكل حلقة 113 خانة مشغل (بما فيها uqload وDoodStream). ضع رابط المشاهدة والتحميل وروابط كل جودة 1080p–240p في خانة المشغل، وسيسبّق التطبيق مولدات الجودة التي يختارها المستخدم ويبدأ الأسرع. الخوادم اليدوية خارج الخانات لا تُمس عند الحفظ.</p></div>
    <div class="card"><h3 class="sec" style="margin-top:0">معنى الألوان</h3>
      <p class="meta">أزرق — تعديل أو فتح<br>أخضر — نشط / متصل / ردود<br>برتقالي — تحذير أو حرق أحداث<br>أحمر — حذف أو حظر (يطلب تأكيداً دائماً)</p></div>
    <div class="card"><h3 class="sec" style="margin-top:0">نصيحة</h3>
      <p class="meta">الإخفاء أأمن من الحذف. المنشور المخفي يمكن إظهاره لاحقاً، أما المحذوف فلا يمكن استرجاعه.</p></div>
  </section>
</main>

<div id="toast"></div>

<script>
'use strict';
var PLAYER_IDS = __PLAYER_IDS__;
var QUALITIES = ['1080p','720p','480p','360p','320p','240p'];
var GENRES = ['أكشن','مغامرة','خيال','دراما','غموض','خيال علمي','فانتازيا','تشويق','إثارة','رومانسي','كوميديا','تاريخي'];
var WEEK_DAYS = ['السبت','الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة'];
var BADGE_CYCLE = ['عضو VIP','ناقد متميز','خبير أنمي','عضو نشط'];
var token = localStorage.getItem('anime_striker_admin_token') || '';
var me = null;
var works = [];
var workFilter = 'all';
var currentWork = null;
var editingWorkId = null;
var wfType = 'anime';
var wfGenres = [];
var seasonFilter = 'all';
var editingEpId = null;
var currentEp = null;
var slotState = {};
var manualServers = [];
var posts = [];
var postFilter = 'all';
var editingPostId = null;
var pfType = 'announcement';
var currentPost = null;
var polls = [];
var pollFilter = 'all';
var editingPollId = null;
var comments = [];
var commentFilter = 'all';
var commentSelected = {};
var members = [];
var memberFilter = 'all';
var memberStatsData = {};
var currentMember = null;
var broadcasts = [];

function $(id){ return document.getElementById(id); }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function enc(s){ return encodeURIComponent(s); }
var toastTimer = null;
function toast(msg, ok){
  var t = $('toast');
  t.textContent = msg;
  t.className = ok ? 'ok' : 'err';
  t.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ t.className = ''; t.style.display = 'none'; }, 4200);
}
function fail(e){ if (e && e.message !== 'unauthorized') toast(e.message || 'حدث خطأ', false); }
function show(view){
  ['loginView','appView'].forEach(function(v){ $(v).classList.toggle('hidden', v !== view); });
  $('mainTabs').classList.toggle('hidden', view !== 'appView');
  $('logoutBtn').classList.toggle('hidden', view !== 'appView');
  $('guideBtn').classList.toggle('hidden', view !== 'appView');
}
function forceLogin(msg){
  token = ''; me = null;
  localStorage.removeItem('anime_striker_admin_token');
  $('who').textContent = '';
  $('liveLine').textContent = '';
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
function emptyHtml(title, hint){
  return '<div class="empty"><div class="t">' + esc(title) + '</div>' + esc(hint || '') + '</div>';
}
function pillsHtml(el, items, active){
  el.innerHTML = items.map(function(it){
    return '<button data-pill="' + esc(it.id) + '"' + (it.id === active ? ' class="active"' : '') + '>' +
      esc(it.label) + (it.count != null ? ' (' + it.count + ')' : '') + '</button>';
  }).join('');
}
function debounce(fn, ms){
  var t = null;
  return function(){ clearTimeout(t); var a = arguments; t = setTimeout(function(){ fn.apply(null, a); }, ms); };
}

/* ===== التنقل بين الأقسام ===== */
var loadedTabs = {};
function showTab(tab){
  document.querySelectorAll('#mainTabs button').forEach(function(b){
    b.classList.toggle('active', b.getAttribute('data-tab') === tab);
  });
  document.querySelectorAll('.tabpage').forEach(function(p){
    p.classList.toggle('hidden', p.id !== 'tab-' + tab);
  });
  window.scrollTo(0, 0);
  if (tab === 'overview') loadOverview();
  else if (tab === 'content' && !loadedTabs.content) { loadedTabs.content = true; loadWorks(); }
  else if (tab === 'community' && !loadedTabs.community) { loadedTabs.community = true; loadPosts(); }
  else if (tab === 'members' && !loadedTabs.members) { loadedTabs.members = true; loadMembers(); }
  else if (tab === 'notifications') { fillWorkSelect($('nfWork'), 'إشعار عام (بدون ربط)'); loadBroadcasts(); }
}
$('mainTabs').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-tab]');
  if (b) showTab(b.getAttribute('data-tab'));
});
$('guideBtn').addEventListener('click', function(){ showTab('guide'); });
function showContentSub(sub){
  document.querySelectorAll('#contentSubtabs button').forEach(function(b){
    b.classList.toggle('active', b.getAttribute('data-sub') === sub);
  });
  $('content-catalog').classList.toggle('hidden', sub !== 'catalog');
  $('content-schedule').classList.toggle('hidden', sub !== 'schedule');
  if (sub === 'schedule') loadSchedule();
}
$('contentSubtabs').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-sub]');
  if (b) showContentSub(b.getAttribute('data-sub'));
});
function showCommunitySub(sub){
  document.querySelectorAll('#communitySubtabs button').forEach(function(b){
    b.classList.toggle('active', b.getAttribute('data-sub') === sub);
  });
  ['posts','polls','comments','reports','settings'].forEach(function(s){
    $('community-' + s).classList.toggle('hidden', s !== sub);
  });
  if (sub === 'posts') loadPosts();
  else if (sub === 'polls') loadPolls();
  else if (sub === 'comments') loadComments();
  else if (sub === 'reports') loadReports();
  else if (sub === 'settings') loadCommunitySettings();
}
$('communitySubtabs').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-sub]');
  if (b) showCommunitySub(b.getAttribute('data-sub'));
});
function showSection(id){
  ['worksView','workFormView','episodesView','epFormView','serversView'].forEach(function(s){
    $(s).classList.toggle('hidden', s !== id);
  });
  window.scrollTo(0, 0);
}
function fillWorkSelect(sel, emptyLabel){
  var cur = sel.value;
  var opts = '<option value="">' + esc(emptyLabel) + '</option>' + works.map(function(w){
    return '<option value="' + esc(w.id) + '">' + esc(w.titleAr) + '</option>';
  }).join('');
  sel.innerHTML = opts;
  sel.value = cur || '';
  if (sel.value !== cur) sel.value = '';
}
function ensureWorks(){
  if (works.length) return Promise.resolve(works);
  return api('GET', '/api/admin/works').then(function(data){
    works = data.items || [];
    return works;
  });
}

/* ===== نظرة عامة ===== */
function loadOverview(){
  return api('GET', '/api/admin/overview').then(function(d){
    $('ovGreeting').textContent = 'مرحباً ' + ((me && me.displayName) || 'أدمن');
    $('liveLine').innerHTML = '<span class="dot"></span>' + d.onlineUsersCount +
      ' متصل الآن • ' + d.usersCount + ' عضو';
    var stats = [
      { v: d.onlineUsersCount, t: 'متصل الآن', h: 'دخل اليوم ' + d.recentVisitorsCount, tab: 'members' },
      { v: d.usersCount, t: 'الأعضاء', h: 'حساب مسجّل', tab: 'members' },
      { v: d.worksCount, t: 'الأعمال', h: d.totalEpisodes + ' حلقة', tab: 'content' },
      { v: d.postsCount, t: 'المجتمع', h: 'منشور • ' + d.pollsCount + ' تصويت', tab: 'community' },
      { v: d.animeCount, t: 'أنمي', h: d.seriesCount + ' مسلسل • ' + d.moviesCount + ' فيلم', tab: 'content' },
      { v: d.totalServers, t: 'السيرفرات', h: d.totalComments + ' تعليق', tab: 'content' }
    ];
    $('ovStats').innerHTML = stats.map(function(s){
      return '<div class="stat" data-goto="' + s.tab + '"><div class="v">' + s.v + '</div>' +
        '<div class="t">' + esc(s.t) + '</div><div class="h">' + esc(s.h) + '</div></div>';
    }).join('');
    var attn = [];
    if (d.bannedUsersCount) attn.push({ n: d.bannedUsersCount, t: 'عضو محظور',
      h: 'راجع الحسابات المحظورة وفك الحظر عند الحاجة', tab: 'members' });
    if (d.hiddenPostsCount) attn.push({ n: d.hiddenPostsCount, t: 'منشور مخفي',
      h: 'منشورات لا يراها الأعضاء حالياً', tab: 'community', sub: 'posts' });
    if (d.pausedPollsCount) attn.push({ n: d.pausedPollsCount, t: 'تصويت متوقف',
      h: 'فعّلها أو احذفها إذا انتهت', tab: 'community', sub: 'polls' });
    if (d.upcomingWorksCount) attn.push({ n: d.upcomingWorksCount, t: 'عمل بحالة «قريباً»',
      h: 'تأكد من نقلها للكتالوج عند صدورها', tab: 'content' });
    if (d.openReportsCount) attn.push({ n: d.openReportsCount, t: 'بلاغ مفتوح',
      h: 'بلاغات بانتظار المراجعة', tab: 'community', sub: 'reports' });
    if (d.maintenanceMode) attn.push({ n: '', t: 'وضع الصيانة مفعّل',
      h: 'التطبيق في وضع الصيانة حالياً', tab: 'overview' });
    $('ovAttnCount').textContent = attn.length ? String(attn.length) : '';
    $('ovAttn').innerHTML = attn.length ? attn.map(function(a, i){
      return '<div class="card attn" data-attn="' + i + '"><strong>' +
        (a.n === '' ? '' : a.n + ' ') + esc(a.t) + '</strong>' +
        '<div class="meta">' + esc(a.h) + '</div></div>';
    }).join('') : '<div class="card"><p class="meta">كل شيء على ما يرام، لا توجد عناصر تحتاج مراجعة.</p></div>';
    $('ovAttn').querySelectorAll('[data-attn]').forEach(function(el){
      el.addEventListener('click', function(){
        var a = attn[Number(el.getAttribute('data-attn'))];
        showTab(a.tab);
        if (a.sub) showCommunitySub(a.sub);
      });
    });
    var latest = d.latestComments || [];
    $('ovComments').innerHTML = latest.length ? latest.map(function(c){
      return '<div style="padding:8px 0;border-bottom:1px solid var(--border)">' +
        '<span class="' + (c.isAdmin ? 'goldname' : '') + '">' + esc(c.authorName || '') + '</span> ' +
        '<span class="meta">' + esc(c.timeAgo || '') + '</span>' +
        '<div>' + esc(c.text || '') + '</div></div>';
    }).join('') : '<p class="meta">لا توجد تعليقات بعد</p>';
  }).catch(fail);
}
$('ovStats').addEventListener('click', function(ev){
  var el = ev.target.closest('[data-goto]');
  if (el) showTab(el.getAttribute('data-goto'));
});
$('qaWork').addEventListener('click', function(){
  showTab('content'); showContentSub('catalog'); openWorkForm(null);
});
$('qaPost').addEventListener('click', function(){
  showTab('community'); showCommunitySub('posts'); openPostForm(null);
});
$('qaPoll').addEventListener('click', function(){
  showTab('community'); showCommunitySub('polls'); openPollForm(null);
});
$('qaNotif').addEventListener('click', function(){ showTab('notifications'); });
$('ovAllComments').addEventListener('click', function(){
  showTab('community'); showCommunitySub('comments');
});
</script>
<script>
/* ===== المحتوى: الأعمال ===== */
function workCounts(){
  return {
    all: works.length,
    anime: works.filter(function(w){ return w.type === 'anime'; }).length,
    series: works.filter(function(w){ return w.type === 'series'; }).length,
    movie: works.filter(function(w){ return w.type === 'movie'; }).length,
    featured: works.filter(function(w){ return w.isFeatured; }).length,
    upcoming: works.filter(function(w){ return w.isUpcoming; }).length
  };
}
function renderWorkFilters(){
  var c = workCounts();
  pillsHtml($('workFilters'), [
    { id: 'all', label: 'الكل', count: c.all },
    { id: 'anime', label: 'أنمي', count: c.anime },
    { id: 'series', label: 'مسلسلات', count: c.series },
    { id: 'movie', label: 'أفلام', count: c.movie },
    { id: 'featured', label: 'البانر الرئيسي', count: c.featured },
    { id: 'upcoming', label: 'قريباً', count: c.upcoming }
  ], workFilter);
}
$('workFilters').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-pill]');
  if (!b) return;
  workFilter = b.getAttribute('data-pill');
  renderWorkFilters();
  renderWorks();
});
function loadWorks(){
  return api('GET', '/api/admin/works').then(function(data){
    works = data.items || [];
    renderWorkFilters();
    renderWorks();
  }).catch(fail);
}
function filteredWorks(){
  var q = $('workSearch').value.trim().toLowerCase();
  return works.filter(function(w){
    if (workFilter === 'anime' && w.type !== 'anime') return false;
    if (workFilter === 'series' && w.type !== 'series') return false;
    if (workFilter === 'movie' && w.type !== 'movie') return false;
    if (workFilter === 'featured' && !w.isFeatured) return false;
    if (workFilter === 'upcoming' && !w.isUpcoming) return false;
    if (q && String(w.titleAr || '').toLowerCase().indexOf(q) < 0 &&
        String(w.titleEn || '').toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
}
function renderWorks(){
  var list = filteredWorks();
  $('worksEmpty').classList.toggle('hidden', list.length > 0);
  $('worksGrid').innerHTML = list.map(function(w){
    var status = w.isUpcoming ? 'قادم' : (w.isOngoing ? 'مستمر' : 'مكتمل');
    return '<div class="card work" style="' + (w.isFeatured ? 'border-color:var(--gold)' : '') + '">' +
      (w.posterUrl ? '<img src="' + esc(w.posterUrl) + '" alt="">' : '<img alt="">') +
      '<div style="flex:1;min-width:0">' +
      '<h3>' + esc(w.titleAr || w.titleEn || '') + '</h3>' +
      '<div class="meta">' + (w.titleEn && w.titleEn !== w.titleAr ? esc(w.titleEn) + '<br>' : '') +
      typeLabel(w.type) + ' • ' + esc(w.year || '') + ' • ★ ' + esc(w.rating || 0) + ' • ' + status + '</div>' +
      '<div style="margin:6px 0">' +
      '<span class="badge">' + (w.seasonsCount || 0) + ' موسم</span>' +
      '<span class="badge">' + (w.episodesCount || 0) + ' حلقة</span>' +
      '<span class="badge">' + (w.serversCount || 0) + ' سيرفر</span>' +
      (w.isFeatured ? '<span class="badge gold">بانر</span>' : '') +
      (w.isUpcoming ? '<span class="badge purple">قريباً</span>' : '') +
      (w.isDubbed ? '<span class="badge info">مدبلج</span>' : '') +
      '</div>' +
      '<div class="row" style="margin-top:8px">' +
      '<button class="small primary" data-act="eps" data-id="' + esc(w.id) + '">المواسم والحلقات</button>' +
      '<button class="small infobtn" data-act="edit" data-id="' + esc(w.id) + '">تعديل البيانات</button>' +
      '</div>' +
      '<div class="row" style="margin-top:6px">' +
      '<button class="small" data-act="featured" data-id="' + esc(w.id) + '">' +
        (w.isFeatured ? 'إزالة من البانر الرئيسي' : 'إضافة إلى البانر الرئيسي') + '</button>' +
      '<button class="small" data-act="upcoming" data-id="' + esc(w.id) + '">' +
        (w.isUpcoming ? 'إلغاء حالة «قريباً»' : 'تعيين كـ «قريباً»') + '</button>' +
      '</div>' +
      '<div class="row" style="margin-top:6px">' +
      '<button class="small" data-act="ongoing" data-id="' + esc(w.id) + '">' +
        (w.isOngoing ? 'تعيين كمكتمل' : 'تعيين كمستمر') + '</button>' +
      '<button class="small" data-act="dubbed" data-id="' + esc(w.id) + '">' +
        (w.isDubbed ? 'إلغاء المدبلج' : 'تعيين كمدبلج') + '</button>' +
      '<button class="small danger" data-act="del" data-id="' + esc(w.id) + '">حذف العمل</button>' +
      '</div></div></div>';
  }).join('');
}
function quickToggle(w, field, labelOn, labelOff){
  api('PATCH', '/api/admin/works/' + enc(w.id) + '/' + field, {}).then(function(data){
    var key = { featured: 'isFeatured', upcoming: 'isUpcoming', ongoing: 'isOngoing', dubbed: 'isDubbed' }[field];
    w[key] = data[key];
    if (field === 'upcoming') w.comingSoonLabelAr = data.comingSoonLabelAr;
    toast(w[key] ? labelOn : labelOff, true);
    renderWorkFilters();
    renderWorks();
  }).catch(fail);
}
$('worksGrid').addEventListener('click', function(ev){
  var btn = ev.target.closest('button[data-act]');
  if (!btn) return;
  var id = btn.getAttribute('data-id');
  var act = btn.getAttribute('data-act');
  var w = works.filter(function(x){ return x.id === id; })[0];
  if (!w) return;
  if (act === 'eps') openWork(id);
  else if (act === 'edit') openWorkForm(w);
  else if (act === 'featured') quickToggle(w, 'featured',
    'أُضيف «' + w.titleAr + '» إلى البانر الرئيسي.', 'تمت إزالة «' + w.titleAr + '» من البانر.');
  else if (act === 'upcoming') quickToggle(w, 'upcoming',
    'عُيّن «' + w.titleAr + '» كقريباً.', 'أُلغيت حالة «قريباً» عن «' + w.titleAr + '».');
  else if (act === 'ongoing') quickToggle(w, 'ongoing',
    'عُيّن «' + w.titleAr + '» كمستمر.', 'عُيّن «' + w.titleAr + '» كمكتمل.');
  else if (act === 'dubbed') quickToggle(w, 'dubbed',
    'عُيّن «' + w.titleAr + '» كمدبلج.', 'أُلغي وسم المدبلج عن «' + w.titleAr + '».');
  else if (act === 'del') {
    if (!confirm('حذف «' + w.titleAr + '»؟\\nسيُحذف العمل مع كل مواسمه وحلقاته وسيرفراته (' +
        (w.episodesCount || 0) + ' حلقة) ولا يمكن التراجع عن الحذف.')) return;
    api('DELETE', '/api/admin/works/' + enc(id)).then(function(){
      toast('تم حذف «' + w.titleAr + '» من الكتالوج.', true);
      loadWorks();
    }).catch(fail);
  }
});
$('workSearch').addEventListener('input', debounce(renderWorks, 200));

function renderGenreChips(){
  $('wfGenreChips').innerHTML = GENRES.map(function(g){
    return '<button data-genre="' + esc(g) + '"' +
      (wfGenres.indexOf(g) >= 0 ? ' class="active"' : '') + '>' + esc(g) + '</button>';
  }).join('');
}
$('wfGenreChips').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-genre]');
  if (!b) return;
  var g = b.getAttribute('data-genre');
  var i = wfGenres.indexOf(g);
  if (i >= 0) wfGenres.splice(i, 1); else wfGenres.push(g);
  renderGenreChips();
});
function renderTypeChips(){
  $('wfTypeChips').querySelectorAll('button').forEach(function(b){
    b.classList.toggle('active', b.getAttribute('data-type') === wfType);
  });
}
$('wfTypeChips').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-type]');
  if (!b) return;
  wfType = b.getAttribute('data-type');
  renderTypeChips();
});
$('wfUpcoming').addEventListener('change', function(){
  $('wfComingWrap').classList.toggle('hidden', !$('wfUpcoming').checked);
});
function openWorkForm(w){
  editingWorkId = w ? w.id : null;
  $('workFormTitle').textContent = w ? 'تعديل العمل والقصة' : 'إضافة عمل جديد كامل';
  $('workSaveBtn').textContent = w ? 'حفظ التعديلات فوراً' : 'نشر العمل في التطبيق';
  $('wfTitle').value = w ? (w.titleAr || w.titleEn || '') : '';
  $('wfOverview').value = w ? (w.overviewAr || '') : '';
  wfType = w ? (w.type || 'anime') : 'anime';
  renderTypeChips();
  $('wfYear').value = w ? (w.year || '') : new Date().getFullYear();
  $('wfRating').value = w ? (w.rating || 0) : 0;
  $('wfPoster').value = w ? (w.posterUrl || '') : '';
  $('wfBanner').value = w ? (w.bannerUrl || '') : '';
  wfGenres = w && w.genres && w.genres.length ? w.genres.slice() : ['أكشن', 'مغامرة'];
  renderGenreChips();
  $('wfDay').innerHTML = '<option value="">بدون يوم محدد</option>' + WEEK_DAYS.map(function(d){
    return '<option value="' + esc(d) + '">' + esc(d) + '</option>';
  }).join('');
  $('wfDay').value = w ? (w.releaseDayAr || '') : '';
  $('wfTime').value = w ? (w.releaseTimeAr || '') : '21:00';
  $('wfFeatured').checked = w ? Boolean(w.isFeatured) : false;
  $('wfOngoing').checked = w ? Boolean(w.isOngoing) : true;
  $('wfDubbed').checked = w ? Boolean(w.isDubbed) : false;
  $('wfUpcoming').checked = w ? Boolean(w.isUpcoming) : false;
  $('wfComingSoon').value = w ? (w.comingSoonLabelAr || 'قريباً 2027') : 'قريباً 2027';
  $('wfComingWrap').classList.toggle('hidden', !$('wfUpcoming').checked);
  showSection('workFormView');
}
$('newWorkBtn').addEventListener('click', function(){ openWorkForm(null); });
$('workCancelBtn').addEventListener('click', function(){ showSection('worksView'); });
$('workSaveBtn').addEventListener('click', function(){
  var title = $('wfTitle').value.trim();
  if (!title) { toast('اسم العمل مطلوب', false); return; }
  var rating = Number($('wfRating').value) || 0;
  rating = Math.max(0, Math.min(10, rating));
  var day = $('wfDay').value || null;
  var body = {
    title: title,
    titleAr: title,
    titleEn: title,
    overviewAr: $('wfOverview').value.trim() || 'عمل مضاف من لوحة تحكم الإدارة.',
    type: wfType,
    year: Number($('wfYear').value) || new Date().getFullYear(),
    rating: rating,
    posterUrl: $('wfPoster').value.trim(),
    bannerUrl: $('wfBanner').value.trim() || $('wfPoster').value.trim(),
    genres: wfGenres.length ? wfGenres.slice() : ['أكشن'],
    releaseDayAr: day,
    releaseTimeAr: day ? ($('wfTime').value.trim() || null) : null,
    isFeatured: $('wfFeatured').checked,
    isOngoing: $('wfOngoing').checked,
    isDubbed: $('wfDubbed').checked,
    isUpcoming: $('wfUpcoming').checked,
    comingSoonLabelAr: $('wfUpcoming').checked
      ? ($('wfComingSoon').value.trim() || 'قريباً 2027') : null
  };
  var req = editingWorkId
    ? api('PUT', '/api/admin/works/' + enc(editingWorkId), body)
    : api('POST', '/api/admin/works', body);
  req.then(function(){
    toast(editingWorkId ? 'تم حفظ تعديلات «' + titleAr + '» بنجاح.'
                        : 'تم نشر «' + titleAr + '» في التطبيق بنجاح.', true);
    showSection('worksView');
    loadWorks();
  }).catch(fail);
});

/* ===== الحلقات والمواسم ===== */
function openWork(id){
  return api('GET', '/api/admin/works/' + enc(id)).then(function(data){
    currentWork = data.work;
    seasonFilter = 'all';
    renderEpisodes();
    showSection('episodesView');
  }).catch(fail);
}
function seasonLabel(eps, s){
  var named = eps.filter(function(e){ return Number(e.seasonNumber || 1) === s && e.seasonName && String(e.seasonName).trim(); })[0];
  return named ? String(named.seasonName).trim() : ('الموسم ' + s);
}
function sortedEpisodes(){
  return (currentWork.episodes || []).slice().sort(function(a, b){
    return (Number(a.seasonNumber || 1) - Number(b.seasonNumber || 1)) ||
           (Number(a.number || 0) - Number(b.number || 0));
  });
}
function renderEpisodes(){
  var eps = sortedEpisodes();
  var seasons = [];
  eps.forEach(function(ep){
    var s = Number(ep.seasonNumber || 1);
    if (seasons.indexOf(s) < 0) seasons.push(s);
  });
  seasons.sort(function(a, b){ return a - b; });
  $('episodesTitle').textContent = 'المواسم والحلقات والسيرفرات';
  $('episodesSub').textContent = currentWork.titleAr + ' • ' + seasons.length +
    ' موسم • ' + eps.length + ' حلقة';
  var items = [{ id: 'all', label: 'كل المواسم', count: eps.length }].concat(seasons.map(function(s){
    return { id: String(s), label: seasonLabel(eps, s),
      count: eps.filter(function(e){ return Number(e.seasonNumber || 1) === s; }).length };
  }));
  pillsHtml($('seasonPills'), items, seasonFilter);
  var list = seasonFilter === 'all' ? eps
    : eps.filter(function(e){ return String(Number(e.seasonNumber || 1)) === seasonFilter; });
  if (!list.length) {
    $('episodesList').innerHTML = emptyHtml('لا توجد حلقات بعد.',
      'اضغط «+ حلقة / موسم» للإضافة.');
    return;
  }
  var html = '';
  var lastSeason = null;
  list.forEach(function(ep){
    var season = Number(ep.seasonNumber || 1);
    if (seasonFilter === 'all' && season !== lastSeason) {
      html += '<div class="row" style="margin:14px 0 8px"><h2 style="flex:1;margin:0">' +
        esc(seasonLabel(eps, season)) + '</h2>' +
        '<button class="small fixed" data-seasonact="renumber" data-season="' + season + '">إعادة ترقيم الموسم</button>' +
        '<button class="small danger fixed" data-seasonact="delete" data-season="' + season + '">حذف الموسم</button></div>';
      lastSeason = season;
    }
    var srvCount = (ep.servers || []).length;
    html += '<div class="ep"><div class="num">' + esc(seasonLabel(eps, season)) + ' / ح' + esc(ep.number) + '</div>' +
      '<div style="flex:1;min-width:0"><div>' + esc(ep.titleAr || ('الحلقة ' + ep.number)) +
      (ep.isNew ? ' <span class="badge on">جديد</span>' : '') + '</div>' +
      '<div class="meta">' + esc(ep.durationMin || 24) + ' دقيقة • ' + srvCount + ' سيرفر</div></div>' +
      '<button class="small primary" data-epact="servers" data-id="' + esc(ep.id) + '">السيرفرات والخانات</button>' +
      '<button class="small infobtn" data-epact="edit" data-id="' + esc(ep.id) + '">تعديل الحلقة</button>' +
      '<button class="small danger" data-epact="del" data-id="' + esc(ep.id) + '">حذف الحلقة</button></div>';
  });
  $('episodesList').innerHTML = html;
}
$('seasonPills').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-pill]');
  if (!b) return;
  seasonFilter = b.getAttribute('data-pill');
  renderEpisodes();
});
$('episodesList').addEventListener('click', function(ev){
  var sBtn = ev.target.closest('button[data-seasonact]');
  if (sBtn) {
    var season = Number(sBtn.getAttribute('data-season'));
    if (sBtn.getAttribute('data-seasonact') === 'delete') {
      if (!confirm('حذف الموسم ' + season + ' بكل حلقاته نهائياً؟')) return;
      api('DELETE', '/api/admin/works/' + enc(currentWork.id) + '/seasons/' + season)
        .then(function(d){
          toast('حُذف الموسم (' + d.removed + ' حلقة).', true);
          openWork(currentWork.id);
        }).catch(fail);
    } else {
      var next = prompt('رقم الموسم الجديد للموسم ' + season + ':', String(season));
      if (next == null) return;
      var num = Number(next);
      if (!num || num < 1) { toast('رقم الموسم الجديد غير صالح', false); return; }
      api('PATCH', '/api/admin/works/' + enc(currentWork.id) + '/seasons/' + season,
        { newSeasonNumber: num }).then(function(d){
          toast('أُعيد ترقيم ' + d.updated + ' حلقة إلى الموسم ' + num + '.', true);
          openWork(currentWork.id);
        }).catch(fail);
    }
    return;
  }
  var btn = ev.target.closest('button[data-epact]');
  if (!btn) return;
  var id = btn.getAttribute('data-id');
  var ep = (currentWork.episodes || []).filter(function(e){ return e.id === id; })[0];
  if (!ep) return;
  var act = btn.getAttribute('data-epact');
  if (act === 'servers') openServers(ep);
  else if (act === 'edit') openEpForm(ep);
  else if (act === 'del') {
    if (!confirm('حذف الحلقة؟\\nستُحذف هذه الحلقة مع سيرفراتها نهائياً.')) return;
    api('DELETE', '/api/admin/works/' + enc(currentWork.id) + '/episodes/' + enc(id))
      .then(function(){
        toast('حُذفت الحلقة.', true);
        openWork(currentWork.id);
      }).catch(fail);
  }
});
$('backWorksBtn').addEventListener('click', function(){ showSection('worksView'); loadWorks(); });

function openEpForm(ep){
  editingEpId = ep ? ep.id : null;
  var eps = currentWork.episodes || [];
  var season = ep ? Number(ep.seasonNumber || 1)
    : (seasonFilter !== 'all' ? Number(seasonFilter) : 1);
  var nextNumber = eps.filter(function(e){ return Number(e.seasonNumber || 1) === season; })
    .reduce(function(m, e){ return Math.max(m, Number(e.number || 0)); }, 0) + 1;
  $('epFormTitle').textContent = ep ? 'تعديل الحلقة والسيرفرات' : 'إضافة حلقة / موسم جديد';
  $('epSaveBtn').textContent = ep ? 'حفظ تعديلات الحلقة' : 'إضافة الحلقة فوراً';
  $('efSeason').value = season;
  $('efSeasonName').value = ep ? (ep.seasonName || '') : seasonLabel(eps, season) === ('الموسم ' + season) ? '' : seasonLabel(eps, season);
  $('efNumber').value = ep ? ep.number : nextNumber;
  $('efDuration').value = ep ? (ep.durationMin || 24) : 24;
  $('efTitle').value = ep ? (ep.titleAr || '') : '';
  $('efThumb').value = ep ? (ep.thumbnailUrl || '') : '';
  $('efIntroStart').value = ep && ep.introStartSec != null ? ep.introStartSec : 0;
  $('efIntroEnd').value = ep && ep.introEndSec != null ? ep.introEndSec : 85;
  $('efIsNew').checked = ep ? Boolean(ep.isNew) : true;
  $('efNotifyWrap').classList.toggle('hidden', Boolean(ep));
  $('efNotify').checked = false;
  showSection('epFormView');
}
$('newEpBtn').addEventListener('click', function(){ openEpForm(null); });
$('epCancelBtn').addEventListener('click', function(){ showSection('episodesView'); });
$('epSaveBtn').addEventListener('click', function(){
  var num = Number($('efNumber').value) || 1;
  var body = {
    seasonNumber: Number($('efSeason').value) || 1,
    seasonName: $('efSeasonName').value.trim(),
    number: num,
    durationMin: Number($('efDuration').value) || 24,
    titleAr: $('efTitle').value.trim() || ('الحلقة ' + num),
    thumbnailUrl: $('efThumb').value.trim(),
    introStartSec: Number($('efIntroStart').value) || 0,
    introEndSec: Number($('efIntroEnd').value) || 85,
    isNew: $('efIsNew').checked
  };
  var base = '/api/admin/works/' + enc(currentWork.id) + '/episodes';
  var req;
  if (editingEpId) {
    req = api('PUT', base + '/' + enc(editingEpId), body);
  } else {
    body.notifyUsers = $('efNotify').checked;
    req = api('POST', base, body);
  }
  req.then(function(){
    toast('حُفظت الحلقة', true);
    openWork(currentWork.id);
  }).catch(fail);
});

/* ===== جدول البث ===== */
function loadSchedule(){
  return api('GET', '/api/admin/schedule').then(function(d){
    var total = 0;
    $('scheduleDays').innerHTML = (d.days || WEEK_DAYS).map(function(day){
      var list = (d.schedule && d.schedule[day]) || [];
      total += list.length;
      return '<div class="card daycard"><h3>' + esc(day) + ' <span class="badge">' +
        list.length + '</span></h3>' +
        (list.length ? list.map(function(w){
          return '<div class="ep clickable" data-schedwork="' + esc(w.id) + '">' +
            '<span class="timebadge">' + esc(w.releaseTimeAr || '--:--') + '</span>' +
            '<div style="flex:1">' + esc(w.titleAr) +
            '<div class="meta">' + typeLabel(w.type) + ' • ' + (w.episodesCount || 0) + ' حلقة</div></div>' +
            '<button class="small infobtn" data-schededit="' + esc(w.id) + '">تعديل الموعد</button></div>';
        }).join('') : '<p class="meta">لا توجد أعمال في هذا اليوم</p>') + '</div>';
    }).join('');
    $('scheduleCount').textContent = '(' + total + ' عمل مجدول)';
    var un = d.unscheduled || [];
    $('scheduleUnscheduled').innerHTML = un.length ? un.map(function(w){
      return '<div class="ep"><span class="timebadge">--:--</span>' +
        '<div style="flex:1">' + esc(w.titleAr) + '</div>' +
        '<button class="small infobtn" data-schededit="' + esc(w.id) + '">تحديد موعد</button></div>';
    }).join('') : '<p class="meta">كل الأعمال مجدولة.</p>';
    if (!total && !un.length) {
      $('scheduleDays').innerHTML = emptyHtml('لا توجد أعمال في الجدول',
        'افتح أي عمل من تبويب «الأعمال والحلقات» وحدّد يوم ووقت الصدور ليظهر هنا.');
    }
  }).catch(fail);
}
function scheduleEdit(id){
  ensureWorks().then(function(){
    var w = works.filter(function(x){ return x.id === id; })[0];
    if (!w) { toast('العمل غير موجود في القائمة، حدّث الصفحة', false); return; }
    showContentSub('catalog');
    openWorkForm(w);
  }).catch(fail);
}
$('scheduleDays').addEventListener('click', function(ev){
  var b = ev.target.closest('[data-schededit]');
  if (b) { scheduleEdit(b.getAttribute('data-schededit')); return; }
  var row = ev.target.closest('[data-schedwork]');
  if (row) scheduleEdit(row.getAttribute('data-schedwork'));
});
$('scheduleUnscheduled').addEventListener('click', function(ev){
  var b = ev.target.closest('[data-schededit]');
  if (b) scheduleEdit(b.getAttribute('data-schededit'));
});
</script>
<script>
/* ===== خانات المشغلات الـ113 والسيرفرات اليدوية ===== */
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
  var managed = {};
  PLAYER_IDS.forEach(function(pid){ managed[pid] = true; });
  manualServers = (ep.servers || []).filter(function(s){
    return !s.playerId || !managed[s.playerId];
  }).map(function(s){
    return {
      id: s.id, name: s.name || '', quality: s.quality || '', url: s.url || '',
      playerId: s.playerId || '', downloadUrl: s.downloadUrl || '',
      isWebEmbed: Boolean(s.isWebEmbed), referer: s.referer || ''
    };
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
  $('msName').value = '';
  $('msQuality').value = '';
  $('msUrl').value = '';
  $('msDownload').value = '';
  $('msReferer').value = '';
  $('msEmbed').checked = false;
  renderManualServers();
  renderPlayers('');
  showSection('serversView');
}
function renderManualServers(){
  $('manualTitle').textContent = 'سيرفرات المشاهدة اليدوية (' + manualServers.length + ')';
  $('manualList').innerHTML = manualServers.length ? manualServers.map(function(s, i){
    return '<div class="ep"><div style="flex:1;min-width:0">' +
      '<div>' + esc(s.name || 'سيرفر') + ' • ' + esc(s.quality || '') +
      (s.isWebEmbed ? ' <span class="badge info">Web Embed</span>' : '') + '</div>' +
      '<div class="meta" dir="ltr" style="text-align:right;word-break:break-all">' + esc(s.url) + '</div>' +
      (s.downloadUrl ? '<div class="meta" dir="ltr" style="text-align:right;word-break:break-all">تحميل: ' +
        esc(s.downloadUrl) + '</div>' : '') +
      '</div>' +
      '<button class="small infobtn" data-manualact="edit" data-i="' + i + '">تعديل</button>' +
      '<button class="small danger" data-manualact="del" data-i="' + i + '">حذف</button></div>';
  }).join('') : '<p class="meta">لا سيرفرات يدوية. أضف واحداً بالأسفل عند الحاجة.</p>';
}
$('manualList').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-manualact]');
  if (!b) return;
  var i = Number(b.getAttribute('data-i'));
  var s = manualServers[i];
  if (!s) return;
  if (b.getAttribute('data-manualact') === 'del') {
    if (!confirm('حذف السيرفر اليدوي «' + (s.name || '') + '»؟ سيُحذف نهائياً عند حفظ الخانات.')) return;
    manualServers.splice(i, 1);
    renderManualServers();
    toast('حُذف من القائمة، اضغط «حفظ الخانات» للتثبيت.', true);
  } else {
    $('msName').value = s.name || '';
    $('msQuality').value = s.quality || '';
    $('msUrl').value = s.url || '';
    $('msDownload').value = s.downloadUrl || '';
    $('msReferer').value = s.referer || '';
    $('msEmbed').checked = Boolean(s.isWebEmbed);
    manualServers.splice(i, 1);
    renderManualServers();
    toast('عدّل البيانات ثم اضغط «إضافة السيرفر» ثم «حفظ الخانات».', true);
  }
});
$('msAddBtn').addEventListener('click', function(){
  var url = $('msUrl').value.trim();
  if (!url) { toast('رابط الفيديو مطلوب', false); return; }
  manualServers.push({
    id: 'manual_' + Date.now(),
    name: $('msName').value.trim() || 'سيرفر إضافي',
    quality: $('msQuality').value.trim() || '1080p FHD',
    url: url,
    playerId: '',
    downloadUrl: $('msDownload').value.trim(),
    isWebEmbed: $('msEmbed').checked,
    referer: $('msReferer').value.trim()
  });
  $('msName').value = ''; $('msQuality').value = ''; $('msUrl').value = '';
  $('msDownload').value = ''; $('msReferer').value = ''; $('msEmbed').checked = false;
  renderManualServers();
  toast('أُضيف السيرفر، اضغط «حفظ الخانات» للتثبيت.', true);
});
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
  $('playersList').innerHTML = list.map(function(pid){
    var i = PLAYER_IDS.indexOf(pid);
    var st = slotState[pid];
    var filled = slotFilled(pid);
    return '<details class="player" data-pid="' + esc(pid) + '">' +
      '<summary><span class="meta">' + (i + 1) + '</span> ' + esc(pid) +
      (filled ? ' <span class="badge on">مُعبّأ</span>' : '') + '</summary>' +
      '<div class="body">' +
      '<label>رابط المشاهدة (تضمين)</label>' +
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
$('playerSearch').addEventListener('input', debounce(function(){
  renderPlayers($('playerSearch').value);
}, 200));
$('backEpsBtn').addEventListener('click', function(){ showSection('episodesView'); });
$('serversSaveBtn').addEventListener('click', function(){
  var playerUrls = {};
  var downloadUrls = {};
  var servers = manualServers.map(function(s){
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
  var path = '/api/admin/works/' + enc(currentWork.id) +
             '/episodes/' + enc(currentEp.id);
  api('PUT', path, { playerUrls: playerUrls, downloadUrls: downloadUrls, servers: servers })
    .then(function(data){
      currentEp = data.episode || currentEp;
      var idx = (currentWork.episodes || []).findIndex(function(e){ return e.id === currentEp.id; });
      if (idx >= 0) currentWork.episodes[idx] = currentEp;
      toast('حُفظت الخانات والسيرفرات', true);
      openServers(currentEp);
    }).catch(fail);
});
</script>
<script>
/* ===== المجتمع: المنشورات ===== */
var POST_TYPE_LABELS = { announcement: 'إعلان رسمي', discussion: 'نقاش', review: 'مراجعة', theory: 'نظرية' };
function renderPostFilters(){
  pillsHtml($('postFilters'), [
    { id: 'all', label: 'الكل', count: posts.length },
    { id: 'pinned', label: 'مثبّتة', count: posts.filter(function(p){ return p.isPinned; }).length },
    { id: 'hidden', label: 'مخفية', count: posts.filter(function(p){ return p.isHidden; }).length },
    { id: 'spoiler', label: 'حرق أحداث', count: posts.filter(function(p){ return p.isSpoiler; }).length }
  ], postFilter);
}
$('postFilters').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-pill]');
  if (!b) return;
  postFilter = b.getAttribute('data-pill');
  renderPostFilters();
  renderPosts();
});
function loadPosts(){
  return api('GET', '/api/admin/community/posts').then(function(d){
    posts = d.posts || [];
    renderPostFilters();
    renderPosts();
  }).catch(fail);
}
function renderPosts(){
  var q = $('postSearch').value.trim().toLowerCase();
  var list = posts.filter(function(p){
    if (postFilter === 'pinned' && !p.isPinned) return false;
    if (postFilter === 'hidden' && !p.isHidden) return false;
    if (postFilter === 'spoiler' && !p.isSpoiler) return false;
    if (q && (String(p.title || '') + ' ' + String(p.body || '') + ' ' +
        String(p.authorName || '')).toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
  if (!list.length) {
    $('postsList').innerHTML = posts.length
      ? emptyHtml('لا توجد منشورات مطابقة', 'جرّب تغيير البحث أو الفلتر.')
      : emptyHtml('لا توجد منشورات بعد', 'انشر أول إعلان رسمي بالزر أعلاه.');
    return;
  }
  $('postsList').innerHTML = list.map(function(p){
    return '<div class="card' + (p.isHidden ? ' dim' : '') + '" style="' +
      (p.isPinned ? 'border-color:var(--gold)' : '') + '">' +
      '<div style="margin-bottom:6px">' +
      '<span class="badge info">' + esc(POST_TYPE_LABELS[p.type] || p.type) + '</span>' +
      (p.isPinned ? '<span class="badge gold">مثبّت</span>' : '') +
      (p.isHidden ? '<span class="badge err">مخفي عن الأعضاء</span>' : '') +
      (p.isSpoiler ? '<span class="badge warn">حرق أحداث</span>' : '') +
      (p.ratingScore != null ? '<span class="badge">★ ' + esc(p.ratingScore) + '</span>' : '') +
      '</div>' +
      '<h3 style="margin-bottom:4px">' + esc(p.title) + '</h3>' +
      '<div class="meta">' + esc(p.authorName || '') + ' • ' + esc(p.timeAgo || '') +
      ' • ' + (p.likes || 0) + ' إعجاب • ' + (p.repliesCount || 0) + ' رد</div>' +
      '<p style="margin:8px 0">' + esc(p.body || '') + '</p>' +
      '<div class="row">' +
      '<button class="small" data-postact="pin" data-id="' + esc(p.id) + '">' +
        (p.isPinned ? 'إلغاء التثبيت' : 'تثبيت') + '</button>' +
      '<button class="small" data-postact="hide" data-id="' + esc(p.id) + '">' +
        (p.isHidden ? 'إظهار' : 'إخفاء') + '</button>' +
      '<button class="small warnbtn" data-postact="spoiler" data-id="' + esc(p.id) + '">' +
        (p.isSpoiler ? 'إلغاء وسم الحرق' : 'وسم حرق') + '</button>' +
      '<button class="small okbtn" data-postact="replies" data-id="' + esc(p.id) + '">الردود (' +
        (p.repliesCount || 0) + ')</button>' +
      '<button class="small infobtn" data-postact="edit" data-id="' + esc(p.id) + '">تعديل</button>' +
      '<button class="small danger" data-postact="del" data-id="' + esc(p.id) + '">حذف</button>' +
      '</div></div>';
  }).join('');
}
$('postSearch').addEventListener('input', debounce(renderPosts, 200));
function postToggle(p, action, key, labelOn, labelOff){
  api('PATCH', '/api/admin/community/posts/' + enc(p.id) + '/' + action, {})
    .then(function(d){
      p[key] = d[key];
      toast(p[key] ? labelOn : labelOff, true);
      renderPostFilters();
      renderPosts();
    }).catch(fail);
}
$('postsList').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-postact]');
  if (!b) return;
  var id = b.getAttribute('data-id');
  var p = posts.filter(function(x){ return x.id === id; })[0];
  if (!p) return;
  var act = b.getAttribute('data-postact');
  if (act === 'pin') postToggle(p, 'pin', 'isPinned', 'ثُبّت المنشور.', 'أُلغي تثبيت المنشور.');
  else if (act === 'hide') postToggle(p, 'hide', 'isHidden', 'أُخفي المنشور عن الأعضاء.', 'أُظهر المنشور للأعضاء.');
  else if (act === 'spoiler') postToggle(p, 'spoiler', 'isSpoiler', 'وُسم المنشور كحرق أحداث.', 'أُلغي وسم الحرق.');
  else if (act === 'replies') openReplies(p);
  else if (act === 'edit') openPostForm(p);
  else if (act === 'del') {
    if (!confirm('حذف المنشور؟\\nسيُحذف «' + p.title + '» مع جميع ردوده نهائياً. ' +
        'إن أردت إخفاءه فقط فاستخدم زر «إخفاء» بدلاً من الحذف.')) return;
    api('DELETE', '/api/admin/community/posts/' + enc(id)).then(function(){
      toast('تم حذف المنشور نهائياً.', true);
      loadPosts();
    }).catch(fail);
  }
});
function renderPfType(){
  $('pfTypeChips').querySelectorAll('button').forEach(function(b){
    b.classList.toggle('active', b.getAttribute('data-type') === pfType);
  });
}
$('pfTypeChips').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-type]');
  if (!b) return;
  pfType = b.getAttribute('data-type');
  renderPfType();
});
function openPostForm(p){
  editingPostId = p ? p.id : null;
  $('postFormTitle').textContent = p ? 'تعديل منشور المجتمع' : 'نشر منشور رسمي في المجتمع';
  $('postSaveBtn').textContent = p ? 'حفظ التعديلات' : 'نشر الآن';
  pfType = p ? (p.type || 'announcement') : 'announcement';
  renderPfType();
  $('pfTitle').value = p ? (p.title || '') : '';
  $('pfBody').value = p ? (p.body || '') : '';
  $('pfRating').value = p && p.ratingScore != null ? p.ratingScore : '';
  $('pfTags').value = p && p.tags ? p.tags.join('، ') : '';
  $('pfPinned').checked = p ? Boolean(p.isPinned) : true;
  $('pfSpoiler').checked = p ? Boolean(p.isSpoiler) : false;
  $('pfHidden').checked = p ? Boolean(p.isHidden) : false;
  $('pfHiddenWrap').classList.toggle('hidden', !p);
  ensureWorks().then(function(){
    fillWorkSelect($('pfWork'), 'بدون عمل مرتبط');
    $('pfWork').value = p ? (p.workId || '') : '';
  }).catch(fail);
  $('postsListView').classList.add('hidden');
  $('repliesView').classList.add('hidden');
  $('postFormView').classList.remove('hidden');
  window.scrollTo(0, 0);
}
$('newPostBtn').addEventListener('click', function(){ openPostForm(null); });
$('postCancelBtn').addEventListener('click', function(){
  $('postFormView').classList.add('hidden');
  $('postsListView').classList.remove('hidden');
});
$('postSaveBtn').addEventListener('click', function(){
  var title = $('pfTitle').value.trim();
  var bodyText = $('pfBody').value.trim();
  if (!title || !bodyText) { toast('عنوان المنشور ومحتواه مطلوبان', false); return; }
  var rating = $('pfRating').value === '' ? null : Number($('pfRating').value);
  var body = {
    title: title, body: bodyText, type: pfType,
    workId: $('pfWork').value || null,
    ratingScore: rating,
    isPinned: $('pfPinned').checked,
    isSpoiler: $('pfSpoiler').checked
  };
  var req;
  if (editingPostId) {
    body.isHidden = $('pfHidden').checked;
    if (!body.workId) body.clearWorkId = true;
    req = api('PUT', '/api/admin/community/posts/' + enc(editingPostId), body);
  } else {
    body.authorName = 'إدارة Anime Striker';
    body.tags = $('pfTags').value.split(/[،,]/).map(function(t){ return t.trim(); }).filter(Boolean);
    req = api('POST', '/api/admin/community/posts', body);
  }
  req.then(function(){
    toast(editingPostId ? 'تم تحديث المنشور بنجاح.' : 'تم نشر المنشور الرسمي في المجتمع.', true);
    $('postFormView').classList.add('hidden');
    $('postsListView').classList.remove('hidden');
    loadPosts();
  }).catch(fail);
});

/* الردود */
function openReplies(p){
  currentPost = p;
  $('postsListView').classList.add('hidden');
  $('postFormView').classList.add('hidden');
  $('repliesView').classList.remove('hidden');
  loadReplies();
}
function loadReplies(){
  return api('GET', '/api/admin/community/posts/' + enc(currentPost.id) + '/replies')
    .then(function(d){
      var replies = d.replies || [];
      $('repliesTitle').textContent = 'إدارة الردود (' + replies.length + ') — ' + currentPost.title;
      $('repliesList').innerHTML = replies.length ? replies.map(function(r){
        return '<div class="card" style="' + (r.isAdmin ? 'border-color:var(--gold)' : '') + '">' +
          '<div class="meta"><span class="' + (r.isAdmin ? 'goldname' : '') + '">' +
          esc(r.authorName || r.author || '') + '</span> • ' + esc(r.timeAgo || '') + '</div>' +
          '<p style="margin:6px 0">' + esc(r.text || '') + '</p>' +
          '<button class="small danger" data-replydel="' + esc(r.id) + '">حذف الرد</button></div>';
      }).join('') : '<div class="card">' + emptyHtml('لا توجد ردود على هذا المنشور بعد.', '') + '</div>';
    }).catch(fail);
}
$('repliesList').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-replydel]');
  if (!b) return;
  if (!confirm('حذف هذا الرد نهائياً؟')) return;
  api('DELETE', '/api/admin/community/posts/' + enc(currentPost.id) +
      '/replies/' + enc(b.getAttribute('data-replydel'))).then(function(){
    toast('حُذف الرد.', true);
    loadReplies();
    loadPosts();
  }).catch(fail);
});
$('replySendBtn').addEventListener('click', function(){
  var text = $('replyText').value.trim();
  if (!text) { toast('اكتب نص الرد أولاً', false); return; }
  api('POST', '/api/admin/community/posts/' + enc(currentPost.id) + '/replies', { text: text })
    .then(function(){
      $('replyText').value = '';
      toast('نُشر الرد الرسمي.', true);
      loadReplies();
      loadPosts();
    }).catch(fail);
});
$('backPostsBtn').addEventListener('click', function(){
  $('repliesView').classList.add('hidden');
  $('postsListView').classList.remove('hidden');
  loadPosts();
});

/* ===== التصويتات ===== */
function renderPollFilters(){
  pillsHtml($('pollFilters'), [
    { id: 'all', label: 'الكل', count: polls.length },
    { id: 'active', label: 'نشطة', count: polls.filter(function(p){ return p.isActive; }).length },
    { id: 'inactive', label: 'متوقفة', count: polls.filter(function(p){ return !p.isActive; }).length },
    { id: 'pinned', label: 'مثبّتة', count: polls.filter(function(p){ return p.isPinned; }).length }
  ], pollFilter);
}
$('pollFilters').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-pill]');
  if (!b) return;
  pollFilter = b.getAttribute('data-pill');
  renderPollFilters();
  renderPolls();
});
function loadPolls(){
  return api('GET', '/api/admin/community/polls').then(function(d){
    polls = d.polls || [];
    renderPollFilters();
    renderPolls();
  }).catch(fail);
}
function renderPolls(){
  var list = polls.filter(function(p){
    if (pollFilter === 'active') return p.isActive;
    if (pollFilter === 'inactive') return !p.isActive;
    if (pollFilter === 'pinned') return p.isPinned;
    return true;
  });
  if (!list.length) {
    $('pollsList').innerHTML = emptyHtml('لا توجد تصويتات',
      'أنشئ أول تصويت ليتفاعل معه الأعضاء.');
    return;
  }
  $('pollsList').innerHTML = list.map(function(p){
    var total = p.totalVotes || 0;
    return '<div class="card" style="' + (p.isPinned ? 'border-color:var(--gold)' : '') + '">' +
      '<div style="margin-bottom:6px">' +
      '<span class="badge ' + (p.isActive ? 'on' : 'err') + '">' +
        (p.isActive ? 'نشط الآن' : 'متوقف') + '</span>' +
      (p.isPinned ? '<span class="badge gold">مثبّت</span>' : '') +
      '<span class="meta">' + esc(p.endsIn || '') + ' • ' + total + ' صوت</span></div>' +
      '<h3 style="margin-bottom:10px">' + esc(p.question) + '</h3>' +
      (p.options || []).map(function(o){
        var pct = total ? Math.round(o.votes * 100 / total) : 0;
        return '<div class="row" style="align-items:center">' +
          '<div style="flex:1">' + esc(o.label) + ' <span class="meta">' + o.votes +
          ' (' + pct + '%)</span><div class="bar"><div style="width:' + pct + '%"></div></div></div>' +
          '<button class="small danger fixed" data-pollact="delopt" data-id="' + esc(p.id) +
          '" data-opt="' + esc(o.id) + '">حذف الخيار</button></div>';
      }).join('') +
      '<div class="row" style="margin-top:12px">' +
      '<button class="small" data-pollact="toggle" data-id="' + esc(p.id) + '">' +
        (p.isActive ? 'إيقاف' : 'تفعيل') + '</button>' +
      '<button class="small" data-pollact="pin" data-id="' + esc(p.id) + '">' +
        (p.isPinned ? 'مثبّت' : 'تثبيت') + '</button>' +
      '<button class="small okbtn" data-pollact="addopt" data-id="' + esc(p.id) + '">إضافة خيار</button>' +
      '<button class="small infobtn" data-pollact="edit" data-id="' + esc(p.id) + '">تعديل</button>' +
      '<button class="small warnbtn" data-pollact="reset" data-id="' + esc(p.id) + '">تصفير الأصوات</button>' +
      '<button class="small danger" data-pollact="del" data-id="' + esc(p.id) + '">حذف</button>' +
      '</div></div>';
  }).join('');
}
$('pollsList').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-pollact]');
  if (!b) return;
  var id = b.getAttribute('data-id');
  var p = polls.filter(function(x){ return x.id === id; })[0];
  if (!p) return;
  var act = b.getAttribute('data-pollact');
  var base = '/api/admin/community/polls/' + enc(id);
  if (act === 'toggle') {
    api('PUT', base, { isActive: !p.isActive }).then(function(){
      toast(p.isActive ? 'أُوقف التصويت.' : 'فُعّل التصويت.', true);
      loadPolls();
    }).catch(fail);
  } else if (act === 'pin') {
    api('PATCH', base + '/pin', {}).then(function(d){
      toast(d.isPinned ? 'ثُبّت التصويت.' : 'أُلغي تثبيت التصويت.', true);
      loadPolls();
    }).catch(fail);
  } else if (act === 'addopt') {
    var label = prompt('إضافة خيار جديد للتصويت\\nاكتب اسم الخيار...', '');
    if (label == null || !label.trim()) return;
    api('POST', base + '/options', { label: label.trim() }).then(function(){
      toast('أُضيف الخيار.', true);
      loadPolls();
    }).catch(fail);
  } else if (act === 'delopt') {
    if (!confirm('حذف هذا الخيار مع أصواته؟')) return;
    api('DELETE', base + '/options/' + enc(b.getAttribute('data-opt'))).then(function(){
      toast('حُذف الخيار.', true);
      loadPolls();
    }).catch(fail);
  } else if (act === 'edit') {
    openPollForm(p);
  } else if (act === 'reset') {
    if (!confirm('تصفير الأصوات؟\\nستُمسح كل أصوات «' + p.question + '» (' +
        (p.totalVotes || 0) + ' صوت) ويبدأ العد من الصفر.')) return;
    api('POST', base + '/reset', {}).then(function(){
      toast('تم تصفير أصوات التصويت.', true);
      loadPolls();
    }).catch(fail);
  } else if (act === 'del') {
    if (!confirm('حذف التصويت؟\\nسيُحذف «' + p.question + '» مع كل أصواته نهائياً.')) return;
    api('DELETE', base).then(function(){
      toast('تم حذف التصويت.', true);
      loadPolls();
    }).catch(fail);
  }
});
function pollOptionInputs(values){
  $('plOptions').innerHTML = values.map(function(v, i){
    return '<label>الخيار ' + (i + 1) + (i < 2 ? ' *' : ' (اختياري)') + '</label>' +
      '<input class="pl-opt" value="' + esc(v) + '">';
  }).join('');
}
$('plAddOptionBtn').addEventListener('click', function(){
  var vals = Array.prototype.map.call(document.querySelectorAll('.pl-opt'),
    function(i){ return i.value; });
  vals.push('');
  pollOptionInputs(vals);
});
function openPollForm(p){
  editingPollId = p ? p.id : null;
  $('pollFormTitle').textContent = p ? 'تعديل التصويت' : 'إنشاء تصويت جديد في المجتمع';
  $('pollSaveBtn').textContent = p ? 'حفظ التعديلات' : 'نشر التصويت فوراً';
  $('plQuestion').value = p ? (p.question || '') : '';
  $('plTag').value = 'تصويت الأسبوع';
  $('plEnds').value = p ? (p.endsIn || '') : 'ينتهي خلال 24 ساعة';
  $('plPinned').checked = p ? Boolean(p.isPinned) : true;
  $('plActive').checked = p ? Boolean(p.isActive) : true;
  $('plOptionsWrap').classList.toggle('hidden', Boolean(p));
  if (!p) pollOptionInputs(['', '', '', '']);
  $('pollsListView').classList.add('hidden');
  $('pollFormView').classList.remove('hidden');
  window.scrollTo(0, 0);
}
$('newPollBtn').addEventListener('click', function(){ openPollForm(null); });
$('pollCancelBtn').addEventListener('click', function(){
  $('pollFormView').classList.add('hidden');
  $('pollsListView').classList.remove('hidden');
});
$('pollSaveBtn').addEventListener('click', function(){
  var question = $('plQuestion').value.trim();
  if (!question) { toast('سؤال التصويت مطلوب', false); return; }
  var req;
  if (editingPollId) {
    req = api('PUT', '/api/admin/community/polls/' + enc(editingPollId), {
      question: question,
      endsIn: $('plEnds').value.trim(),
      isPinned: $('plPinned').checked,
      isActive: $('plActive').checked
    });
  } else {
    var options = Array.prototype.map.call(document.querySelectorAll('.pl-opt'),
      function(i){ return i.value.trim(); }).filter(Boolean);
    if (options.length < 2) { toast('خياران على الأقل مطلوبان', false); return; }
    req = api('POST', '/api/admin/community/polls', {
      question: question,
      endsIn: $('plEnds').value.trim() || 'ينتهي خلال 24 ساعة',
      options: options,
      isPinned: $('plPinned').checked,
      isActive: $('plActive').checked
    });
  }
  req.then(function(){
    toast(editingPollId ? 'حُفظت تعديلات التصويت.' : 'تم نشر التصويت الجديد في المجتمع.', true);
    $('pollFormView').classList.add('hidden');
    $('pollsListView').classList.remove('hidden');
    loadPolls();
  }).catch(fail);
});

/* ===== التعليقات ===== */
function renderCommentFilters(){
  pillsHtml($('commentFilters'), [
    { id: 'all', label: 'الكل', count: comments.length },
    { id: 'spoiler', label: 'حرق أحداث', count: comments.filter(function(c){ return c.isSpoiler; }).length },
    { id: 'admin', label: 'من الإدارة', count: comments.filter(function(c){ return c.isAdmin; }).length }
  ], commentFilter);
}
$('commentFilters').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-pill]');
  if (!b) return;
  commentFilter = b.getAttribute('data-pill');
  renderCommentFilters();
  renderComments();
});
function loadComments(){
  var q = $('commentSearch').value.trim();
  var path = '/api/admin/comments?filter=' + commentFilter +
    (q ? '&q=' + enc(q) : '');
  return api('GET', path).then(function(d){
    comments = d.comments || [];
    if (commentFilter === 'all' && !q) renderCommentFilters();
    renderComments();
  }).catch(fail);
}
function workTitleById(id){
  var w = works.filter(function(x){ return x.id === id; })[0];
  return w ? w.titleAr : id;
}
function renderComments(){
  var selCount = Object.keys(commentSelected).length;
  $('commentSelInfo').textContent = selCount ? ('محدد: ' + selCount + ' تعليق') : '';
  $('commentBulkBtn').classList.toggle('hidden', selCount === 0);
  if (!comments.length) {
    $('commentsList').innerHTML = emptyHtml('لا توجد تعليقات مطابقة',
      'جرّب تغيير البحث أو الفلتر.');
    return;
  }
  $('commentsList').innerHTML = comments.map(function(c){
    var key = c.workKey + '|' + c.id;
    return '<div class="card">' +
      '<div class="row" style="align-items:flex-start">' +
      '<input type="checkbox" class="fixed" data-commentsel="' + esc(key) + '"' +
        (commentSelected[key] ? ' checked' : '') + ' style="width:20px;height:20px;margin-top:2px">' +
      '<div style="flex:1;min-width:0">' +
      '<span class="' + (c.isAdmin ? 'goldname' : '') + '">' + esc(c.authorName || '') + '</span> ' +
      (c.isAdmin ? '<span class="badge gold">إدارة</span>' : '') +
      (c.isSpoiler ? '<span class="badge warn">حرق</span>' : '') +
      '<div class="meta">على «' + esc(workTitleById(c.workId)) + '» • ' + esc(c.timeAgo || '') +
      ' • ' + (c.likes || 0) + ' إعجاب</div>' +
      '<p style="margin:6px 0">' + esc(c.text || '') + '</p>' +
      '<div class="row">' +
      '<button class="small warnbtn" data-commentact="spoiler" data-key="' + esc(c.workKey) +
        '" data-id="' + esc(c.id) + '">' + (c.isSpoiler ? 'إلغاء وسم الحرق' : 'وسم حرق') + '</button>' +
      '<button class="small danger" data-commentact="del" data-key="' + esc(c.workKey) +
        '" data-id="' + esc(c.id) + '">حذف التعليق</button>' +
      '</div></div></div></div>';
  }).join('');
}
$('commentsList').addEventListener('change', function(ev){
  var box = ev.target.closest('input[data-commentsel]');
  if (!box) return;
  var key = box.getAttribute('data-commentsel');
  if (box.checked) commentSelected[key] = true;
  else delete commentSelected[key];
  renderComments();
});
$('commentsList').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-commentact]');
  if (!b) return;
  var workKey = b.getAttribute('data-key');
  var id = b.getAttribute('data-id');
  var base = '/api/admin/comments/' + enc(workKey) + '/' + enc(id);
  if (b.getAttribute('data-commentact') === 'spoiler') {
    api('PATCH', base + '/spoiler', {}).then(function(d){
      toast(d.isSpoiler ? 'وُسم التعليق كحرق.' : 'أُلغي وسم الحرق.', true);
      loadComments();
    }).catch(fail);
  } else {
    if (!confirm('حذف التعليق؟\\nسيُحذف هذا التعليق نهائياً ولا يمكن التراجع.')) return;
    api('DELETE', base).then(function(){
      toast('تم حذف التعليق.', true);
      delete commentSelected[workKey + '|' + id];
      loadComments();
    }).catch(fail);
  }
});
$('commentBulkBtn').addEventListener('click', function(){
  var items = Object.keys(commentSelected).map(function(k){
    var parts = k.split('|');
    return { workKey: parts[0], commentId: parts.slice(1).join('|') };
  });
  if (!items.length) return;
  if (!confirm('حذف ' + items.length + ' تعليق محدد نهائياً؟')) return;
  api('POST', '/api/admin/comments/bulk-delete', { items: items }).then(function(d){
    toast('حُذف ' + d.deleted + ' تعليق.', true);
    commentSelected = {};
    loadComments();
  }).catch(fail);
});
$('commentSearch').addEventListener('input', debounce(loadComments, 350));

/* ===== إعدادات المجتمع ===== */
function loadCommunitySettings(){
  return api('GET', '/api/admin/community/settings').then(function(d){
    var s = d.settings || {};
    $('csAllowPosts').checked = s.allowNewPosts !== false;
    $('csAllowPolls').checked = s.allowPolls !== false;
    $('csAllowReplies').checked = s.allowReplies !== false;
    $('csOnlineLabel').value = s.onlineCountLabel || '';
    $('csBanner').value = s.bannerAnnouncement || s.announcementText || '';
  }).catch(fail);
}
function patchSettings(body, msg){
  api('PATCH', '/api/admin/community/settings', body).then(function(){
    toast(msg, true);
  }).catch(fail);
}
$('csAllowPosts').addEventListener('change', function(){
  patchSettings({ allowNewPosts: $('csAllowPosts').checked }, 'حُفظت الصلاحية وطُبّقت فوراً.');
});
$('csAllowPolls').addEventListener('change', function(){
  patchSettings({ allowPolls: $('csAllowPolls').checked }, 'حُفظت الصلاحية وطُبّقت فوراً.');
});
$('csAllowReplies').addEventListener('change', function(){
  patchSettings({ allowReplies: $('csAllowReplies').checked }, 'حُفظت الصلاحية وطُبّقت فوراً.');
});
$('csSaveBtn').addEventListener('click', function(){
  patchSettings({
    onlineCountLabel: $('csOnlineLabel').value.trim(),
    bannerAnnouncement: $('csBanner').value.trim()
  }, 'تم حفظ الإعدادات وتطبيقها فوراً.');
});
$('csClearBannerBtn').addEventListener('click', function(){
  if (!confirm('إزالة الإعلان المثبّت عن جميع الأعضاء؟')) return;
  api('PATCH', '/api/admin/community/settings', { clearBanner: true }).then(function(){
    $('csBanner').value = '';
    toast('تمت إزالة الإعلان المثبّت.', true);
  }).catch(fail);
});

var reports = [];
var reportStatusFilter = 'open';
var reportTypeFilter = 'all';
var REPORT_STATUS_LABELS = { open: 'مفتوح', reviewing: 'قيد المراجعة', resolved: 'تم الحل', dismissed: 'مرفوض' };
var REPORT_TYPE_LABELS = { server: 'سيرفر', post: 'منشور', comment: 'تعليق', work: 'عمل', profile: 'ملف شخصي', user: 'عضو', reply: 'رد', other: 'أخرى' };

function renderReportFilters(){
  pillsHtml($('reportFilters'), [
    { id: 'open', label: 'مفتوحة' },
    { id: 'reviewing', label: 'قيد المراجعة' },
    { id: 'resolved', label: 'تم الحل' },
    { id: 'dismissed', label: 'مرفوضة' },
    { id: 'all', label: 'الكل' }
  ], reportStatusFilter);
  pillsHtml($('reportTypeFilters'), [
    { id: 'all', label: 'كل الأنواع' },
    { id: 'comment', label: 'تعليقات' },
    { id: 'work', label: 'أعمال' },
    { id: 'profile', label: 'ملفات شخصية' },
    { id: 'post', label: 'منشورات' },
    { id: 'server', label: 'سيرفرات' }
  ], reportTypeFilter);
}
function loadReports(){
  var path = '/api/admin/reports?status=' + enc(reportStatusFilter) + '&targetType=' + enc(reportTypeFilter);
  return api('GET', path).then(function(d){
    reports = d.reports || [];
    renderReportFilters();
    renderReports();
  }).catch(fail);
}
function renderReports(){
  if (!reports.length) {
    $('reportsList').innerHTML = emptyHtml('لا توجد بلاغات مطابقة', 'كل البلاغات في هذا الفلتر تمت معالجتها.');
    return;
  }
  $('reportsList').innerHTML = reports.map(function(r){
    var stClass = r.status === 'open' ? 'err' : (r.status === 'reviewing' ? 'warn' : (r.status === 'resolved' ? 'on' : ''));
    return '<div class="card">' +
      '<div style="margin-bottom:6px">' +
      '<span class="badge info">' + esc(REPORT_TYPE_LABELS[r.targetType] || r.targetType || '') + '</span>' +
      '<span class="badge ' + stClass + '">' + esc(REPORT_STATUS_LABELS[r.status] || r.status || '') + '</span>' +
      '<span class="meta">' + esc(r.createdAt || '') + ' • ' + esc(r.reporterName || '') + '</span></div>' +
      '<div><strong>' + esc(r.reason || 'بلاغ') + '</strong>' +
        (r.targetTitle ? ' — ' + esc(r.targetTitle) : '') + '</div>' +
      (r.details ? '<p style="margin:6px 0">' + esc(r.details) + '</p>' : '') +
      '<div class="meta">الهدف: ' + esc(r.targetId || '') +
        (r.workId ? ' • عمل: ' + esc(workTitleById(r.workId)) : '') +
        (r.episodeId ? ' • حلقة: ' + esc(r.episodeId) : '') + '</div>' +
      (r.resolutionNote ? '<div class="meta">ملاحظة الحل: ' + esc(r.resolutionNote) + '</div>' : '') +
      '<div class="row" style="margin-top:10px">' +
        (r.status !== 'resolved' ? '<button class="small okbtn" data-repact="resolved" data-id="' + esc(r.id) + '">تم الحل</button>' : '') +
        (r.status !== 'dismissed' ? '<button class="small warnbtn" data-repact="dismissed" data-id="' + esc(r.id) + '">رفض</button>' : '') +
        '<button class="small danger" data-repact="delete" data-id="' + esc(r.id) + '">حذف</button>' +
      '</div></div>';
  }).join('');
}
$('reportFilters').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-pill]');
  if (!b) return;
  reportStatusFilter = b.getAttribute('data-pill');
  loadReports();
});
$('reportTypeFilters').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-pill]');
  if (!b) return;
  reportTypeFilter = b.getAttribute('data-pill');
  loadReports();
});
$('reportsList').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-repact]');
  if (!b) return;
  var id = b.getAttribute('data-id');
  var act = b.getAttribute('data-repact');
  var base = '/api/admin/reports/' + enc(id);
  if (act === 'delete') {
    if (!confirm('حذف البلاغ نهائياً؟ لا يمكن التراجع.')) return;
    api('DELETE', base).then(function(){ toast('حُذف البلاغ.', true); loadReports(); }).catch(fail);
  } else {
    var label = act === 'resolved' ? 'تم الحل' : 'مرفوض';
    if (!confirm('تحديث حالة البلاغ إلى «' + label + '»؟')) return;
    var note = prompt('ملاحظة المعالجة (اختياري):', '') || '';
    api('PATCH', base, { status: act, resolutionNote: note }).then(function(){
      toast(act === 'resolved' ? 'تم إغلاق البلاغ كمحلول.' : 'تم رفض البلاغ.', true);
      loadReports();
    }).catch(fail);
  }
});
</script>
<script>
/* ===== الأعضاء ===== */
function renderMemberFilters(){
  pillsHtml($('memberFilters'), [
    { id: 'all', label: 'الكل', count: members.length },
    { id: 'online', label: 'متصل الآن', count: members.filter(function(u){ return u.isOnline && !u.isBanned; }).length },
    { id: 'offline', label: 'غير متصل' },
    { id: 'banned', label: 'محظور', count: members.filter(function(u){ return u.isBanned; }).length },
    { id: 'guests', label: 'ضيوف', count: members.filter(function(u){ return u.isGuest; }).length },
    { id: 'admins', label: 'إدارة', count: members.filter(function(u){ return u.role === 'admin'; }).length }
  ], memberFilter);
}
$('memberFilters').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-pill]');
  if (!b) return;
  memberFilter = b.getAttribute('data-pill');
  renderMemberFilters();
  renderMembers();
});
function loadMembers(){
  var q = $('memberSearch').value.trim();
  var path = '/api/admin/users?filter=all' + (q ? '&q=' + enc(q) : '');
  return api('GET', path).then(function(d){
    members = d.users || [];
    memberStatsData = d;
    $('memberStats').innerHTML = [
      { v: d.onlineCount || 0, t: 'متصل الآن', h: '' },
      { v: members.length, t: 'الأعضاء', h: (d.bannedCount || 0) + ' محظور' },
      { v: d.recentVisitorsCount || 0, t: 'دخلوا اليوم', h: '' }
    ].map(function(s){
      return '<div class="stat"><div class="v">' + s.v + '</div><div class="t">' +
        esc(s.t) + '</div><div class="h">' + esc(s.h) + '</div></div>';
    }).join('');
    renderMemberFilters();
    renderMembers();
  }).catch(fail);
}
$('memberSearch').addEventListener('input', debounce(loadMembers, 350));
function memberDot(u){
  var color = u.isBanned ? 'var(--err)' : (u.isOnline ? 'var(--ok)' : '#64748b');
  return '<span class="sdot" style="background:' + color + '"></span>';
}
function renderMembers(){
  var list = members.filter(function(u){
    if (memberFilter === 'online') return u.isOnline && !u.isBanned;
    if (memberFilter === 'offline') return !u.isOnline && !u.isBanned;
    if (memberFilter === 'banned') return u.isBanned;
    if (memberFilter === 'guests') return u.isGuest;
    if (memberFilter === 'admins') return u.role === 'admin';
    return true;
  });
  if (!list.length) {
    $('membersList').innerHTML = emptyHtml('لا يوجد أعضاء مطابقون',
      'جرّب تغيير البحث أو الفلتر.');
    return;
  }
  $('membersList').innerHTML = list.map(function(u){
    var initial = (u.displayName || '?').trim().charAt(0) || '?';
    return '<div class="card clickable" data-member="' + esc(u.id) + '">' +
      '<div class="row" style="align-items:flex-start">' +
      '<div class="avatar fixed">' + esc(initial) + memberDot(u) + '</div>' +
      '<div style="flex:1;min-width:0"><strong>' + esc(u.displayName || '') + '</strong> ' +
      (u.isBanned ? '<span class="badge err">محظور</span>'
        : (u.badge ? '<span class="badge gold">' + esc(u.badge) + '</span>' : '')) +
      (u.role === 'admin' ? '<span class="badge gold">إدارة</span>' : '') +
      (u.isGuest ? '<span class="badge">ضيف</span>' : '') +
      '<div class="meta">' + esc(u.lastSeenLabel || '') +
      (u.country ? ' • ' + esc(u.country) : '') + '</div>' +
      '<div class="meta">شاهد ' + (u.watchHistoryCount || 0) + ' • تعليقات ' +
      (u.myCommentsCount || 0) + ' • منشورات ' + (u.postsCount || 0) +
      ' • آخر دخول: ' + esc(u.lastLoginLabel || '') + '</div>' +
      '</div><span class="meta fixed">فتح الملف</span></div></div>';
  }).join('');
}
$('membersList').addEventListener('click', function(ev){
  var card = ev.target.closest('[data-member]');
  if (card) openMember(card.getAttribute('data-member'));
});
$('backMembersBtn').addEventListener('click', function(){
  $('memberInspector').classList.add('hidden');
  $('membersListView').classList.remove('hidden');
  loadMembers();
});
function kv(k, v){
  return '<div class="kv"><div class="k">' + esc(k) + '</div><div class="val">' +
    esc(v == null || v === '' ? '—' : v) + '</div></div>';
}
function openMember(id){
  return api('GET', '/api/admin/users/' + enc(id)).then(function(d){
    currentMember = d;
    renderInspector();
    $('membersListView').classList.add('hidden');
    $('memberInspector').classList.remove('hidden');
    window.scrollTo(0, 0);
  }).catch(fail);
}
function renderInspector(){
  var d = currentMember;
  var u = d.user || {};
  var initial = (u.displayName || '?').trim().charAt(0) || '?';
  var status = u.isBanned ? 'محظور من الإدارة' : (u.isOnline ? 'متصل الآن' : 'غير متصل');
  var hours = Math.round((u.totalWatchMinutes || u.watchMinutes || 0) / 60);
  var watched = d.watchedItems || [];
  var content = [];
  (d.comments || []).forEach(function(c){
    content.push({ kind: 'comment', tag: 'تعليق على عمل', time: c.timeAgo,
      title: workTitleById(c.workId), body: c.text, workKey: c.workKey || c.workId, id: c.id });
  });
  (d.posts || []).forEach(function(p){
    content.push({ kind: 'post', tag: 'منشور في المجتمع', time: p.timeAgo,
      title: p.title, body: p.body, id: p.id });
  });
  (d.replies || []).forEach(function(r){
    content.push({ kind: 'reply', tag: 'رد في المجتمع', time: r.reply ? r.reply.timeAgo : '',
      title: 'على: ' + (r.postTitle || ''), body: r.reply ? r.reply.text : '',
      postId: r.postId, id: r.reply ? r.reply.id : '' });
  });
  var activity = d.activityLog || [];
  var lists = d.customLists || [];
  var downloads = d.downloads || [];
  $('inspectorBody').innerHTML =
    '<div class="card"><div class="row" style="align-items:flex-start">' +
    '<div class="avatar fixed">' + esc(initial) + memberDot(u) + '</div>' +
    '<div style="flex:1"><strong style="font-size:17px">' + esc(u.displayName || '') + '</strong> ' +
    (u.isBanned ? '<span class="badge err">محظور</span>'
      : (u.badge ? '<span class="badge gold">' + esc(u.badge) + '</span>' : '')) +
    '<div class="meta">' + esc(u.username ? '@' + u.username : '') + ' • ' +
    esc(u.lastSeenLabel || '') + '</div></div></div>' +
    '<h3 class="sec">المعلومات الشخصية والحساب</h3>' +
    kv('الاسم الكامل', u.fullName || u.displayName) +
    kv('البريد الإلكتروني', u.email) +
    kv('رقم الهاتف', u.phone) +
    kv('الدولة والمدينة', u.country) +
    kv('الجهاز والنظام', u.device || u.deviceInfo) +
    kv('إصدار التطبيق', u.appVersion) +
    kv('تاريخ الانضمام', u.joinedDate || u.joinedAt) +
    kv('حالة الاتصال', status) +
    kv('آخر ظهور', u.lastSeenLabel) +
    kv('آخر دخول للتطبيق', u.lastLoginLabel) +
    kv('إجمالي مرات الدخول', (u.totalLogins || 1) + ' مرة • ' + hours + ' ساعة مشاهدة') +
    kv('الدور', u.role) +
    kv('المتابِعون / يتابع', (u.followersCount || 0) + ' / ' + (u.followingCount || 0)) +
    kv('المفضلة / التقييمات', (u.favoritesCount || 0) + ' / ' + (u.ratingsCount || 0)) +
    (u.isBanned ? kv('سبب الحظر', u.banReason) : '') +
    '<h3 class="sec">إجراءات سريعة</h3>' +
    '<div class="row">' +
    '<button class="small" data-mact="badge">تغيير الشارة</button>' +
    '<button class="small okbtn" data-mact="notify">إرسال إشعار</button>' +
    (u.isCurrentSession ? '' :
      '<button class="small ' + (u.isBanned ? 'okbtn' : 'danger') + '" data-mact="ban">' +
      (u.isBanned ? 'فك الحظر' : 'حظر العضو') + '</button>') +
    '</div>' +
    '<div class="row" style="margin-top:8px">' +
    '<div><label>الدور</label><select id="mRole">' +
    ['user','moderator','admin'].map(function(r){
      return '<option value="' + r + '"' + (u.role === r ? ' selected' : '') + '>' + r + '</option>';
    }).join('') + '</select></div>' +
    '<button class="small fixed" data-mact="role" style="align-self:flex-end">حفظ الدور</button>' +
    '</div>' +
    '<div class="row" style="margin-top:8px">' +
    '<div><label>شارة مخصصة (فارغة للإزالة)</label><input id="mBadge" value="' + esc(u.badge || '') + '"></div>' +
    '<button class="small fixed" data-mact="badgeCustom" style="align-self:flex-end">حفظ الشارة</button>' +
    '</div>' +
    '<h3 class="sec">تعديل بيانات العضو</h3>' +
    '<div class="row"><div><label>الاسم المعروض</label><input id="mName" value="' + esc(u.displayName || '') + '"></div>' +
    '<div><label>اسم المستخدم</label><input id="mUsername" dir="ltr" value="' + esc(u.username || '') + '"></div></div>' +
    '<label>النبذة</label><input id="mBio" value="' + esc(u.bio || '') + '">' +
    '<div class="row"><div><label>الهاتف</label><input id="mPhone" dir="ltr" value="' + esc(u.phone || '') + '"></div>' +
    '<div><label>الدولة</label><input id="mCountry" value="' + esc(u.country || '') + '"></div></div>' +
    '<div style="height:10px"></div><button class="small infobtn" data-mact="edit">حفظ البيانات</button>' +
    '<h3 class="sec">إشعار خاص مخصص</h3>' +
    '<label>العنوان</label><input id="mNotifyTitle">' +
    '<label>النص</label><textarea id="mNotifyBody" rows="2"></textarea>' +
    '<div style="height:10px"></div><button class="small okbtn" data-mact="notifyCustom">إرسال الإشعار المخصص</button>' +
    '<h3 class="sec">أمان الحساب</h3>' +
    '<div class="row"><div><label>كلمة مرور جديدة</label><input id="mNewPass" type="password"></div>' +
    '<button class="small warnbtn fixed" data-mact="resetPass" style="align-self:flex-end">تعيين كلمة المرور</button></div>' +
    '<div class="row" style="margin-top:10px">' +
    '<button class="small warnbtn" data-mact="revoke">إنهاء كل الجلسات</button>' +
    (u.role === 'admin' ? '' : '<button class="small danger" data-mact="delete">حذف العضو نهائياً</button>') +
    '</div></div>' +
    '<div class="card"><h2>ما شاهده العضو (' + watched.length + ')</h2>' +
    (watched.length ? watched.map(function(h){
      var pct = Math.round((Number(h.progress) || 0) * 100);
      return '<div style="padding:8px 0;border-bottom:1px solid var(--border)">' +
        '<strong>' + esc(h.workTitle || '') + '</strong> <span class="meta">' +
        esc(h.watchedAt || '') + '</span><div class="meta">' + esc(h.episodeLabel || '') +
        ' • ' + pct + '%</div><div class="bar"><div style="width:' + pct + '%"></div></div></div>';
    }).join('') : '<p class="meta">لم يشاهد العضو أي حلقات بعد.</p>') + '</div>' +
    '<div class="card"><h2>ما علّقه ونشره (' + content.length + ')</h2>' +
    (content.length ? content.map(function(c, i){
      return '<div style="padding:8px 0;border-bottom:1px solid var(--border)">' +
        '<span class="badge info">' + esc(c.tag) + '</span> <span class="meta">' +
        esc(c.time || '') + '</span><div><strong>' + esc(c.title || '') + '</strong></div>' +
        '<p class="meta" style="font-size:13px;color:var(--text)">' + esc(c.body || '') + '</p>' +
        '<button class="small danger" data-contentdel="' + i + '">حذف</button></div>';
    }).join('') : '<p class="meta">لا توجد تعليقات أو منشورات مسجّلة لهذا العضو.</p>') + '</div>' +
    '<div class="card"><h2>سجل النشاط الكامل (' + activity.length + ')</h2>' +
    (activity.length ? activity.map(function(a){
      return '<div style="padding:7px 0;border-bottom:1px solid var(--border)">' +
        '<span class="badge">' + esc(a.category || '') + '</span> ' + esc(a.actionLabel || '') +
        (a.targetTitle ? ' — ' + esc(a.targetTitle) : '') +
        ' <span class="meta">' + esc(a.timeAgo || '') + '</span></div>';
    }).join('') : '<p class="meta">لا نشاط مسجل.</p>') + '</div>' +
    '<div class="card"><h2>قوائم العضو (' + lists.length + ') • تنزيلاته (' + downloads.length + ')</h2>' +
    (lists.length ? lists.map(function(l){
      return '<div class="meta">' + esc(l.name || l.title || 'قائمة') + ' — ' +
        ((l.workIds || []).length) + ' عمل</div>';
    }).join('') : '<p class="meta">لا قوائم مخصصة.</p>') +
    (downloads.length ? downloads.map(function(dl){
      return '<div class="meta">' + esc(dl.workTitle || '') + ' • ' +
        esc(dl.episodeLabel || '') + ' • ' + esc(dl.quality || '') + ' • ' +
        esc(dl.status || '') + '</div>';
    }).join('') : '<p class="meta">لا تنزيلات مسجلة.</p>') + '</div>';
  $('inspectorBody').querySelectorAll('[data-contentdel]').forEach(function(btn){
    btn.addEventListener('click', function(){
      if (!confirm('حذف هذا المحتوى نهائياً؟')) return;
      var c = content[Number(btn.getAttribute('data-contentdel'))];
      var req = null;
      if (c.kind === 'comment') {
        req = api('DELETE', '/api/admin/comments/' + enc(c.workKey) + '/' + enc(c.id));
      } else if (c.kind === 'post') {
        req = api('DELETE', '/api/admin/community/posts/' + enc(c.id));
      } else if (c.kind === 'reply') {
        req = api('DELETE', '/api/admin/community/posts/' + enc(c.postId) +
          '/replies/' + enc(c.id));
      }
      if (req) req.then(function(){
        toast('حُذف المحتوى.', true);
        openMember(u.id);
      }).catch(fail);
    });
  });
}
$('inspectorBody').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-mact]');
  if (!b || !currentMember) return;
  var u = currentMember.user;
  var act = b.getAttribute('data-mact');
  var base = '/api/admin/users/' + enc(u.id);
  if (act === 'badge') {
    var idx = BADGE_CYCLE.indexOf(u.badge);
    var next = BADGE_CYCLE[(idx + 1) % BADGE_CYCLE.length];
    api('PATCH', base + '/badge', { badge: next }).then(function(){
      toast('تم تغيير شارة ' + u.displayName + ' إلى «' + next + '».', true);
      openMember(u.id);
    }).catch(fail);
  } else if (act === 'badgeCustom') {
    api('PATCH', base + '/badge', { badge: $('mBadge').value.trim() || null }).then(function(){
      toast('حُفظت الشارة.', true);
      openMember(u.id);
    }).catch(fail);
  } else if (act === 'notify') {
    api('POST', base + '/notify', {
      title: 'رسالة من إدارة Anime Striker إلى ' + u.displayName,
      body: 'شكراً لتفاعلك المستمر في تطبيق Anime Striker!',
      category: 'system'
    }).then(function(){
      toast('تم إرسال إشعار خاص إلى ' + u.displayName + '.', true);
    }).catch(fail);
  } else if (act === 'notifyCustom') {
    var t = $('mNotifyTitle').value.trim();
    var bd = $('mNotifyBody').value.trim();
    if (!t || !bd) { toast('اكتب عنوان الإشعار ونصّه أولاً.', false); return; }
    api('POST', base + '/notify', { title: t, body: bd, category: 'system' }).then(function(){
      toast('تم إرسال الإشعار الخاص.', true);
      $('mNotifyTitle').value = ''; $('mNotifyBody').value = '';
    }).catch(fail);
  } else if (act === 'ban') {
    var msg = u.isBanned
      ? 'فك الحظر عن ' + u.displayName + '؟\\nسيستعيد العضو إمكانية استخدام التطبيق.'
      : 'حظر ' + u.displayName + '؟\\nلن يستطيع العضو استخدام التطبيق حتى تفك الحظر عنه.';
    if (!confirm(msg)) return;
    var reason = u.isBanned ? '' : (prompt('سبب الحظر (اختياري):', 'مخالفة سياسات المنصة') || '');
    api('PATCH', base + '/ban', { isBanned: !u.isBanned, reason: reason }).then(function(){
      toast(u.isBanned ? 'تم فك الحظر عن ' + u.displayName + '.'
                       : 'تم حظر حساب ' + u.displayName + '.', true);
      openMember(u.id);
    }).catch(fail);
  } else if (act === 'role') {
    if (!confirm('تغيير دور ' + u.displayName + ' إلى ' + $('mRole').value + '؟')) return;
    api('PATCH', base + '/role', { role: $('mRole').value }).then(function(){
      toast('حُفظ الدور.', true);
      openMember(u.id);
    }).catch(fail);
  } else if (act === 'edit') {
    api('PATCH', base, {
      displayName: $('mName').value.trim(),
      username: $('mUsername').value.trim(),
      bio: $('mBio').value.trim(),
      phone: $('mPhone').value.trim(),
      country: $('mCountry').value.trim()
    }).then(function(){
      toast('حُفظت بيانات العضو.', true);
      openMember(u.id);
    }).catch(fail);
  } else if (act === 'resetPass') {
    var np = $('mNewPass').value;
    if (np.length < 6) { toast('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل', false); return; }
    if (!confirm('تعيين كلمة مرور جديدة لهذا العضو وإنهاء جلساته؟')) return;
    api('POST', base + '/reset-password', { newPassword: np }).then(function(){
      $('mNewPass').value = '';
      toast('عُيّنت كلمة المرور الجديدة.', true);
    }).catch(fail);
  } else if (act === 'revoke') {
    if (!confirm('إنهاء كل جلسات هذا العضو؟ سيحتاج تسجيل الدخول مجدداً.')) return;
    api('POST', base + '/revoke-sessions', {}).then(function(){
      toast('أُنهيت كل الجلسات.', true);
      openMember(u.id);
    }).catch(fail);
  } else if (act === 'delete') {
    if (!confirm('حذف العضو «' + u.displayName + '» نهائياً؟ لا يمكن التراجع.')) return;
    api('DELETE', base).then(function(){
      toast('حُذف العضو.', true);
      $('memberInspector').classList.add('hidden');
      $('membersListView').classList.remove('hidden');
      loadMembers();
    }).catch(fail);
  }
});

/* ===== الإشعارات ===== */
function updateNotifPreview(){
  var title = $('nfTitle').value.trim();
  var body = $('nfBody').value.trim();
  var badge = $('nfBadge').value.trim();
  $('nfPrevBadge').textContent = badge;
  $('nfPrevBadge').classList.toggle('hidden', !badge);
  $('nfPrevTitle').textContent = title || 'عنوان الإشعار يظهر هنا';
  $('nfPrevBody').textContent = body || 'نص الإشعار يظهر هنا أثناء الكتابة.';
  $('nfSendBtn').disabled = !(title && body);
  $('nfOpenWrap').classList.toggle('hidden', !$('nfWork').value);
}
['nfTitle','nfBody','nfBadge'].forEach(function(id){
  $(id).addEventListener('input', updateNotifPreview);
});
$('nfWork').addEventListener('change', updateNotifPreview);
$('nfBadge').value = 'إعلان الإدارة';
function loadBroadcasts(){
  return api('GET', '/api/admin/notifications/broadcast').then(function(d){
    broadcasts = d.broadcasts || [];
    $('nfHistCount').textContent = String(broadcasts.length);
    var list = broadcasts.slice(0, 12);
    $('nfHistory').innerHTML = list.length ? list.map(function(b){
      return '<div class="card"><div class="row" style="align-items:flex-start">' +
        '<div style="flex:1;min-width:0"><strong>' + esc(b.title) + '</strong>' +
        '<p class="meta" style="font-size:13px;color:var(--text)">' + esc(b.body) + '</p>' +
        '<div class="meta">' + esc(b.timeAgo || '') + ' • أُرسل إلى ' +
        (b.sentCount || 0) + ' مستخدم' +
        (b.workId ? ' • مرتبط بعمل' : '') + '</div></div>' +
        '<button class="small danger fixed" data-bcastdel="' + esc(b.id) + '">حذف الإشعار</button>' +
        '</div></div>';
    }).join('') : '<div class="card">' +
      emptyHtml('لا توجد إشعارات', 'الإشعارات التي ترسلها ستظهر هنا.') + '</div>';
    updateNotifPreview();
  }).catch(fail);
}
$('nfSendBtn').addEventListener('click', function(){
  var title = $('nfTitle').value.trim();
  var body = $('nfBody').value.trim();
  if (!title || !body) { toast('اكتب عنوان الإشعار ونصّه أولاً.', false); return; }
  if (!confirm('إرسال الإشعار؟\\nسيصل هذا الإشعار إلى جميع مستخدمي التطبيق فوراً ولا يمكن سحبه من أجهزتهم.')) return;
  api('POST', '/api/admin/notifications/broadcast', {
    title: title, body: body, category: 'system',
    workId: $('nfWork').value || null,
    episodeIndex: $('nfWork').value && $('nfOpenPlayer').checked ? 0 : null,
    openPlayerDirectly: Boolean($('nfWork').value && $('nfOpenPlayer').checked)
  }).then(function(d){
    toast('تم إرسال الإشعار إلى جميع المستخدمين (' + (d.sentCount || 0) + ').', true);
    $('nfTitle').value = '';
    $('nfBody').value = '';
    loadBroadcasts();
  }).catch(fail);
});
$('nfHistory').addEventListener('click', function(ev){
  var b = ev.target.closest('button[data-bcastdel]');
  if (!b) return;
  if (!confirm('حذف الإشعار؟\\nسيُحذف هذا الإشعار من السجل.')) return;
  api('DELETE', '/api/admin/notifications/broadcast/' + enc(b.getAttribute('data-bcastdel')))
    .then(function(){
      toast('حُذف الإشعار من السجل.', true);
      loadBroadcasts();
    }).catch(fail);
});
$('nfClearBtn').addEventListener('click', function(){
  if (!confirm('مسح كل الإشعارات؟\\nسيُحذف سجل الإشعارات بالكامل.')) return;
  api('DELETE', '/api/admin/notifications/broadcast').then(function(){
    toast('تم مسح جميع الإشعارات.', true);
    loadBroadcasts();
  }).catch(fail);
});


/* ===== البذر ===== */
var SEED_TEMPLATE = {
  works: [{
    title: 'Solo Leveling', type: 'anime', year: 2026,
    overviewAr: 'قصة العمل', posterUrl: 'https://example.com/poster.jpg',
    bannerUrl: 'https://example.com/banner.jpg', genres: ['أكشن'],
    ongoing: true, upcoming: false, featured: false, dubbed: false,
    rating: 8.5, releaseDay: 'السبت', releaseTime: '21:00',
    seasons: [
      {
        seasonNumber: 1,
        episodes: [{
          number: 1, titleAr: 'الحلقة 1', durationMin: 24, isNew: true,
          playerUrls: { uqload: 'https://uqload.example/e/xxxx', uqload_1080: 'https://uqload.example/e/xxxx', uqload_720: 'https://uqload.example/e/yyyy' },
          downloadUrls: { uqload_1080: 'https://uqload.example/d/xxxx', uqload_240: 'https://uqload.example/d/zzzz' },
          servers: [{ name: 'uqload', quality: '1080p', url: 'https://uqload.example/e/xxxx', downloadUrl: 'https://uqload.example/d/xxxx', playerId: 'uqload', isWebEmbed: true, referer: '' }]
        }]
      },
      {
        seasonNumber: 2,
        episodes: [{
          number: 1, titleAr: 'الحلقة 1', durationMin: 24, isNew: true,
          playerUrls: { uqload: 'https://uqload.example/e/s2e1' }
        }]
      }
    ]
  }]
};
$('seedTemplateBtn').addEventListener('click', function(){
  $('seedJson').value = JSON.stringify(SEED_TEMPLATE, null, 2);
  toast('وُضع قالب المثال، عدّله ثم اضغط بذر الآن', true);
});
$('seedFile').addEventListener('change', function(){
  var f = $('seedFile').files && $('seedFile').files[0];
  if (!f) return;
  var reader = new FileReader();
  reader.onload = function(){
    $('seedJson').value = String(reader.result || '');
    toast('قُرئ الملف: ' + f.name, true);
  };
  reader.onerror = function(){ toast('تعذّرت قراءة الملف', false); };
  reader.readAsText(f);
});
function seedStat(v, t){
  return '<div class="stat" style="cursor:default"><div class="v">' + v + '</div><div class="t">' + esc(t) + '</div></div>';
}
function renderSeedResult(d){
  var c = d.counts || {};
  var html = '<div class="card"><h2>نتيجة البذر</h2><div class="statgrid">' +
    seedStat(c.worksCreated || 0, 'عمل أُنشئ') +
    seedStat(c.worksUpdated || 0, 'عمل حُدّث') +
    seedStat(c.worksSkipped || 0, 'عمل تُخطّي') +
    seedStat(c.seasonsAdded || 0, 'موسم أُضيف') +
    seedStat(c.episodesCreated || 0, 'حلقة أُنشئت') +
    seedStat(c.episodesUpdated || 0, 'حلقة حُدّثت') +
    seedStat(c.episodesSkipped || 0, 'حلقة تُخطّيت') +
    seedStat(c.linksApplied || 0, 'رابط طُبّق') +
    seedStat(c.serversApplied || 0, 'سيرفر طُبّق') +
    seedStat((d.errors || []).length, 'خطأ') +
    '</div>';
  (d.results || []).forEach(function(r){
    var e = r.episodes || {};
    html += '<div class="ep"><span class="num">' + esc(r.status === 'created' ? 'جديد' : (r.status === 'updated' ? 'تحديث' : 'تخطي')) + '</span>' +
      '<div style="flex:1"><div style="font-weight:700">' + esc(r.titleAr || r.id || '') + '</div>' +
      '<div class="meta">المواسم: ' + (r.totalSeasons || 0) + (r.seasonsAdded && r.seasonsAdded.length ? ' (مواسم جديدة: ' + esc(r.seasonsAdded.join(', ')) + ')' : '') +
      ' • حلقات: ' + (e.created || 0) + ' جديدة، ' + (e.updated || 0) + ' محدثة، ' + (e.skipped || 0) + ' متخطاة</div></div></div>';
  });
  if ((d.errors || []).length) {
    html += '<h3 class="sec">الأخطاء</h3>' + d.errors.map(function(x){
      return '<div class="ep"><span class="badge err">خطأ</span><div style="flex:1">' +
        esc([x.work, x.episode].filter(Boolean).join(' — ')) +
        '<div class="meta">' + esc(x.message || '') + '</div></div></div>';
    }).join('');
  }
  html += '</div>';
  $('seedResult').innerHTML = html;
}
$('seedBtn').addEventListener('click', function(){
  var text = $('seedJson').value.trim();
  if (!text) { toast('الصق JSON أو ارفع ملفاً أولاً', false); return; }
  var payload;
  try { payload = JSON.parse(text); }
  catch (e) { toast('JSON غير صالح: ' + e.message, false); return; }
  if (Array.isArray(payload)) payload = { works: payload };
  if (payload && !Array.isArray(payload.works)) payload = { works: [payload] };
  payload.replace = $('seedReplace').checked;
  if (payload.replace && !confirm('تم تفعيل استبدال الروابط الموجودة — هل تريد المتابعة؟')) return;
  var btn = $('seedBtn');
  btn.disabled = true;
  $('seedProgress').classList.remove('hidden');
  $('seedResult').innerHTML = '';
  api('POST', '/api/admin/seed', payload).then(function(d){
    renderSeedResult(d);
    var c = d.counts || {};
    toast('اكتمل البذر: ' + (c.episodesCreated || 0) + ' حلقة جديدة، ' + (c.episodesUpdated || 0) + ' محدثة', !(d.errors || []).length);
    loadedTabs.content = false;
    works = [];
    ensureWorks().catch(function(){});
  }).catch(fail).then(function(){
    btn.disabled = false;
    $('seedProgress').classList.add('hidden');
  });
});

/* ===== الدخول والخروج ===== */
function enterApp(user){
  me = user;
  $('who').textContent = user.email || '';
  show('appView');
  showTab('overview');
  ensureWorks().catch(function(){});
}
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
      enterApp(data.user);
      toast('أهلاً بك', true);
    });
  }).catch(function(e){ toast(e.message, false); });
});
$('loginPass').addEventListener('keydown', function(ev){
  if (ev.key === 'Enter') $('loginBtn').click();
});
$('logoutBtn').addEventListener('click', function(){
  if (!confirm('تسجيل خروج الإدارة؟\\nستخرج من حسابك وتعود إلى شاشة الدخول.')) return;
  var done = function(){ forceLogin(''); toast('سُجّل الخروج', true); };
  if (!token) { done(); return; }
  api('POST', '/api/auth/logout', {}).then(done).catch(done);
});

if (token) {
  api('GET', '/api/auth/me').then(function(data){
    if (!data.user || data.user.role !== 'admin') { forceLogin('هذا الحساب ليس أدمن'); return; }
    enterApp(data.user);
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
    isPrivate: Boolean(req.user.isPrivate),
    blockedUsers: Array.isArray(req.user.blockedUsers) ? req.user.blockedUsers : [],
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
    const code = String(crypto.randomInt(100000, 1000000));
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

function isUserBlockedBy(viewer, targetUserOrId, targetName = '') {
  if (!viewer || !Array.isArray(viewer.blockedUsers) || viewer.blockedUsers.length === 0) return false;
  const blockedSet = new Set(viewer.blockedUsers.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean));
  const candidates = [];
  if (typeof targetUserOrId === 'string') {
    candidates.push(targetUserOrId);
  } else if (targetUserOrId && typeof targetUserOrId === 'object') {
    if (targetUserOrId.id) candidates.push(targetUserOrId.id);
    if (targetUserOrId.username) candidates.push(targetUserOrId.username);
    if (targetUserOrId.displayName) candidates.push(targetUserOrId.displayName);
  }
  if (targetName) candidates.push(targetName);
  return candidates.some((c) => blockedSet.has(String(c || '').trim().toLowerCase()));
}

function handleSelfAccountDelete(req, res) {
  if (req.user.role === 'admin') {
    return res.status(400).json({ error: 'لا يمكن حذف حساب الإدارة من هذا المسار' });
  }
  const targetId = req.user.id;
  const targetUsername = String(req.user.username || '').toLowerCase();
  const targetName = String(req.user.displayName || '').toLowerCase();
  req.user.deletedAt = nowIso();
  mongoSoftDelete('users', targetId, targetId);
  db.users = db.users.filter((u) => u.id !== targetId);
  for (const u of db.users) {
    u.followers = (u.followers || []).filter((id) => id !== targetId);
    u.following = (u.following || []).filter((id) => id !== targetId);
    u.blockedUsers = (u.blockedUsers || []).filter((k) => {
      const low = String(k || '').toLowerCase();
      return low !== targetId.toLowerCase() && low !== targetUsername && low !== targetName;
    });
  }
  for (const [workKey, list] of Object.entries(db.commentsByKey || {})) {
    if (!Array.isArray(list)) continue;
    const kept = [];
    for (const c of list) {
      if (c.userId === targetId) {
        mongoSoftDelete('comments', c.id, targetId);
      } else {
        kept.push(c);
      }
    }
    db.commentsByKey[workKey] = kept;
  }
  if (req.token) db.revokedTokens.push({ token: req.token, exp: Date.now() + TOKEN_TTL_MS });
  recordAudit(req.user, 'user.self_delete', 'user', targetId);
  saveDb();
  return res.json({ ok: true, deleted: true });
}

app.delete('/api/auth/account', requireAuth, handleSelfAccountDelete);
app.delete('/api/profile', requireAuth, handleSelfAccountDelete);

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
  const canViewPrivate = Boolean(req.user && (req.user.id === target.id || req.user.role === 'admin'));
  const isPrivateRestricted = Boolean(target.isPrivate) && !canViewPrivate;
  const isBlocked = req.user ? isUserBlockedBy(req.user, target) : false;

  const publicUser = sanitizePublicUser(target);
  if (isPrivateRestricted) {
    publicUser.totalWatchMinutes = 0;
    publicUser.watchMinutes = 0;
    publicUser.favoritesCount = 0;
    publicUser.recommendationsCount = 0;
    publicUser.ratingsCount = 0;
  }

  const resolveWorks = (ids) => (ids || [])
    .map((id) => db.works.find((w) => w.id === id))
    .filter(Boolean)
    .map((w) => serializeWork(w, { includeEpisodes: false }));

  res.json({
    user: publicUser,
    isPrivate: Boolean(target.isPrivate),
    isBlocked,
    isFollowing: req.user ? (target.followers || []).includes(req.user.id) : false,
    watching: isPrivateRestricted ? [] : (target.watchHistory || []).map((h) => {
      const work = db.works.find((w) => w.id === h.workId);
      return work ? { ...h, work: serializeWork(work, { includeEpisodes: false }) } : null;
    }).filter(Boolean),
    favorites: isPrivateRestricted ? [] : resolveWorks(target.favorites),
    recommendations: isPrivateRestricted ? [] : resolveWorks(target.recommendations),
  });
});

app.get('/api/profile/:userId/followers', (req, res) => {
  const target = db.users.find((u) => u.id === req.params.userId || u.username === req.params.userId);
  if (!target) return res.status(404).json({ error: 'المستخدم غير موجود' });
  const canViewPrivate = Boolean(req.user && (req.user.id === target.id || req.user.role === 'admin'));
  if (target.isPrivate && !canViewPrivate) {
    return res.json({ total: 0, isPrivate: true, users: [] });
  }
  const users = (target.followers || [])
    .map((id) => db.users.find((u) => u.id === id))
    .filter(Boolean)
    .map(sanitizePublicUser);
  res.json({ total: users.length, users });
});

app.get('/api/profile/:userId/following', (req, res) => {
  const target = db.users.find((u) => u.id === req.params.userId || u.username === req.params.userId);
  if (!target) return res.status(404).json({ error: 'المستخدم غير موجود' });
  const canViewPrivate = Boolean(req.user && (req.user.id === target.id || req.user.role === 'admin'));
  if (target.isPrivate && !canViewPrivate) {
    return res.json({ total: 0, isPrivate: true, users: [] });
  }
  const users = (target.following || [])
    .map((id) => db.users.find((u) => u.id === id))
    .filter(Boolean)
    .map(sanitizePublicUser);
  res.json({ total: users.length, users });
});

app.patch('/api/profile/privacy', requireAuth, (req, res) => {
  if (req.body?.isPrivate === undefined) {
    return res.status(400).json({ error: 'حقل isPrivate مطلوب' });
  }
  req.user.isPrivate = Boolean(req.body.isPrivate);
  saveDb({ collection: 'users', id: req.user.id, doc: req.user });
  res.json({ ok: true, isPrivate: req.user.isPrivate, user: sanitizeUser(req.user, req.user.id) });
});

app.get('/api/users/blocked', requireAuth, (req, res) => {
  const keys = Array.isArray(req.user.blockedUsers) ? req.user.blockedUsers : [];
  const users = keys
    .map((k) => db.users.find((u) =>
      u.id === k ||
      String(u.username || '').toLowerCase() === String(k).toLowerCase() ||
      String(u.displayName || '').toLowerCase() === String(k).toLowerCase()
    ))
    .filter(Boolean)
    .map(sanitizePublicUser);
  res.json({ total: keys.length, blockedUsers: keys, users });
});

app.post('/api/users/:userId/block', requireAuth, (req, res) => {
  const rawTarget = String(req.params.userId || '').trim().slice(0, 120);
  if (!rawTarget) return res.status(400).json({ error: 'معرف المستخدم مطلوب' });
  const normalized = rawTarget.toLowerCase();
  if (
    normalized === String(req.user.id || '').toLowerCase() ||
    normalized === String(req.user.username || '').toLowerCase() ||
    normalized === String(req.user.displayName || '').toLowerCase()
  ) {
    return res.status(400).json({ error: 'لا يمكنك حظر نفسك' });
  }
  req.user.blockedUsers = Array.isArray(req.user.blockedUsers) ? req.user.blockedUsers : [];
  const existingLow = new Set(req.user.blockedUsers.map((x) => String(x).toLowerCase()));
  if (!existingLow.has(normalized)) {
    req.user.blockedUsers.push(rawTarget);
  }
  const matchedUser = db.users.find((u) =>
    u.id.toLowerCase() === normalized ||
    String(u.username || '').toLowerCase() === normalized ||
    String(u.displayName || '').toLowerCase() === normalized
  );
  if (matchedUser && !existingLow.has(matchedUser.id.toLowerCase()) && matchedUser.id.toLowerCase() !== normalized) {
    req.user.blockedUsers.push(matchedUser.id);
  }
  saveDb({ collection: 'users', id: req.user.id, doc: req.user });
  res.json({ ok: true, blocked: true, targetId: rawTarget, blockedUsers: req.user.blockedUsers });
});

app.delete('/api/users/:userId/block', requireAuth, (req, res) => {
  const rawTarget = String(req.params.userId || '').trim().slice(0, 120);
  if (!rawTarget) return res.status(400).json({ error: 'معرف المستخدم مطلوب' });
  const normalized = rawTarget.toLowerCase();
  const matchedUser = db.users.find((u) =>
    u.id.toLowerCase() === normalized ||
    String(u.username || '').toLowerCase() === normalized ||
    String(u.displayName || '').toLowerCase() === normalized
  );
  const removeSet = new Set([normalized]);
  if (matchedUser) {
    removeSet.add(String(matchedUser.id || '').toLowerCase());
    if (matchedUser.username) removeSet.add(String(matchedUser.username).toLowerCase());
    if (matchedUser.displayName) removeSet.add(String(matchedUser.displayName).toLowerCase());
  }
  req.user.blockedUsers = (req.user.blockedUsers || []).filter((k) => !removeSet.has(String(k || '').toLowerCase()));
  saveDb({ collection: 'users', id: req.user.id, doc: req.user });
  res.json({ ok: true, blocked: false, targetId: rawTarget, blockedUsers: req.user.blockedUsers });
});

app.patch('/api/profile', requireAuth, (req, res) => {
  const {
    displayName, username, bio, phone, country,
    photoUrl, coverUrl, clearPhotoUrl, clearCoverUrl,
    avatarPreset, coverPreset, avatarColorValues, isPrivate,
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
  if (isPrivate !== undefined) {
    req.user.isPrivate = Boolean(isPrivate);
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
    .map((seasonNumber) => ({ seasonNumber, seasonName: seasonNameOf(work.episodes, seasonNumber), episodesCount: map[seasonNumber] }));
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
    rating: work.rating,
    ratingCount: work.ratingCount,
    workRating: work.rating,
    workRatingCount: work.ratingCount,
  });
});

app.delete('/api/works/:workId/rate', requireAuth, (req, res) => {
  const work = db.works.find((w) => w.id === req.params.workId);
  if (!work) return res.status(404).json({ error: 'العمل غير موجود' });
  if (!isSafeKey(work.id)) return res.status(400).json({ error: 'معرف العمل غير صالح' });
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
    colorValue: req.body?.colorValue !== undefined ? Number(req.body.colorValue) : 0xFFE11D48,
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
  if (req.body?.colorValue !== undefined) list.colorValue = Number(req.body.colorValue) || 0xFFE11D48;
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
  let list = (db.commentsByKey[key] || [])
    .filter((c) => !req.user || !isUserBlockedBy(req.user, c.userId, c.authorName))
    .map((c) => serializeComment(c, key, req.user));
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
    isEdited: false,
    editedAt: null,
    parentId: req.body?.parentId ? String(req.body.parentId).trim().slice(0, 120) : null,
    replyToName: req.body?.replyToName ? String(req.body.replyToName).trim().slice(0, 80) : null,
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

app.patch('/api/works/:workKey/comments/:commentId', requireAuth, (req, res) => {
  const key = req.params.workKey;
  if (!isSafeKey(key)) return res.status(400).json({ error: 'مفتاح التعليقات غير صالح' });
  const list = db.commentsByKey[key] || [];
  const target = list.find((item) => item.id === req.params.commentId);
  if (!target) return res.status(404).json({ error: 'التعليق غير موجود' });
  if (target.userId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'غير مصرح لك بتعديل هذا التعليق' });
  }
  const text = String(req.body?.text || '').trim().slice(0, 1000);
  if (!text) return res.status(400).json({ error: 'نص التعليق مطلوب' });
  target.text = text;
  if (req.body?.isSpoiler !== undefined) target.isSpoiler = Boolean(req.body.isSpoiler);
  target.isEdited = true;
  target.editedAt = nowIso();
  mongoUpsert('comments', target.id, { ...target, workKey: key });
  saveDb();
  res.json({ comment: serializeComment(target, key, req.user) });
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

app.post('/api/reports', requireAuth, rateLimit(20, 60000), (req, res) => {
  const { targetType, targetId, targetTitle, reason, details } = req.body || {};
  const cleanType = String(targetType || '').trim().toLowerCase().slice(0, 32);
  const cleanTargetId = String(targetId || '').trim().slice(0, 120);
  if (!cleanType || !cleanTargetId) {
    return res.status(400).json({ error: 'نوع البلاغ ومعرف العنصر مطلوبان' });
  }
  const allowedTypes = new Set(['comment', 'work', 'profile', 'user', 'post', 'reply', 'server']);
  const finalType = allowedTypes.has(cleanType) ? cleanType : 'other';
  const duplicate = (db.reports || []).find((r) =>
    r.status === 'open' &&
    r.reporterId === req.user.id &&
    r.targetType === finalType &&
    r.targetId === cleanTargetId
  );
  if (duplicate) {
    return res.status(409).json({ error: 'لقد قمت بالإبلاغ عن هذا العنصر مسبقاً وهو قيد المراجعة', reportId: duplicate.id });
  }
  const report = {
    id: uid('rep'),
    targetType: finalType,
    targetId: cleanTargetId,
    targetTitle: String(targetTitle || '').trim().slice(0, 140),
    reporterId: req.user.id,
    reporterName: req.user.displayName,
    reason: String(reason || 'بلاغ مستخدم').trim().slice(0, 120),
    details: String(details || '').trim().slice(0, 500),
    status: 'open',
    createdAt: nowIso(),
  };
  db.reports.unshift(report);
  mongoUpsert('reports', report.id, report);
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
// --- 13.1.5 Seeding (بذر): bulk upsert works + episodes + player links ---
const SEED_PLAYER_SET = new Set(PLAYER_IDS);
const SEED_QUALITIES = new Set([1080, 720, 480, 360, 320, 240]);

function seedPlayerKeyValid(key) {
  // pid or pid_<quality> / pid_<quality>p ; pid itself may contain '.' (ok.ru)
  if (SEED_PLAYER_SET.has(key)) return true;
  const m = /^(.+)_(\d{3,4})p?$/.exec(key);
  return Boolean(m && SEED_PLAYER_SET.has(m[1]) && SEED_QUALITIES.has(Number(m[2])));
}

function seedCleanUrlMap(map, ctx, errors, counts) {
  const out = {};
  if (map == null) return out;
  if (typeof map !== 'object' || Array.isArray(map)) {
    errors.push({ ...ctx, message: 'playerUrls/downloadUrls يجب أن تكون كائناً' });
    return out;
  }
  for (const [k, v] of Object.entries(map)) {
    const key = String(k).trim();
    if (!seedPlayerKeyValid(key)) {
      counts.linksSkipped += 1;
      errors.push({ ...ctx, message: `معرف مشغل غير معروف: ${key}` });
      continue;
    }
    if (typeof v !== 'string' || !v.trim()) {
      counts.linksSkipped += 1;
      errors.push({ ...ctx, message: `رابط فارغ للمشغل: ${key}` });
      continue;
    }
    out[key] = v.trim();
  }
  return out;
}

function seedCleanServers(list, ctx, errors, counts) {
  const out = [];
  if (list == null) return out;
  if (!Array.isArray(list)) {
    errors.push({ ...ctx, message: 'servers يجب أن تكون قائمة' });
    return out;
  }
  for (const s of list) {
    if (!s || typeof s !== 'object') {
      counts.serversSkipped += 1;
      errors.push({ ...ctx, message: 'سيرفر غير صالح' });
      continue;
    }
    const playerId = String(s.playerId || '').trim();
    if (playerId && !SEED_PLAYER_SET.has(playerId)) {
      counts.serversSkipped += 1;
      errors.push({ ...ctx, message: `معرف مشغل غير معروف في السيرفرات: ${playerId}` });
      continue;
    }
    const url = String(s.url || '').trim();
    const downloadUrl = String(s.downloadUrl || '').trim();
    if (!url && !downloadUrl) {
      counts.serversSkipped += 1;
      errors.push({ ...ctx, message: 'سيرفر بلا رابط مشاهدة أو تحميل' });
      continue;
    }
    out.push({
      id: s.id && isSafeKey(s.id) ? String(s.id) : uid('srv'),
      name: String(s.name || playerId || 'سيرفر').trim().slice(0, 80),
      quality: String(s.quality || '1080p').trim().slice(0, 20),
      url,
      playerId,
      downloadUrl,
      isWebEmbed: Boolean(s.isWebEmbed),
      referer: String(s.referer || '').trim(),
    });
  }
  return out;
}

function seedNormTitle(t) {
  return String(t || '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

const AR_SEASON_ORDINALS = {
  'الاول': 1, 'الأول': 1, 'اول': 1, 'أول': 1,
  'الثاني': 2, 'ثاني': 2,
  'الثالث': 3, 'ثالث': 3,
  'الرابع': 4, 'رابع': 4,
  'الخامس': 5, 'خامس': 5,
  'السادس': 6, 'سادس': 6,
  'السابع': 7, 'سابع': 7,
  'الثامن': 8, 'ثامن': 8,
  'التاسع': 9, 'تاسع': 9,
  'العاشر': 10, 'عاشر': 10,
};

function seedExtractTitleAndSeason(rawTitle) {
  const clean = String(rawTitle || '').trim().replace(/\s+/g, ' ');
  if (!clean) return { baseTitle: '', seasonNumber: null };

  const patterns = [
    // English: "Title Season 2", "Title - Season 15", "Title: S2", "Title S03"
    /^(.*?)[\s:\-–—]+(?:season|s)\s*0*(\d+)$/i,
    // English ordinal: "Title 2nd Season", "Title 3rd Season", "Title 12th Season"
    /^(.*?)[\s:\-–—]+0*(\d+)(?:st|nd|rd|th)\s+season$/i,
    // English Part / Cour: "Title Part 2"
    /^(.*?)[\s:\-–—]+(?:part|cour)\s*0*(\d+)$/i,
    // Arabic numeric: "الاسم الموسم 2", "الاسم - موسم 12", "الاسم الجزء 3"
    /^(.*?)[\s:\-–—]+(?:ال)?(?:موسم|جزء)\s*0*(\d+)$/i,
  ];
  for (const re of patterns) {
    const m = clean.match(re);
    if (m && m[1] && m[1].trim()) {
      const sn = Number(m[2]);
      if (Number.isSafeInteger(sn) && sn >= 1) {
        return { baseTitle: m[1].trim(), seasonNumber: sn };
      }
    }
  }

  // Arabic ordinal words: "الاسم الموسم الثاني", "الاسم الجزء الثالث"
  const arOrdMatch = clean.match(/^(.*?)[\s:\-–—]+(?:ال)?(?:موسم|جزء)\s+([^\s]+)$/);
  if (arOrdMatch && arOrdMatch[1] && arOrdMatch[1].trim()) {
    const word = seedNormTitle(arOrdMatch[2]);
    const sn = AR_SEASON_ORDINALS[word] || AR_SEASON_ORDINALS[arOrdMatch[2]];
    if (sn) {
      return { baseTitle: arOrdMatch[1].trim(), seasonNumber: sn };
    }
  }

  return { baseTitle: clean, seasonNumber: null };
}

function seedParsePositiveSeason(val) {
  if (val === undefined || val === null || val === '') return null;
  if (typeof val === 'number') {
    return Number.isSafeInteger(val) && val >= 1 ? val : NaN;
  }
  const str = String(val).trim();
  if (/^\d+$/.test(str)) {
    const n = Number(str);
    return Number.isSafeInteger(n) && n >= 1 ? n : NaN;
  }
  const norm = seedNormTitle(str);
  if (AR_SEASON_ORDINALS[norm]) return AR_SEASON_ORDINALS[norm];
  const m = str.match(/(\d+)/);
  if (m) {
    const n = Number(m[1]);
    return Number.isSafeInteger(n) && n >= 1 ? n : NaN;
  }
  return NaN;
}

app.post('/api/admin/seed', requireAdmin, (req, res) => {
  const body = req.body || {};
  let inputWorks = null;
  if (Array.isArray(body)) inputWorks = body;
  else if (Array.isArray(body.works)) inputWorks = body.works;
  else if (body && typeof body === 'object' && (body.title || body.titleAr || body.titleEn || body.name || body.id || Array.isArray(body.episodes) || Array.isArray(body.seasons))) inputWorks = [body];
  if (!inputWorks || inputWorks.length === 0) {
    return res.status(400).json({ error: 'أرسل {works:[...]} أو عملاً واحداً' });
  }
  if (inputWorks.length > 1000) {
    return res.status(400).json({ error: 'الحد الأقصى 1000 عمل في البذرة الواحدة' });
  }
  const globalReplace = Boolean(body.replace);
  const counts = {
    worksCreated: 0, worksUpdated: 0, worksSkipped: 0,
    seasonsAdded: 0,
    episodesCreated: 0, episodesUpdated: 0, episodesSkipped: 0,
    linksApplied: 0, linksSkipped: 0, serversApplied: 0, serversSkipped: 0,
  };
  const errors = [];
  const results = [];

  // Indexes built once: matches exact titles AND base titles (without season suffixes).
  const byId = new Map();
  const byTitle = new Map();
  const registerWorkTitles = (w) => {
    for (const raw of [w.titleAr, w.titleEn]) {
      if (!raw) continue;
      const k = seedNormTitle(raw);
      if (k && !byTitle.has(k)) byTitle.set(k, w);
      const extracted = seedExtractTitleAndSeason(raw);
      const bk = seedNormTitle(extracted.baseTitle);
      if (bk && !byTitle.has(bk)) byTitle.set(bk, w);
    }
  };
  for (const w of db.works) {
    byId.set(w.id, w);
    registerWorkTitles(w);
  }
  const epIndexByWork = new Map();
  const epIndexFor = (work) => {
    let idx = epIndexByWork.get(work.id);
    if (!idx) {
      idx = new Map();
      for (const ep of work.episodes || []) {
        idx.set(`${Number(ep.seasonNumber || 1)}:${Number(ep.number)}`, ep);
      }
      epIndexByWork.set(work.id, idx);
    }
    return idx;
  };

  const pick = (obj, ...names) => {
    for (const n of names) if (obj[n] !== undefined) return obj[n];
    return undefined;
  };

  for (const input of inputWorks) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      counts.worksSkipped += 1;
      errors.push({ work: '', message: 'عمل غير صالح' });
      continue;
    }

    const rawPrimaryTitle = String(pick(input, 'title', 'titleAr', 'name', 'titleEn') || '').trim();
    const rawTitleEn = input.titleEn !== undefined ? String(input.titleEn || '').trim() : '';
    const extractedPrimary = seedExtractTitleAndSeason(rawPrimaryTitle);
    const extractedEn = seedExtractTitleAndSeason(rawTitleEn);
    const titleHadSeasonSuffix = Boolean(extractedPrimary.seasonNumber || extractedEn.seasonNumber);
    const inferredSeasonFromTitle = extractedPrimary.seasonNumber || extractedEn.seasonNumber || null;

    const cleanBaseTitle = extractedPrimary.baseTitle || rawPrimaryTitle;
    const cleanBaseTitleEn = extractedEn.baseTitle || rawTitleEn;

    const type = input.type === undefined ? 'anime' : String(input.type);
    if (!['anime', 'series', 'movie'].includes(type)) {
      counts.worksSkipped += 1;
      errors.push({ work: cleanBaseTitle, message: `نوع عمل غير معروف: ${type}` });
      results.push({ id: null, titleAr: cleanBaseTitle, status: 'skipped', totalSeasons: 0, seasonsAdded: [], episodes: { created: 0, updated: 0, skipped: 0 } });
      continue;
    }

    // Match existing work by ID, exact normalized title, or stripped base anime title
    let work = null;
    if (input.id && byId.has(String(input.id))) {
      work = byId.get(String(input.id));
    } else {
      const candidateTitles = [
        rawPrimaryTitle,
        input.titleAr,
        input.titleEn,
        input.name,
        cleanBaseTitle,
        cleanBaseTitleEn,
      ];
      for (const cand of candidateTitles) {
        const k = seedNormTitle(cand);
        if (k && byTitle.has(k)) {
          work = byTitle.get(k);
          break;
        }
      }
    }

    if (!work && !cleanBaseTitle) {
      counts.worksSkipped += 1;
      errors.push({ work: '', message: 'اسم العمل مطلوب لإنشاء عمل جديد' });
      results.push({ id: null, titleAr: '', status: 'skipped', totalSeasons: 0, seasonsAdded: [], episodes: { created: 0, updated: 0, skipped: 0 } });
      continue;
    }

    const isNewWork = !work;
    if (isNewWork) {
      const id = input.id && isSafeKey(input.id) && !byId.has(String(input.id)) ? String(input.id) : uid('work');
      work = {
        id, type,
        titleAr: cleanBaseTitle.slice(0, 140),
        titleEn: (cleanBaseTitleEn || cleanBaseTitle).slice(0, 140),
        overviewAr: '', posterUrl: '', bannerUrl: '',
        year: new Date().getFullYear(), rating: 8.0, ratingCount: 0, views: 0, likes: 0,
        genres: [], isFeatured: false, isOngoing: true, isUpcoming: false, isDubbed: false,
        comingSoonLabelAr: null, releaseDayAr: null, releaseTimeAr: null,
        episodes: [], createdAt: nowIso(),
      };
      db.works.unshift(work);
      byId.set(work.id, work);
    }

    // Work fields: update only what was sent, preserving existing clean title when matched via season suffix
    const setStr = (field, value, max) => {
      if (value !== undefined) work[field] = String(value ?? '').trim().slice(0, max);
    };
    if (input.type !== undefined) work.type = type;
    if (isNewWork || !titleHadSeasonSuffix) {
      if (pick(input, 'title', 'titleAr', 'name') !== undefined) {
        work.titleAr = cleanBaseTitle.slice(0, 140) || work.titleAr;
      }
      if (input.titleEn !== undefined) {
        work.titleEn = cleanBaseTitleEn.slice(0, 140) || work.titleEn;
      }
    }
    if (!work.titleEn) work.titleEn = work.titleAr;
    setStr('overviewAr', pick(input, 'overviewAr', 'overview'), 2000);
    setStr('posterUrl', input.posterUrl, 2000);
    setStr('bannerUrl', pick(input, 'bannerUrl', 'backdropUrl'), 2000);
    if (!work.bannerUrl) work.bannerUrl = work.posterUrl || '';
    if (input.year !== undefined) work.year = Number(input.year) || work.year;
    if (input.rating !== undefined) work.rating = clamp(Number(input.rating) || 0, 0, 10);
    if (Array.isArray(input.genres)) {
      work.genres = input.genres.map((g) => String(g).trim()).filter(Boolean);
    } else if (typeof input.genres === 'string') {
      work.genres = input.genres.split(',').map((g) => g.trim()).filter(Boolean);
    }
    const setBool = (field, value) => { if (value !== undefined) work[field] = Boolean(value); };
    setBool('isFeatured', pick(input, 'featured', 'isFeatured'));
    setBool('isOngoing', pick(input, 'ongoing', 'isOngoing'));
    setBool('isUpcoming', pick(input, 'upcoming', 'isUpcoming'));
    setBool('isDubbed', pick(input, 'dubbed', 'isDubbed'));
    const coming = pick(input, 'comingSoonLabel', 'comingSoonLabelAr');
    if (coming !== undefined) work.comingSoonLabelAr = coming ? String(coming) : null;
    else if (work.isUpcoming && !work.comingSoonLabelAr) work.comingSoonLabelAr = 'قريباً';
    const day = pick(input, 'releaseDay', 'releaseDayAr');
    if (day !== undefined) work.releaseDayAr = day ? String(day) : null;
    const time = pick(input, 'releaseTime', 'releaseTimeAr');
    if (time !== undefined) work.releaseTimeAr = time ? String(time) : null;

    registerWorkTitles(work);
    if (isNewWork) counts.worksCreated += 1; else counts.worksUpdated += 1;

    work.episodes = work.episodes || [];
    const existingSeasonsBefore = new Set(work.episodes.map((e) => Number(e.seasonNumber || 1)));

    const workResult = {
      id: work.id, titleAr: work.titleAr,
      status: isNewWork ? 'created' : 'updated',
      totalSeasons: existingSeasonsBefore.size,
      seasonsAdded: [],
      episodes: { created: 0, updated: 0, skipped: 0 },
    };
    results.push(workResult);

    const replace = input.replace !== undefined ? Boolean(input.replace) : globalReplace;
    const workDefaultSeasonRaw = pick(input, 'seasonNumber', 'season', 'season_number');
    const workDefaultSeason = workDefaultSeasonRaw !== undefined
      ? seedParsePositiveSeason(workDefaultSeasonRaw)
      : (inferredSeasonFromTitle || 1);

    // Flatten both `seasons: [{ seasonNumber, episodes }]` and flat `episodes: [...]`
    const normalizedInputEpisodes = [];
    if (Array.isArray(input.seasons)) {
      for (const sObj of input.seasons) {
        if (!sObj || typeof sObj !== 'object') continue;
        const sNumRaw = pick(sObj, 'seasonNumber', 'season', 'number', 'season_number');
        const sNum = sNumRaw !== undefined ? seedParsePositiveSeason(sNumRaw) : workDefaultSeason;
        const sNameRaw = pick(sObj, 'seasonName', 'season_name');
        const sName = sNameRaw !== undefined ? cleanSeasonName(sNameRaw) : undefined;
        const sEps = Array.isArray(sObj.episodes) ? sObj.episodes : [];
        for (const ein of sEps) {
          if (!ein || typeof ein !== 'object') {
            normalizedInputEpisodes.push({ __raw: ein, __season: sNum, __seasonName: sName });
          } else {
            const epSeasonRaw = pick(ein, 'seasonNumber', 'season', 'season_number');
            const finalSeason = epSeasonRaw !== undefined ? seedParsePositiveSeason(epSeasonRaw) : sNum;
            normalizedInputEpisodes.push({ __raw: ein, __season: finalSeason, __seasonName: sName });
          }
        }
      }
    }
    if (Array.isArray(input.episodes)) {
      for (const ein of input.episodes) {
        if (!ein || typeof ein !== 'object') {
          normalizedInputEpisodes.push({ __raw: ein, __season: workDefaultSeason });
        } else {
          const epSeasonRaw = pick(ein, 'seasonNumber', 'season', 'season_number');
          const finalSeason = epSeasonRaw !== undefined ? seedParsePositiveSeason(epSeasonRaw) : workDefaultSeason;
          normalizedInputEpisodes.push({ __raw: ein, __season: finalSeason });
        }
      }
    }

    const epIdx = epIndexFor(work);
    const addedSeasonsSet = new Set();

    for (const wrapped of normalizedInputEpisodes) {
      const ein = wrapped.__raw;
      const seasonNumber = wrapped.__season;
      const number = Number(pick(ein || {}, 'number', 'episode', 'episodeNumber'));
      const epLabel = `موسم ${seasonNumber} حلقة ${ein?.number ?? ein?.episode ?? ''}`;
      if (!ein || typeof ein !== 'object' || !Number.isSafeInteger(number) || number < 1 ||
          !Number.isSafeInteger(seasonNumber) || seasonNumber < 1) {
        counts.episodesSkipped += 1;
        workResult.episodes.skipped += 1;
        errors.push({ work: work.titleAr, episode: epLabel, message: 'رقم موسم أو حلقة غير صالح (يجب أن يكون رقماً صحيحاً أكبر من 0)' });
        continue;
      }
      const ctx = { work: work.titleAr, episode: epLabel };
      const epReplace = ein.replace !== undefined ? Boolean(ein.replace) : replace;
      const playerUrls = seedCleanUrlMap(ein.playerUrls, ctx, errors, counts);
      const downloadUrls = seedCleanUrlMap(ein.downloadUrls, ctx, errors, counts);
      const servers = seedCleanServers(ein.servers, ctx, errors, counts);

      let ep = epIdx.get(`${seasonNumber}:${number}`) || null;
      const isNewEp = !ep;
      if (isNewEp) {
        ep = {
          id: ein.id && isSafeKey(ein.id) ? String(ein.id) : uid('ep'),
          seasonNumber, number,
          titleAr: `الحلقة ${number}`, durationMin: 24, thumbnailUrl: '',
          introStartSec: 0, introEndSec: 85, subtitles: [],
          playerUrls: {}, downloadUrls: {}, isNew: false, servers: [], seasonName: '',
        };
        work.episodes.push(ep);
        epIdx.set(`${seasonNumber}:${number}`, ep);
        if (!existingSeasonsBefore.has(seasonNumber) && !addedSeasonsSet.has(seasonNumber)) {
          addedSeasonsSet.add(seasonNumber);
          counts.seasonsAdded += 1;
        }
      }
      if (ein.titleAr !== undefined || ein.title !== undefined) {
        ep.titleAr = String(ein.titleAr ?? ein.title).trim() || ep.titleAr;
      }
      if (ein.durationMin !== undefined) ep.durationMin = Number(ein.durationMin) || ep.durationMin;
      if (ein.thumbnailUrl !== undefined) ep.thumbnailUrl = String(ein.thumbnailUrl);
      if (ein.introStartSec !== undefined) ep.introStartSec = Number(ein.introStartSec) || 0;
      if (ein.introEndSec !== undefined) ep.introEndSec = Number(ein.introEndSec) || 0;
      if (Array.isArray(ein.subtitles)) ep.subtitles = ein.subtitles;
      if (ein.isNew !== undefined) ep.isNew = Boolean(ein.isNew);
      // seasonName: على الحلقة يغلب اسم كائن الموسم؛ غيابهما لا يمس الاسم
      // المحفوظ ولا الروابط (إعادة بذر الاسم فقط آمنة).
      const epSeasonNameRaw = pick(ein, 'seasonName', 'season_name');
      if (epSeasonNameRaw !== undefined) ep.seasonName = cleanSeasonName(epSeasonNameRaw);
      else if (wrapped.__seasonName !== undefined) ep.seasonName = wrapped.__seasonName;

      ep.playerUrls = ep.playerUrls || {};
      ep.downloadUrls = ep.downloadUrls || {};
      ep.servers = ep.servers || [];
      if (epReplace) {
        if (ein.playerUrls !== undefined) ep.playerUrls = { ...playerUrls };
        if (ein.downloadUrls !== undefined) ep.downloadUrls = { ...downloadUrls };
        if (ein.servers !== undefined) ep.servers = servers;
      } else {
        Object.assign(ep.playerUrls, playerUrls);
        Object.assign(ep.downloadUrls, downloadUrls);
        const srvKey = (s) => s.id && ep.servers.some((x) => x.id === s.id)
          ? `id:${s.id}`
          : `${s.playerId}|${s.quality}|${s.name}`;
        const existing = new Map(ep.servers.map((s) => [`${s.playerId || ''}|${s.quality || ''}|${s.name || ''}`, s]));
        const bySrvId = new Map(ep.servers.map((s) => [s.id, s]));
        for (const srv of servers) {
          const found = bySrvId.get(srv.id) || existing.get(srvKey(srv).replace(/^id:/, ''));
          if (found) Object.assign(found, { ...srv, id: found.id });
          else {
            ep.servers.push(srv);
            existing.set(`${srv.playerId}|${srv.quality}|${srv.name}`, srv);
            bySrvId.set(srv.id, srv);
          }
        }
      }
      counts.linksApplied += Object.keys(playerUrls).length + Object.keys(downloadUrls).length;
      counts.serversApplied += servers.length;
      if (isNewEp) { counts.episodesCreated += 1; workResult.episodes.created += 1; }
      else { counts.episodesUpdated += 1; workResult.episodes.updated += 1; }
    }

    work.episodes.sort((a, b) =>
      Number(a.seasonNumber || 1) - Number(b.seasonNumber || 1) || Number(a.number) - Number(b.number));
    workResult.seasonsAdded = Array.from(addedSeasonsSet).sort((a, b) => a - b);
    workResult.totalSeasons = new Set(work.episodes.map((e) => Number(e.seasonNumber || 1))).size;
  }

  recordAudit(req.user, 'admin.seed', 'catalog', null, { ...counts, replace: globalReplace });
  saveDb();
  res.json({ ok: true, replace: globalReplace, counts, results, errors });
});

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
  const unifiedTitle = String(b.titleAr || b.title || b.titleEn || '').trim().slice(0, 140);
  if (!unifiedTitle || !b.type) return res.status(400).json({ error: 'اسم العمل ونوعه مطلوبان' });
  const id = b.id && isSafeKey(b.id) ? String(b.id) : uid('work');
  if (db.works.some((w) => w.id === id)) return res.status(409).json({ error: 'معرف العمل مستخدم بالفعل' });

  const work = {
    id,
    type: ['anime', 'series', 'movie'].includes(b.type) ? b.type : 'anime',
    titleAr: unifiedTitle,
    titleEn: String(b.titleEn || unifiedTitle).trim().slice(0, 140),
    overviewAr: String(b.overviewAr || '').trim().slice(0, 2000),
    posterUrl: String(b.posterUrl || '').trim(),
    bannerUrl: String(b.bannerUrl || b.backdropUrl || b.posterUrl || '').trim(),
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
  if (b.title !== undefined && b.titleAr === undefined) {
    const cleanTitle = String(b.title).trim().slice(0, 140);
    if (cleanTitle) {
      work.titleAr = cleanTitle;
      if (b.titleEn === undefined) work.titleEn = cleanTitle;
    }
  }
  if (b.titleAr !== undefined) work.titleAr = String(b.titleAr).trim().slice(0, 140);
  if (b.titleEn !== undefined) work.titleEn = String(b.titleEn).trim().slice(0, 140);
  if (b.overviewAr !== undefined) work.overviewAr = String(b.overviewAr).trim().slice(0, 2000);
  if (b.posterUrl !== undefined) work.posterUrl = String(b.posterUrl).trim();
  if (b.bannerUrl !== undefined) work.bannerUrl = String(b.bannerUrl).trim();
  else if (b.backdropUrl !== undefined) work.bannerUrl = String(b.backdropUrl).trim();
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
    if (key === workId || key.startsWith(`${workId}::`)) {
      for (const c of db.commentsByKey[key] || []) {
        mongoSoftDelete('comments', c.id, req.user.id);
      }
      delete db.commentsByKey[key];
    }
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
    seasonName: cleanSeasonName(b.seasonName ?? b.season_name),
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
  if (b.seasonName !== undefined || b.season_name !== undefined) ep.seasonName = cleanSeasonName(b.seasonName ?? b.season_name);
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
      if (c.userId === u.id) comments.push({ workKey, ...serializeComment(c, workKey, req.user) });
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
  mongoSoftDelete('community_posts', req.params.postId, req.user.id);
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
  mongoSoftDelete('broadcast_logs', req.params.id, req.user.id);
  recordAudit(req.user, 'broadcast.delete', 'broadcast', req.params.id);
  saveDb();
  res.json({ ok: true, deleted: true });
});

app.delete('/api/admin/notifications/broadcast', requireAdmin, (req, res) => {
  for (const b of db.broadcastLogs || []) {
    mongoSoftDelete('broadcast_logs', b.id, req.user.id);
  }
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
    if (db.commentsByKey[workKey].length < before) {
      mongoSoftDelete('comments', commentId, req.user.id);
      deleted += before - db.commentsByKey[workKey].length;
    }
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
  mongoSoftDelete('comments', req.params.commentId, req.user.id);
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
  mongoUpsert('reports', rep.id, rep);
  recordAudit(req.user, 'report.update', 'report', rep.id, { status });
  saveDb();
  res.json({ report: rep });
});

app.delete('/api/admin/reports/:reportId', requireAdmin, (req, res) => {
  const idx = (db.reports || []).findIndex((r) => r.id === req.params.reportId);
  if (idx === -1) return res.status(404).json({ error: 'البلاغ غير موجود' });
  db.reports.splice(idx, 1);
  mongoSoftDelete('reports', req.params.reportId, req.user.id);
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
  const sanitizedExport = {
    ...db,
    revokedTokens: [],
    passwordResets: [],
    users: (db.users || []).map(({ passwordHash, ...rest }) => rest),
  };
  res.json(sanitizedExport);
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
  try {
    const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    db = normalizeDbObject(parsed);
    persistDbSync(db);
    recordAudit(req.user, 'system.db_restore', 'system', filename);
    res.json({ ok: true, restoredFrom: filename });
  } catch (err) {
    return res.status(400).json({ error: 'ملف النسخة الاحتياطية تالف أو غير صالح' });
  }
});

app.post('/api/admin/system/db/reset', requireAdmin, (req, res) => {
  if (req.body?.confirm !== 'RESET_ANIVIO_DB') {
    return res.status(400).json({ error: 'يرجى تمرير confirm: "RESET_ANIVIO_DB" للتأكيد' });
  }
  db = createInitialDb();
  persistDbSync(db);
  res.json({ ok: true, reset: true });
});

app.post('/api/admin/restore/:collection/:id', requireAdmin, async (req, res) => {
  try {
    const allowed = new Set(['users', 'works', 'comments', 'community_posts', 'community_polls', 'reports']);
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
    return res.json({ ok: true, restored: true, collection: col, id });
  } catch (err) {
    console.error('[Anivio Restore Error]', err);
    return res.status(500).json({ error: 'فشلت استعادة العنصر' });
  }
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

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Anivio] API Server v${db.meta.apiVersion} listening on port ${PORT}`);
    connectMongoWithRetry();
  });
}

module.exports = app;