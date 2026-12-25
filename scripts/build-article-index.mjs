#!/usr/bin/env node
/**
 * Htet Official — Static Article Index & Lazy-Load Partition Generator
 *
 * Splits monolithic `data/articles.json` (~2.6 MB) into:
 *   1. `data/articles-index.json` (~65 KB) for instant listing, search, cards & filters
 *   2. `data/articles/<id>.json` per-article full payload for on-demand Reader loading
 * Also ensures normalized academic metadata defaults (ORCID, License, Review Status, Version, Original Language).
 */
import fs from 'node:fs';
import path from 'node:path';
import { normalizeAcademicMetadata, toArticleIndexRecord } from '../cloudflare/modules/academic-seo.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const ARTICLES_PATH = path.join(ROOT, 'data', 'articles.json');
const INDEX_PATH = path.join(ROOT, 'data', 'articles-index.json');
const PER_DIR = path.join(ROOT, 'data', 'articles');

const raw = JSON.parse(fs.readFileSync(ARTICLES_PATH, 'utf8'));
if (!Array.isArray(raw)) {
  throw new Error('data/articles.json must contain a JSON array');
}

fs.mkdirSync(PER_DIR, { recursive: true });

const expectedFiles = new Set();
const enrichedFull = raw.map((orig) => {
  const acad = normalizeAcademicMetadata(orig);
  const full = {
    ...orig,
    orcid: orig.orcid || acad.orcid,
    license: orig.license || acad.license,
    peerReviewStatus: orig.peerReviewStatus || acad.peerReviewStatus,
    version: orig.version || acad.version,
    originalLang: orig.originalLang || acad.originalLang,
    collection: orig.collection || acad.collection,
    isResearch: orig.isResearch !== undefined ? orig.isResearch : acad.isResearch,
    humanReviewed: orig.humanReviewed !== undefined ? orig.humanReviewed : true,
    langs: acad.availableLangs
  };
  const safeId = String(full.id || '').trim();
  if (!safeId || safeId.includes('/') || safeId.includes('..')) {
    throw new Error(`Invalid article id: ${safeId}`);
  }
  const fname = `${safeId}.json`;
  expectedFiles.add(fname);
  fs.writeFileSync(path.join(PER_DIR, fname), JSON.stringify(full, null, 2) + '\n', 'utf8');
  return full;
});

// Prune stale per-article files if any article was removed
for (const existing of fs.readdirSync(PER_DIR)) {
  if (existing.endsWith('.json') && !expectedFiles.has(existing)) {
    fs.unlinkSync(path.join(PER_DIR, existing));
  }
}

const indexList = enrichedFull.map(toArticleIndexRecord);
fs.writeFileSync(ARTICLES_PATH, JSON.stringify(enrichedFull, null, 2) + '\n', 'utf8');
fs.writeFileSync(INDEX_PATH, JSON.stringify(indexList, null, 2) + '\n', 'utf8');

const fullSizeKb = (fs.statSync(ARTICLES_PATH).size / 1024).toFixed(1);
const indexSizeKb = (fs.statSync(INDEX_PATH).size / 1024).toFixed(1);
console.log(`Built ${indexList.length} per-article files in data/articles/`);
console.log(`data/articles.json: ${fullSizeKb} KB -> data/articles-index.json: ${indexSizeKb} KB`);
