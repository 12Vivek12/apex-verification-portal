const express = require('express');
const path = require('path');
const fs = require('fs');
const { createClient } = require('@supabase/supabase-js');
const QRCode = require('qrcode');
const { Jimp } = require('jimp');
const { PDFDocument, rgb, StandardFonts } = require('pdf-lib');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PIN = process.env.ADMIN_PIN || '1234';

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_KEY = process.env.SUPABASE_KEY || '';
const USE_SUPABASE = Boolean(SUPABASE_URL && SUPABASE_KEY);
const supabase = USE_SUPABASE ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;
const STORAGE_BUCKET = 'portal-files';
const TEMPLATE_STORAGE_KEY = 'templates/template.pdf';

const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const TEMPLATE_PDF_PATH = path.join(DATA_DIR, 'template.pdf');

if (!USE_SUPABASE) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

const DEFAULT_STORE = {
  settings: {
    companyName: 'Apex Talent Solutions',
    companyTagline: 'Official Verification Portal',
    authorityText:
      'The official authority to verify the digital documents issued by Apex Talent Solutions.',
    signatoryName: 'HR & Recruitment Department',
    companyLogo: '',
    pageTitle: 'Verification Details',
    downloadBtnText: 'Download',
    publicBaseUrl: ''
  },
  documents: [
    {
      id: '290641606',
      type: 'eVISA',
      typeAr: 'تأشيرة إلكترونية',
      documentVersion: '2.0',
      status: 'active',
      statusEn: 'Valid document',
      statusAr: 'الوثيقة صالحة',
      visaNumber: '290641606',
      periodOfStay: '0',
      visaIssue: 'إدارة عمل محافظة العاصمة',
      sponsor: 'شركة دانة نجد لتوصيل الطلبات الاستهلاكية',
      passportExpiryDate: '2035-10-27',
      passportIssueDate: '2025-10-28',
      passportType: 'Normal',
      passportTypeAr: 'عادي',
      passportNumber: 'DD962069',
      expiryDateResident: '2027-02-09',
      birthDate: '1994-07-24',
      gender: 'Male',
      genderAr: 'ذكر',
      candidateName: 'VIVEK KUMAR SINGH',
      candidateNameAr: 'فيفيك كومار سنغ',
      nationality: 'INDIA',
      nationalityAr: 'الهند',
      reference: '392226059',
      validUntil: '2027-02-09',
      issueDate: '2026-11-10',
      visaType: 'Private Sector Work Visa',
      visaTypeAr: 'سمة دخول عمل أهلي',
      designation: 'DRIVER',
      designationAr: 'سائق/دراجة نارية',
      embassyStatus: 'Approved by the Embassy',
      department: '',
      remarks: '',
      extraFields: [],
      createdAt: '2026-11-10T10:00:00.000Z',
      updatedAt: '2026-11-10T10:00:00.000Z'
    },
    {
      id: 'DOC-2026-0001',
      type: 'Offer Letter',
      typeAr: 'خطاب عرض عمل',
      documentVersion: '2.0',
      status: 'active',
      statusEn: 'Valid document',
      statusAr: 'الوثيقة صالحة',
      visaNumber: '',
      periodOfStay: '',
      visaIssue: '',
      sponsor: 'Apex Talent Solutions Pvt. Ltd.',
      passportExpiryDate: '',
      passportIssueDate: '',
      passportType: '',
      passportTypeAr: '',
      passportNumber: '',
      expiryDateResident: '',
      birthDate: '1996-05-14',
      gender: 'Male',
      genderAr: 'ذكر',
      candidateName: 'RAHUL SHARMA',
      candidateNameAr: 'راهول شارما',
      nationality: 'INDIA',
      nationalityAr: 'الهند',
      reference: 'REF-98220059',
      validUntil: '2027-01-15',
      issueDate: '2026-12-20',
      visaType: 'Full-Time Employment',
      visaTypeAr: 'توظيف بدوام كامل',
      designation: 'Software Engineer',
      designationAr: 'مهندس برمجيات',
      embassyStatus: 'Verified by HR Department',
      department: 'Engineering',
      remarks: '',
      extraFields: [],
      createdAt: '2026-12-20T10:00:00.000Z',
      updatedAt: '2026-12-20T10:00:00.000Z'
    }
  ]
};

function readLocalStore() {
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify(DEFAULT_STORE, null, 2));
    return JSON.parse(JSON.stringify(DEFAULT_STORE));
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    return JSON.parse(JSON.stringify(DEFAULT_STORE));
  }
}

function writeLocalStore(data) {
  const tmpPath = STORE_PATH + '.tmp';
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2));
  fs.renameSync(tmpPath, STORE_PATH);
}

let cachedSettingsState = null;
let cachedSettingsAt = 0;
const SETTINGS_CACHE_TTL_MS = 10000;

async function readSettingsOnly() {
  if (!USE_SUPABASE) {
    const local = readLocalStore();
    return { settings: local.settings, template: local.template };
  }

  const now = Date.now();
  if (cachedSettingsState && now - cachedSettingsAt < SETTINGS_CACHE_TTL_MS) {
    return cachedSettingsState;
  }

  const { data: settingsRow, error } = await supabase
    .from('portal_settings')
    .select('settings, template')
    .eq('id', 'default')
    .maybeSingle();
  if (error) throw error;

  if (!settingsRow) {
    const full = await readStore();
    return { settings: full.settings, template: full.template };
  }

  cachedSettingsState = {
    settings: { ...DEFAULT_STORE.settings, ...(settingsRow.settings || {}) },
    template: settingsRow.template || undefined
  };
  cachedSettingsAt = now;
  return cachedSettingsState;
}

async function findDocumentById(docId) {
  const cleanId = String(docId || '').trim().toUpperCase();
  if (!cleanId) return null;
  if (!USE_SUPABASE) {
    const local = readLocalStore();
    return local.documents.find((d) => d.id.toUpperCase() === cleanId) || null;
  }

  const { data, error } = await supabase
    .from('documents')
    .select('data')
    .ilike('id', cleanId)
    .maybeSingle();
  if (error) throw error;
  return data ? data.data : null;
}

async function readStore() {
  if (!USE_SUPABASE) {
    return readLocalStore();
  }

  const [
    { data: settingsRow, error: sErr },
    { data: docRows, error: dErr }
  ] = await Promise.all([
    supabase.from('portal_settings').select('settings, template').eq('id', 'default').maybeSingle(),
    supabase.from('documents').select('data').order('created_at', { ascending: false })
  ]);
  if (sErr) throw sErr;
  if (dErr) throw dErr;

  if (!settingsRow) {
    const seed = JSON.parse(JSON.stringify(DEFAULT_STORE));
    await supabase.from('portal_settings').upsert({
      id: 'default',
      settings: seed.settings,
      template: null,
      updated_at: new Date().toISOString()
    });
    if (seed.documents.length > 0) {
      await supabase.from('documents').upsert(
        seed.documents.map((d) => ({
          id: d.id,
          data: d,
          created_at: d.createdAt || new Date().toISOString(),
          updated_at: d.updatedAt || new Date().toISOString()
        }))
      );
    }
    cachedSettingsState = { settings: seed.settings, template: undefined };
    cachedSettingsAt = Date.now();
    return seed;
  }

  const settings = { ...DEFAULT_STORE.settings, ...(settingsRow.settings || {}) };
  const template = settingsRow.template || undefined;
  cachedSettingsState = { settings, template };
  cachedSettingsAt = Date.now();

  return {
    settings,
    template,
    documents: (docRows || []).map((r) => r.data)
  };
}

async function saveSettingsAndTemplate(store) {
  cachedSettingsState = null;
  cachedSettingsAt = 0;
  if (!USE_SUPABASE) {
    writeLocalStore(store);
    return;
  }
  const { error } = await supabase.from('portal_settings').upsert({
    id: 'default',
    settings: store.settings,
    template: store.template || null,
    updated_at: new Date().toISOString()
  });
  if (error) throw error;
}

async function upsertDocumentRecord(store, doc) {
  if (!USE_SUPABASE) {
    const idx = store.documents.findIndex((d) => d.id.toUpperCase() === doc.id.toUpperCase());
    if (idx >= 0) store.documents[idx] = doc;
    else store.documents.push(doc);
    writeLocalStore(store);
    return;
  }
  const { error } = await supabase.from('documents').upsert({
    id: doc.id,
    data: doc,
    created_at: doc.createdAt || new Date().toISOString(),
    updated_at: doc.updatedAt || new Date().toISOString()
  });
  if (error) throw error;
}

async function deleteDocumentRecord(store, docId) {
  if (!USE_SUPABASE) {
    store.documents = store.documents.filter((d) => d.id.toUpperCase() !== docId.toUpperCase());
    writeLocalStore(store);
    return;
  }
  const { error } = await supabase.from('documents').delete().eq('id', docId);
  if (error) throw error;
}

app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function requireAdmin(req, res, next) {
  const pin = req.headers['x-admin-pin'] || req.query.pin;
  if (pin !== ADMIN_PIN) {
    return res.status(401).json({ error: 'Invalid admin PIN' });
  }
  next();
}

function getBaseUrl(req, settings) {
  if (settings && settings.publicBaseUrl && settings.publicBaseUrl.trim()) {
    return settings.publicBaseUrl.trim().replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol;
  const host = req.headers['x-forwarded-host'] || req.get('host');
  return `${proto}://${host}`;
}

function sanitizeExtraFields(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => ({
      label: String(item?.label || '').trim(),
      value: String(item?.value || '').trim(),
      valueAr: String(item?.valueAr || '').trim()
    }))
    .filter((item) => item.label && (item.value || item.valueAr));
}

function s(val) {
  return String(val || '').trim();
}

async function saveDocUploadedFile(docId, dataUrl, originalName, fallbackMime) {
  const raw = String(dataUrl || '');
  const match = raw.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;

  const mimeType = match[1] || fallbackMime || 'application/octet-stream';
  const buffer = Buffer.from(match[2], 'base64');
  const safeId = docId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeOrig = path.basename(String(originalName || 'document.pdf')).replace(/[^a-zA-Z0-9._-]/g, '_');
  const ext = path.extname(safeOrig) || (mimeType === 'application/pdf' ? '.pdf' : mimeType.startsWith('image/') ? '.' + mimeType.split('/')[1].replace('jpeg', 'jpg') : '.bin');
  const storedName = `${safeId}-${Date.now()}${ext}`;

  if (USE_SUPABASE) {
    const storagePath = `uploads/${storedName}`;
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(storagePath, buffer, { contentType: mimeType, upsert: true });
    if (error) throw error;
  } else {
    const fullPath = path.join(UPLOADS_DIR, storedName);
    fs.writeFileSync(fullPath, buffer);
  }

  return {
    fileName: safeOrig || `${safeId}${ext}`,
    storedName,
    mimeType,
    size: buffer.length,
    uploadedAt: new Date().toISOString()
  };
}

async function deleteDocUploadedFile(doc) {
  if (!doc || !doc.uploadedFile || !doc.uploadedFile.storedName) return;
  const baseName = path.basename(doc.uploadedFile.storedName);
  if (USE_SUPABASE) {
    await supabase.storage.from(STORAGE_BUCKET).remove([`uploads/${baseName}`]).catch(() => {});
    return;
  }
  const fullPath = path.join(UPLOADS_DIR, baseName);
  if (fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // Ignore cleanup errors
    }
  }
}

async function getDocUploadedFileBuffer(doc) {
  if (!doc || !doc.uploadedFile || !doc.uploadedFile.storedName) return null;
  const baseName = path.basename(doc.uploadedFile.storedName);
  if (USE_SUPABASE) {
    const { data, error } = await supabase.storage.from(STORAGE_BUCKET).download(`uploads/${baseName}`);
    if (error || !data) return null;
    const ab = await data.arrayBuffer();
    return Buffer.from(ab);
  }
  const fullPath = path.join(UPLOADS_DIR, baseName);
  if (fs.existsSync(fullPath)) {
    return fs.readFileSync(fullPath);
  }
  return null;
}

async function hasTemplatePdf() {
  if (USE_SUPABASE) {
    const { data } = await supabase.storage.from(STORAGE_BUCKET).list('templates', { search: 'template.pdf' });
    return Boolean(data && data.some((f) => f.name === 'template.pdf'));
  }
  return fs.existsSync(TEMPLATE_PDF_PATH);
}

async function getTemplatePdfBuffer() {
  if (USE_SUPABASE) {
    const { data, error } = await supabase.storage.from(STORAGE_BUCKET).download(TEMPLATE_STORAGE_KEY);
    if (error || !data) return null;
    const ab = await data.arrayBuffer();
    return Buffer.from(ab);
  }
  if (fs.existsSync(TEMPLATE_PDF_PATH)) {
    return fs.readFileSync(TEMPLATE_PDF_PATH);
  }
  return null;
}

async function saveTemplatePdfBuffer(buffer) {
  if (USE_SUPABASE) {
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(TEMPLATE_STORAGE_KEY, buffer, { contentType: 'application/pdf', upsert: true });
    if (error) throw error;
    return;
  }
  fs.writeFileSync(TEMPLATE_PDF_PATH, buffer);
}

async function deleteTemplatePdfBuffer() {
  if (USE_SUPABASE) {
    await supabase.storage.from(STORAGE_BUCKET).remove([TEMPLATE_STORAGE_KEY]).catch(() => {});
    return;
  }
  if (fs.existsSync(TEMPLATE_PDF_PATH)) {
    fs.unlinkSync(TEMPLATE_PDF_PATH);
  }
}

function formatPublicDoc(doc) {
  let hasUploadedFile = false;
  if (doc.uploadedFile && doc.uploadedFile.storedName) {
    if (USE_SUPABASE) {
      hasUploadedFile = true;
    } else {
      const filePath = path.join(UPLOADS_DIR, path.basename(doc.uploadedFile.storedName));
      hasUploadedFile = fs.existsSync(filePath);
    }
  }
  const { uploadedFile, ...rest } = doc;
  return {
    ...rest,
    hasUploadedFile,
    uploadedFileName: hasUploadedFile ? uploadedFile.fileName : ''
  };
}

// Public: Verify a document by ID
app.get('/api/verify/:id', async (req, res) => {
  try {
    const docId = decodeURIComponent(req.params.id).trim().toUpperCase();
    const [store, doc] = await Promise.all([readSettingsOnly(), findDocumentById(docId)]);

  if (!doc) {
    return res.status(404).json({
      found: false,
      verified: false,
      company: {
        name: store.settings.companyName,
        tagline: store.settings.companyTagline,
        authorityText: store.settings.authorityText,
        logo: store.settings.companyLogo || '',
        pageTitle: store.settings.pageTitle || 'Verification Details',
        downloadBtnText: store.settings.downloadBtnText || 'Download'
      },
      queriedId: docId
    });
  }

  return res.json({
    found: true,
    verified: doc.status === 'active',
    company: {
      name: store.settings.companyName,
      tagline: store.settings.companyTagline,
      authorityText: store.settings.authorityText,
      signatoryName: store.settings.signatoryName,
      logo: store.settings.companyLogo || '',
      pageTitle: store.settings.pageTitle || 'Verification Details',
      downloadBtnText: store.settings.downloadBtnText || 'Download'
    },
    document: formatPublicDoc(doc),
    verifiedAt: new Date().toISOString()
  });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Verification lookup failed' });
  }
});

// Public: Download attached document file (or generated verification PDF if none attached)
app.get('/api/verify/:id/download', async (req, res) => {
  try {
    const docId = decodeURIComponent(req.params.id).trim().toUpperCase();
    const [store, doc] = await Promise.all([readSettingsOnly(), findDocumentById(docId)]);

    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const fileBuf = await getDocUploadedFileBuffer(doc);
    if (fileBuf) {
      const downloadName = doc.uploadedFile?.fileName || `${doc.id}.pdf`;
      res.setHeader('Content-Type', doc.uploadedFile?.mimeType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName.replace(/"/g, '')}"`);
      return res.send(fileBuf);
    }

    const baseUrl = getBaseUrl(req, store.settings);
    const outBytes = await buildDefaultVerificationPdf(store, doc, baseUrl);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${doc.id}-${doc.candidateName.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf"`
    );
    return res.send(Buffer.from(outBytes));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to download document' });
  }
});

// Public: Basic company info for landing page
app.get('/api/public/info', async (req, res) => {
  try {
    const store = await readSettingsOnly();
    res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.json({
      companyName: store.settings.companyName,
      companyTagline: store.settings.companyTagline,
      companyLogo: store.settings.companyLogo || ''
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load portal info' });
  }
});

function removeOuterBackground(img, tolerance = 52) {
  const { width, height, data } = img.bitmap;
  if (!width || !height) return;

  const corners = [
    0,
    (width - 1) * 4,
    (height - 1) * width * 4,
    (height * width - 1) * 4
  ];

  // Pick an opaque corner pixel as the background reference color
  let refIdx = -1;
  for (const cIdx of corners) {
    if (data[cIdx + 3] > 200) {
      refIdx = cIdx;
      break;
    }
  }
  if (refIdx === -1) return; // Corners already transparent

  const refR = data[refIdx];
  const refG = data[refIdx + 1];
  const refB = data[refIdx + 2];

  const visited = new Uint8Array(width * height);
  const stack = [
    0,
    width - 1,
    (height - 1) * width,
    height * width - 1
  ];

  while (stack.length > 0) {
    const pos = stack.pop();
    if (pos < 0 || pos >= width * height || visited[pos]) continue;
    visited[pos] = 1;
    const idx = pos * 4;
    if (data[idx + 3] === 0) continue;

    const dist = Math.hypot(data[idx] - refR, data[idx + 1] - refG, data[idx + 2] - refB);
    if (dist <= tolerance) {
      data[idx + 3] = 0;
      const x = pos % width;
      const y = (pos - x) / width;
      if (x > 0) stack.push(pos - 1);
      if (x < width - 1) stack.push(pos + 1);
      if (y > 0) stack.push(pos - width);
      if (y < height - 1) stack.push(pos + width);
    }
  }
}

async function generateStyledQrBuffer(verifyUrl, qrDesign = {}) {
  const darkColor = /^#[0-9a-f]{6}$/i.test(qrDesign.darkColor || '') ? qrDesign.darkColor : '#0f172a';
  const lightColor = /^#[0-9a-f]{6}$/i.test(qrDesign.lightColor || '') ? qrDesign.lightColor : '#ffffff';

  const qrBuffer = await QRCode.toBuffer(verifyUrl, {
    type: 'png',
    width: 512,
    margin: 2,
    color: {
      dark: darkColor,
      light: lightColor
    },
    errorCorrectionLevel: 'H'
  });

  if (!qrDesign.centerImage) return qrBuffer;

  try {
    const match = String(qrDesign.centerImage).match(/^data:image\/[^;]+;base64,(.+)$/i);
    if (!match) return qrBuffer;
    const logoBuf = Buffer.from(match[1], 'base64');
    const logoImg = await Jimp.read(logoBuf);

    const pct = Math.max(10, Math.min(32, Number(qrDesign.centerSizePct) || 26)) / 100;
    const targetSize = Math.round(512 * pct);

    const zoomFactor = Math.max(1, Math.min(3, (Number(qrDesign.centerZoom) || 100) / 100));
    if (zoomFactor > 1 || Number(qrDesign.centerOffsetX) || Number(qrDesign.centerOffsetY)) {
      const origW = logoImg.bitmap.width;
      const origH = logoImg.bitmap.height;
      const cropW = Math.max(1, Math.round(origW / zoomFactor));
      const cropH = Math.max(1, Math.round(origH / zoomFactor));
      const offX = Math.max(-40, Math.min(40, Number(qrDesign.centerOffsetX) || 0)) / 100;
      const offY = Math.max(-40, Math.min(40, Number(qrDesign.centerOffsetY) || 0)) / 100;
      const cropX = Math.max(0, Math.min(origW - cropW, Math.round((origW - cropW) / 2 - offX * origW)));
      const cropY = Math.max(0, Math.min(origH - cropH, Math.round((origH - cropH) / 2 - offY * origH)));
      logoImg.crop({ x: cropX, y: cropY, w: cropW, h: cropH });
    }

    if (qrDesign.removeBg !== false) {
      removeOuterBackground(logoImg);
    }

    if (qrDesign.centerFit === 'cover') {
      logoImg.cover({ w: targetSize, h: targetSize });
    } else {
      logoImg.contain({ w: targetSize, h: targetSize });
    }

    const qrImg = await Jimp.read(qrBuffer);
    const cx = Math.round((qrImg.bitmap.width - logoImg.bitmap.width) / 2);
    const cy = Math.round((qrImg.bitmap.height - logoImg.bitmap.height) / 2);

    if (qrDesign.whiteBacking === true) {
      const pad = 10;
      const bgHex = lightColor.replace('#', '');
      const bgInt = parseInt(bgHex + 'ff', 16) >>> 0;
      const bx0 = Math.max(0, cx - pad);
      const by0 = Math.max(0, cy - pad);
      const bx1 = Math.min(qrImg.bitmap.width, cx + logoImg.bitmap.width + pad);
      const by1 = Math.min(qrImg.bitmap.height, cy + logoImg.bitmap.height + pad);
      qrImg.scan(bx0, by0, bx1 - bx0, by1 - by0, function (x, y, idx) {
        this.bitmap.data[idx] = (bgInt >>> 24) & 255;
        this.bitmap.data[idx + 1] = (bgInt >>> 16) & 255;
        this.bitmap.data[idx + 2] = (bgInt >>> 8) & 255;
        this.bitmap.data[idx + 3] = 255;
      });
    }

    qrImg.composite(logoImg, cx, cy);
    return qrImg.getBuffer('image/png');
  } catch {
    return qrBuffer;
  }
}

// Public/Admin: Generate QR Code PNG for a document ID
app.get('/api/qr/:id', async (req, res) => {
  try {
    const docId = decodeURIComponent(req.params.id).trim();
    const store = await readSettingsOnly();
    const baseUrl = getBaseUrl(req, store.settings);
    const verifyUrl = `${baseUrl}/verify/${encodeURIComponent(docId)}`;

    const buffer = await generateStyledQrBuffer(verifyUrl, store.settings?.qrDesign || {});
    res.setHeader('Content-Type', 'image/png');
    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="QR-${docId}.png"`);
    } else {
      res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    }
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: 'Failed to generate QR code' });
  }
});

// Admin: Live preview of custom QR design
app.post('/api/admin/qr-preview', requireAdmin, async (req, res) => {
  try {
    const store = await readSettingsOnly();
    const baseUrl = getBaseUrl(req, store.settings);
    const verifyUrl = `${baseUrl}/verify/PREVIEW-001`;
    const buffer = await generateStyledQrBuffer(verifyUrl, req.body?.qrDesign || {});
    res.setHeader('Content-Type', 'image/png');
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: 'QR preview failed' });
  }
});

// Admin: Verify PIN
app.post('/api/admin/login', (req, res) => {
  const { pin } = req.body || {};
  if (String(pin) === ADMIN_PIN) {
    return res.json({ ok: true });
  }
  return res.status(401).json({ error: 'Galat PIN. Dubara koshish karein.' });
});

// Admin: Get all documents & settings
app.get('/api/admin/documents', requireAdmin, async (req, res) => {
  try {
    const store = await readStore();
    const sorted = [...store.documents]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map(formatPublicDoc);
    res.json({
      settings: store.settings,
      documents: sorted,
      resolvedBaseUrl: getBaseUrl(req, store.settings)
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch documents' });
  }
});

// Admin: Create a new document
app.post('/api/admin/documents', requireAdmin, async (req, res) => {
  try {
    const store = await readStore();
  const body = req.body || {};

  let id = s(body.id).toUpperCase();
  if (!id) {
    const year = new Date().getFullYear();
    const nextNum = store.documents.length + 1;
    id = `DOC-${year}-${String(nextNum).padStart(4, '0')}`;
    while (store.documents.some((d) => d.id.toUpperCase() === id)) {
      id = `DOC-${year}-${Math.floor(1000 + Math.random() * 9000)}`;
    }
  }

  if (store.documents.some((d) => d.id.toUpperCase() === id)) {
    return res.status(409).json({ error: `Document ID "${id}" pehle se maujood hai.` });
  }

  if (!body.candidateName || !body.designation || !body.type) {
    return res.status(400).json({ error: 'Candidate Name, Document Type aur Designation zaroori hai.' });
  }

  const now = new Date().toISOString();
  const isRevoked = body.status === 'revoked';
  const newDoc = {
    id,
    type: s(body.type),
    typeAr: s(body.typeAr),
    documentVersion: s(body.documentVersion) || '2.0',
    status: isRevoked ? 'revoked' : 'active',
    statusEn: s(body.statusEn) || (isRevoked ? 'Revoked document' : 'Valid document'),
    statusAr: s(body.statusAr) || (isRevoked ? 'الوثيقة ملغاة' : 'الوثيقة صالحة'),
    visaNumber: s(body.visaNumber),
    periodOfStay: s(body.periodOfStay),
    visaIssue: s(body.visaIssue),
    sponsor: s(body.sponsor),
    passportExpiryDate: s(body.passportExpiryDate),
    passportIssueDate: s(body.passportIssueDate),
    passportType: s(body.passportType),
    passportTypeAr: s(body.passportTypeAr),
    passportNumber: s(body.passportNumber),
    expiryDateResident: s(body.expiryDateResident),
    birthDate: s(body.birthDate),
    gender: s(body.gender),
    genderAr: s(body.genderAr),
    candidateName: s(body.candidateName),
    candidateNameAr: s(body.candidateNameAr),
    nationality: s(body.nationality),
    nationalityAr: s(body.nationalityAr),
    reference: s(body.reference),
    validUntil: s(body.validUntil),
    issueDate: s(body.issueDate) || now.slice(0, 10),
    visaType: s(body.visaType),
    visaTypeAr: s(body.visaTypeAr),
    designation: s(body.designation),
    designationAr: s(body.designationAr),
    embassyStatus: s(body.embassyStatus),
    embassyStatusAr: s(body.embassyStatusAr),
    department: s(body.department),
    remarks: s(body.remarks),
    extraFields: sanitizeExtraFields(body.extraFields),
    uploadedFile: body.uploadedFileBase64
      ? await saveDocUploadedFile(id, body.uploadedFileBase64, body.uploadedFileName, body.uploadedFileMime)
      : null,
    createdAt: now,
    updatedAt: now
  };

  await upsertDocumentRecord(store, newDoc);

  res.status(201).json({ document: formatPublicDoc(newDoc) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Document save karne mein error aaya.' });
  }
});

// Admin: Update an existing document
app.put('/api/admin/documents/:id', requireAdmin, async (req, res) => {
  try {
    const store = await readStore();
    const docId = decodeURIComponent(req.params.id).trim().toUpperCase();
    const idx = store.documents.findIndex((d) => d.id.toUpperCase() === docId);

  if (idx === -1) {
    return res.status(404).json({ error: 'Document not found' });
  }

  const existing = store.documents[idx];
  const body = req.body || {};
  const nextStatus =
    body.status !== undefined ? (body.status === 'revoked' ? 'revoked' : 'active') : existing.status;

  const updated = {
    ...existing,
    type: body.type !== undefined ? s(body.type) : existing.type,
    typeAr: body.typeAr !== undefined ? s(body.typeAr) : existing.typeAr,
    documentVersion:
      body.documentVersion !== undefined ? s(body.documentVersion) : existing.documentVersion,
    status: nextStatus,
    statusEn: body.statusEn !== undefined ? s(body.statusEn) : existing.statusEn,
    statusAr: body.statusAr !== undefined ? s(body.statusAr) : existing.statusAr,
    visaNumber: body.visaNumber !== undefined ? s(body.visaNumber) : existing.visaNumber,
    periodOfStay: body.periodOfStay !== undefined ? s(body.periodOfStay) : existing.periodOfStay,
    visaIssue: body.visaIssue !== undefined ? s(body.visaIssue) : existing.visaIssue,
    sponsor: body.sponsor !== undefined ? s(body.sponsor) : existing.sponsor,
    passportExpiryDate:
      body.passportExpiryDate !== undefined
        ? s(body.passportExpiryDate)
        : existing.passportExpiryDate,
    passportIssueDate:
      body.passportIssueDate !== undefined ? s(body.passportIssueDate) : existing.passportIssueDate,
    passportType: body.passportType !== undefined ? s(body.passportType) : existing.passportType,
    passportTypeAr:
      body.passportTypeAr !== undefined ? s(body.passportTypeAr) : existing.passportTypeAr,
    passportNumber:
      body.passportNumber !== undefined ? s(body.passportNumber) : existing.passportNumber,
    expiryDateResident:
      body.expiryDateResident !== undefined
        ? s(body.expiryDateResident)
        : existing.expiryDateResident,
    birthDate: body.birthDate !== undefined ? s(body.birthDate) : existing.birthDate,
    gender: body.gender !== undefined ? s(body.gender) : existing.gender,
    genderAr: body.genderAr !== undefined ? s(body.genderAr) : existing.genderAr,
    candidateName:
      body.candidateName !== undefined ? s(body.candidateName) : existing.candidateName,
    candidateNameAr:
      body.candidateNameAr !== undefined ? s(body.candidateNameAr) : existing.candidateNameAr,
    nationality: body.nationality !== undefined ? s(body.nationality) : existing.nationality,
    nationalityAr:
      body.nationalityAr !== undefined ? s(body.nationalityAr) : existing.nationalityAr,
    reference: body.reference !== undefined ? s(body.reference) : existing.reference,
    validUntil: body.validUntil !== undefined ? s(body.validUntil) : existing.validUntil,
    issueDate: body.issueDate !== undefined ? s(body.issueDate) : existing.issueDate,
    visaType: body.visaType !== undefined ? s(body.visaType) : existing.visaType,
    visaTypeAr: body.visaTypeAr !== undefined ? s(body.visaTypeAr) : existing.visaTypeAr,
    designation: body.designation !== undefined ? s(body.designation) : existing.designation,
    designationAr:
      body.designationAr !== undefined ? s(body.designationAr) : existing.designationAr,
    embassyStatus:
      body.embassyStatus !== undefined ? s(body.embassyStatus) : existing.embassyStatus,
    embassyStatusAr:
      body.embassyStatusAr !== undefined ? s(body.embassyStatusAr) : existing.embassyStatusAr,
    department: body.department !== undefined ? s(body.department) : existing.department,
    remarks: body.remarks !== undefined ? s(body.remarks) : existing.remarks,
    extraFields:
      body.extraFields !== undefined
        ? sanitizeExtraFields(body.extraFields)
        : existing.extraFields || [],
    uploadedFile: existing.uploadedFile || null,
    updatedAt: new Date().toISOString()
  };

  if (body.removeUploadedFile) {
    await deleteDocUploadedFile(existing);
    updated.uploadedFile = null;
  } else if (body.uploadedFileBase64) {
    await deleteDocUploadedFile(existing);
    updated.uploadedFile = await saveDocUploadedFile(
      existing.id,
      body.uploadedFileBase64,
      body.uploadedFileName,
      body.uploadedFileMime
    );
  }

  await upsertDocumentRecord(store, updated);

  res.json({ document: formatPublicDoc(updated) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Document update karne mein error aaya.' });
  }
});

// Admin: Delete a document
app.delete('/api/admin/documents/:id', requireAdmin, async (req, res) => {
  try {
    const store = await readStore();
    const docId = decodeURIComponent(req.params.id).trim().toUpperCase();
    const target = store.documents.find((d) => d.id.toUpperCase() === docId);

    if (!target) {
      return res.status(404).json({ error: 'Document not found' });
    }

    await deleteDocUploadedFile(target);
    await deleteDocumentRecord(store, target.id);

    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Document delete karne mein error aaya.' });
  }
});

// Admin: Update company settings
app.put('/api/admin/settings', requireAdmin, async (req, res) => {
  try {
    const store = await readStore();
    const body = req.body || {};
  store.settings = {
    companyName:
      body.companyName !== undefined
        ? s(body.companyName) || store.settings.companyName
        : store.settings.companyName,
    companyTagline:
      body.companyTagline !== undefined ? s(body.companyTagline) : store.settings.companyTagline,
    authorityText:
      body.authorityText !== undefined ? s(body.authorityText) : store.settings.authorityText,
    signatoryName:
      body.signatoryName !== undefined ? s(body.signatoryName) : store.settings.signatoryName,
    companyLogo:
      body.companyLogo !== undefined ? String(body.companyLogo || '').trim() : (store.settings.companyLogo || ''),
    pageTitle:
      body.pageTitle !== undefined ? s(body.pageTitle) || 'Verification Details' : (store.settings.pageTitle || 'Verification Details'),
    downloadBtnText:
      body.downloadBtnText !== undefined ? s(body.downloadBtnText) || 'Download' : (store.settings.downloadBtnText || 'Download'),
    publicBaseUrl:
      body.publicBaseUrl !== undefined ? s(body.publicBaseUrl) : store.settings.publicBaseUrl,
    qrDesign:
      body.qrDesign !== undefined
        ? {
            darkColor: s(body.qrDesign?.darkColor) || '#0f172a',
            lightColor: s(body.qrDesign?.lightColor) || '#ffffff',
            centerImage: String(body.qrDesign?.centerImage || '').trim(),
            centerSizePct: Math.max(10, Math.min(32, Number(body.qrDesign?.centerSizePct) || 26)),
            centerZoom: Number(body.qrDesign?.centerZoom) || 100,
            centerOffsetX: Number(body.qrDesign?.centerOffsetX) || 0,
            centerOffsetY: Number(body.qrDesign?.centerOffsetY) || 0,
            centerFit: body.qrDesign?.centerFit === 'cover' ? 'cover' : 'contain',
            removeBg: body.qrDesign?.removeBg !== false,
            whiteBacking: body.qrDesign?.whiteBacking === true
          }
        : store.settings.qrDesign || {
            darkColor: '#0f172a',
            lightColor: '#ffffff',
            centerImage: '',
            centerSizePct: 26,
            centerZoom: 100,
            centerOffsetX: 0,
            centerOffsetY: 0,
            centerFit: 'contain',
            removeBg: true,
            whiteBacking: false
          }
  };
  await saveSettingsAndTemplate(store);
  res.json({ settings: store.settings });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Settings save karne mein error aaya.' });
  }
});

const EN_AR_GLOSSARY = {
  'offer letter': 'خطاب عرض عمل',
  'evisa': 'تأشيرة إلكترونية',
  'e-visa': 'تأشيرة إلكترونية',
  'employee id card': 'بطاقة هوية الموظف',
  'appointment letter': 'خطاب تعيين',
  'experience letter': 'شهادة خبرة',
  'valid document': 'الوثيقة صالحة',
  'active': 'الوثيقة صالحة',
  'revoked': 'الوثيقة ملغاة',
  'cancelled': 'الوثيقة ملغاة',
  'male': 'ذكر',
  'female': 'أنثى',
  'normal': 'عادي',
  'india': 'الهند',
  'pakistan': 'باكستان',
  'bangladesh': 'بنغلاديش',
  'nepal': 'نيبال',
  'sri lanka': 'سريلانكا',
  'philippines': 'الفلبين',
  'egypt': 'مصر',
  'private sector work visa': 'سمة دخول عمل أهلي',
  'full-time employment': 'توظيف بدوام كامل',
  'approved by the embassy': 'معتمد من السفارة',
  'verified by hr department': 'تم التحقق من قسم الموارد البشرية'
};

async function translateEnToAr(text) {
  const input = String(text || '').trim();
  if (!input) return '';
  const glossaryHit = EN_AR_GLOSSARY[input.toLowerCase()];
  if (glossaryHit) return glossaryHit;

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ar&dt=t&q=${encodeURIComponent(input)}`;
    const r = await fetch(url);
    if (r.ok) {
      const data = await r.json();
      const translated = Array.isArray(data?.[0]) ? data[0].map((part) => part?.[0] || '').join('').trim() : '';
      if (translated) return translated;
    }
  } catch {
    // Fallback below
  }

  try {
    const fallbackUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(input)}&langpair=en|ar`;
    const r = await fetch(fallbackUrl);
    if (r.ok) {
      const data = await r.json();
      const translated = String(data?.responseData?.translatedText || '').trim();
      if (translated) return translated;
    }
  } catch {
    // Ignore
  }
  return '';
}

// Admin: Auto-translate English text to Arabic
app.post('/api/admin/translate', requireAdmin, async (req, res) => {
  const text = s(req.body?.text);
  if (!text) return res.json({ translated: '' });
  const translated = await translateEnToAr(text);
  res.json({ translated });
});

function hexToRgb(hex) {
  const clean = String(hex || '#0f172a').replace('#', '');
  if (clean.length !== 6) return rgb(0.06, 0.09, 0.16);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(isNaN(r) ? 0 : r, isNaN(g) ? 0 : g, isNaN(b) ? 0 : b);
}

function toWinAnsiSafe(text) {
  return String(text || '').replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

// Admin: Get saved PDF template metadata
app.get('/api/admin/template', requireAdmin, async (req, res) => {
  try {
    const store = await readStore();
    const hasTemplate = await hasTemplatePdf();
    res.json({
      hasTemplate,
      template: store.template || null
    });
  } catch (err) {
    res.status(500).json({ error: 'Template fetch failed' });
  }
});

// Admin: Serve raw PDF template for browser preview
app.get('/api/admin/template/pdf', requireAdmin, async (req, res) => {
  try {
    const buf = await getTemplatePdfBuffer();
    if (!buf) {
      return res.status(404).json({ error: 'No PDF template uploaded yet.' });
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.send(buf);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load PDF template' });
  }
});

// Admin: Upload or update PDF template + field/QR coordinates
app.post('/api/admin/template', requireAdmin, async (req, res) => {
  try {
    const store = await readStore();
    const body = req.body || {};

    let pdfBytes;
    if (body.pdfBase64) {
      const base64Clean = String(body.pdfBase64).replace(/^data:application\/pdf;base64,/, '');
      pdfBytes = Buffer.from(base64Clean, 'base64');
      await saveTemplatePdfBuffer(pdfBytes);
    } else {
      pdfBytes = await getTemplatePdfBuffer();
      if (!pdfBytes) {
        return res.status(400).json({ error: 'Kripya pehle ek PDF file upload karein.' });
      }
    }

    const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    const pages = pdfDoc.getPages();
    const firstPage = pages[0];
    const { width, height } = firstPage.getSize();

    let acroFields = [];
    try {
      const form = pdfDoc.getForm();
      acroFields = form.getFields().map((f) => ({
        name: f.getName(),
        type: f.constructor.name
      }));
    } catch {
      acroFields = [];
    }

    const existing = store.template || {};
    store.template = {
      fileName: s(body.fileName) || existing.fileName || 'template.pdf',
      pageCount: pages.length,
      pageWidth: width,
      pageHeight: height,
      acroFields,
      fields: Array.isArray(body.fields) ? body.fields : existing.fields || [],
      qrBox: body.qrBox !== undefined ? body.qrBox : existing.qrBox || { xPct: 0.78, yPct: 0.75, sizePct: 0.14 },
      updatedAt: new Date().toISOString()
    };

    await saveSettingsAndTemplate(store);
    res.json({ ok: true, hasTemplate: true, template: store.template });
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: 'PDF scan nahi ho paya. Valid PDF file upload karein.' });
  }
});

// Admin: Delete saved PDF template
app.delete('/api/admin/template', requireAdmin, async (req, res) => {
  try {
    const store = await readStore();
    await deleteTemplatePdfBuffer();
    delete store.template;
    await saveSettingsAndTemplate(store);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete template' });
  }
});

async function buildDefaultVerificationPdf(store, doc, baseUrl) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const { width, height } = page.getSize();
  // Header bar
  page.drawRectangle({ x: 0, y: height - 95, width, height: 95, color: rgb(0.06, 0.14, 0.35) });
  page.drawText(toWinAnsiSafe(store.settings?.companyName || 'Document Verification Portal'), {
    x: 40,
    y: height - 45,
    size: 20,
    font: fontBold,
    color: rgb(1, 1, 1)
  });
  page.drawText(toWinAnsiSafe(store.settings?.companyTagline || 'Official Verification Record'), {
    x: 40,
    y: height - 68,
    size: 11,
    font: fontRegular,
    color: rgb(0.82, 0.88, 0.98)
  });

  // Status pill
  const isValid = doc.status === 'active';
  page.drawRectangle({
    x: 40,
    y: height - 140,
    width: 170,
    height: 26,
    color: isValid ? rgb(0.92, 0.99, 0.94) : rgb(0.99, 0.92, 0.92)
  });
  page.drawText(isValid ? 'STATUS: VALID DOCUMENT' : 'STATUS: REVOKED', {
    x: 50,
    y: height - 131,
    size: 10,
    font: fontBold,
    color: isValid ? rgb(0.08, 0.5, 0.24) : rgb(0.86, 0.15, 0.15)
  });

  const rows = [
    ['Document / Visa ID', doc.id],
    ['Document Type', doc.type],
    ['Candidate Name', doc.candidateName],
    ['Designation / Role', doc.designation],
    ['Nationality', doc.nationality],
    ['Passport Number', doc.passportNumber],
    ['Issue Date', doc.issueDate],
    ['Valid Until / Expiry', doc.validUntil],
    ['Sponsor / Employer', doc.sponsor],
    ['Reference No', doc.reference],
    ['Gender', doc.gender],
    ['Birth Date', doc.birthDate],
    ['Visa / Employment Type', doc.visaType],
    ['Department', doc.department],
    ['Approval Status', doc.embassyStatus],
    ['Remarks', doc.remarks]
  ].filter(([, val]) => toWinAnsiSafe(val));

  let y = height - 180;
  for (const [label, val] of rows) {
    if (y < 140) break;
    page.drawText(toWinAnsiSafe(label) + ':', { x: 40, y, size: 10, font: fontBold, color: rgb(0.35, 0.42, 0.52) });
    page.drawText(toWinAnsiSafe(val), { x: 195, y, size: 10.5, font: fontRegular, color: rgb(0.06, 0.09, 0.16) });
    page.drawLine({ start: { x: 40, y: y - 7 }, end: { x: width - 175, y: y - 7 }, thickness: 0.5, color: rgb(0.88, 0.91, 0.94) });
    y -= 24;
  }

  // Stamp QR Code on top-right
  const verifyUrl = `${baseUrl}/verify/${encodeURIComponent(doc.id)}`;
  const qrPngBuffer = await generateStyledQrBuffer(verifyUrl, store.settings?.qrDesign || {});
  const qrImage = await pdfDoc.embedPng(qrPngBuffer);
  page.drawImage(qrImage, { x: width - 155, y: height - 255, width: 115, height: 115 });
  page.drawText('Scan to Verify', { x: width - 130, y: height - 268, size: 9, font: fontBold, color: rgb(0.35, 0.42, 0.52) });

  // Footer
  page.drawText(toWinAnsiSafe(store.settings?.authorityText || ''), { x: 40, y: 55, size: 8.5, font: fontRegular, color: rgb(0.45, 0.5, 0.58) });
  page.drawText(`Verify URL: ${verifyUrl}`, { x: 40, y: 40, size: 8.5, font: fontRegular, color: rgb(0.11, 0.31, 0.85) });

  return pdfDoc.save();
}

function resolveTemplateFieldText(mf, doc) {
  if (!mf) return '';
  if (mf.kind === 'erase' || mf.kind === 'image') return '';
  if (mf.kind === 'text' || mf.key === '__custom__') {
    return String(mf.customText ?? '');
  }
  if (!doc) return String(mf.customText ?? '');
  if (mf.key && mf.key.startsWith('extra:')) {
    const extraLabel = mf.key.slice(6).toLowerCase();
    const match = (doc.extraFields || []).find((e) => e.label.toLowerCase() === extraLabel);
    return match ? String(match.value || '') : '';
  }
  return String(doc[mf.key] || '');
}

async function embedDataUrlImage(pdfDoc, dataUrl) {
  const str = String(dataUrl || '');
  const match = str.match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/i);
  if (!match) return null;
  const type = match[1].toLowerCase();
  const buf = Buffer.from(match[2], 'base64');
  if (type === 'png') {
    return pdfDoc.embedPng(buf);
  }
  if (type === 'jpg' || type === 'jpeg') {
    return pdfDoc.embedJpg(buf);
  }
  // Convert webp to png via Jimp
  try {
    const jimg = await Jimp.read(buf);
    const pngBuf = await jimg.getBuffer('image/png');
    return pdfDoc.embedPng(pngBuf);
  } catch {
    return null;
  }
}

async function renderPdfFromTemplate(store, doc, template, baseUrl, pdfBytes, options = {}) {
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const fontCache = {};
  const getFont = async (family, bold) => {
    const key = `${family || 'Helvetica'}_${bold ? 'B' : 'R'}`;
    if (fontCache[key]) return fontCache[key];
    let stdFont = StandardFonts.Helvetica;
    if (family === 'Times') {
      stdFont = bold ? StandardFonts.TimesRomanBold : StandardFonts.TimesRoman;
    } else if (family === 'Courier') {
      stdFont = bold ? StandardFonts.CourierBold : StandardFonts.Courier;
    } else {
      stdFont = bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica;
    }
    const embedded = await pdfDoc.embedFont(stdFont);
    fontCache[key] = embedded;
    return embedded;
  };

  const pages = pdfDoc.getPages();

  // 1. Auto-fill AcroForm fields if PDF has matching field names and a doc is provided
  if (doc) {
    try {
      const form = pdfDoc.getForm();
      const formFields = form.getFields();
      for (const ff of formFields) {
        const fname = ff.getName();
        const lower = fname.toLowerCase();
        let val = doc[fname];
        if (val === undefined) {
          if (lower.includes('name')) val = doc.candidateName;
          else if (lower.includes('id') || lower.includes('ref')) val = doc.id;
          else if (lower.includes('role') || lower.includes('desig') || lower.includes('occ')) val = doc.designation;
          else if (lower.includes('issue')) val = doc.issueDate;
          else if (lower.includes('exp') || lower.includes('valid')) val = doc.validUntil;
          else if (lower.includes('nation')) val = doc.nationality;
          else if (lower.includes('pass')) val = doc.passportNumber;
        }
        if (val && typeof ff.setText === 'function') {
          ff.setText(toWinAnsiSafe(val));
        }
      }
    } catch {
      // Ignore if PDF has no AcroForm
    }
  }

  // 2. Draw all smart editor layers (text, dynamic fields, erase masks, image stamps)
  const mappedFields = Array.isArray(template.fields) ? template.fields : [];
  const dynamicRenderedMap = options.renderedPngMap || {};

  for (const mf of mappedFields) {
    if (!mf || mf.visible === false) continue;
    const pIdx = Math.max(0, Math.min(pages.length - 1, Number(mf.pageIndex) || 0));
    const page = pages[pIdx];
    const { width: pageW, height: pageH } = page.getSize();

    const kind = mf.kind || 'field';
    const x = Number(mf.xPct || 0) * pageW;
    const yTop = Number(mf.yPct || 0) * pageH;
    const fontSize = Math.max(4, Math.min(96, Number(mf.fontSize) || 12));
    const boxW = mf.maskWidthPct !== undefined && mf.maskWidthPct !== null ? Number(mf.maskWidthPct) * pageW : null;
    const boxH = mf.maskHeightPct !== undefined && mf.maskHeightPct !== null ? Number(mf.maskHeightPct) * pageH : null;
    const bgColor = hexToRgb(mf.bgColor || '#ffffff');
    const bgOpacity = mf.bgOpacity !== undefined ? Math.max(0, Math.min(1, Number(mf.bgOpacity))) : 1;

    // Erase / whiteout box
    if (kind === 'erase') {
      const w = boxW !== null ? boxW : 80;
      const h = boxH !== null ? boxH : 20;
      page.drawRectangle({
        x,
        y: pageH - yTop - h,
        width: w,
        height: h,
        color: bgColor,
        opacity: bgOpacity
      });
      continue;
    }

    // Image / stamp / signature overlay
    if (kind === 'image') {
      const w = boxW !== null ? boxW : 80;
      const h = boxH !== null ? boxH : 80;
      const yBottom = pageH - yTop - h;
      if (mf.maskBg) {
        page.drawRectangle({
          x,
          y: yBottom,
          width: w,
          height: h,
          color: bgColor,
          opacity: bgOpacity
        });
      }
      if (mf.imageData) {
        const img = await embedDataUrlImage(pdfDoc, mf.imageData);
        if (img) {
          const imgOpacity = mf.opacity !== undefined ? Math.max(0, Math.min(1, Number(mf.opacity))) : 1;
          page.drawImage(img, {
            x,
            y: yBottom,
            width: w,
            height: h,
            opacity: imgOpacity
          });
        }
      }
      continue;
    }

    // Text / Dynamic Field layer
    const rawVal = resolveTemplateFieldText(mf, doc);
    const hasNonAscii = /[^\x20-\x7E\xA0-\xFF\n\r\t]/.test(rawVal);
    const lines = rawVal.split(/\r?\n/);
    const lineHeight = fontSize * (Number(mf.lineHeight) || 1.22);
    const font = await getFont(mf.fontFamily || 'Helvetica', mf.bold !== false);
    const padX = mf.paddingX !== undefined ? Number(mf.paddingX) : 2;
    const align = mf.align || 'left';

    // Determine mask rectangle bounds
    let maxLineW = 0;
    for (const ln of lines) {
      const safe = toWinAnsiSafe(ln);
      if (safe) {
        maxLineW = Math.max(maxLineW, font.widthOfTextAtSize(safe, fontSize));
      }
    }
    const drawBoxW = boxW !== null ? boxW : Math.max(12, maxLineW + padX * 2 + 4);
    const drawBoxH = boxH !== null ? boxH : Math.max(fontSize + 6, lines.length * lineHeight + 4);
    const rectYBottom = pageH - yTop - drawBoxH;

    if (mf.maskBg) {
      page.drawRectangle({
        x: boxW !== null ? x : x - 2,
        y: rectYBottom,
        width: drawBoxW,
        height: drawBoxH,
        color: bgColor,
        opacity: bgOpacity
      });
    }

    if (!rawVal.trim()) continue;

    // Prefer high-DPI pre-rendered PNG overlay for Arabic/RTL/non-WinAnsi text
    const overridePng = (mf.id && dynamicRenderedMap[mf.id]) || null;
    const usableInlinePng =
      mf.renderedPng && (!mf.renderedForText || mf.renderedForText === rawVal) ? mf.renderedPng : null;
    const pngDataUrl = overridePng || (hasNonAscii ? usableInlinePng : null);

    if (pngDataUrl) {
      const txtImg = await embedDataUrlImage(pdfDoc, pngDataUrl);
      if (txtImg) {
        page.drawImage(txtImg, {
          x,
          y: rectYBottom,
          width: drawBoxW,
          height: drawBoxH
        });
        continue;
      }
    }

    // Native vector text rendering for WinAnsi / English / numbers
    const color = hexToRgb(mf.color || '#0f172a');
    const totalTextH = lines.length * lineHeight;
    const startBaselineY =
      boxH !== null
        ? pageH - yTop - (drawBoxH - totalTextH) / 2 - fontSize * 0.85
        : pageH - yTop - fontSize;

    lines.forEach((ln, idx) => {
      const safeText = toWinAnsiSafe(ln);
      if (!safeText) return;
      const lineW = font.widthOfTextAtSize(safeText, fontSize);
      let textX = x + padX;
      if (align === 'center') {
        textX = x + (drawBoxW - lineW) / 2;
      } else if (align === 'right') {
        textX = x + drawBoxW - lineW - padX;
      }
      const textY = startBaselineY - idx * lineHeight;
      page.drawText(safeText, {
        x: textX,
        y: textY,
        size: fontSize,
        font,
        color
      });
    });
  }

  // 3. Generate & stamp dynamic QR Code pointing to /verify/:id
  if (doc && template.qrBox && template.qrBox.enabled !== false) {
    const qrPageIdx = Math.max(0, Math.min(pages.length - 1, Number(template.qrBox.pageIndex) || 0));
    const qrPage = pages[qrPageIdx];
    const { width: pageW, height: pageH } = qrPage.getSize();

    const verifyUrl = `${baseUrl}/verify/${encodeURIComponent(doc.id)}`;
    const qrPngBuffer = await generateStyledQrBuffer(verifyUrl, store.settings?.qrDesign || {});
    const qrImage = await pdfDoc.embedPng(qrPngBuffer);
    const qrSize = Number(template.qrBox.sizePct || 0.14) * pageW;
    const qrX = Number(template.qrBox.xPct || 0.78) * pageW;
    const qrY = pageH - Number(template.qrBox.yPct || 0.75) * pageH - qrSize;

    // Cover any previous QR code on the template with a clean backing box
    if (template.qrBox.maskBg !== false) {
      qrPage.drawRectangle({
        x: qrX - 3,
        y: qrY - 3,
        width: qrSize + 6,
        height: qrSize + 6,
        color: hexToRgb(template.qrBox.bgColor || '#ffffff')
      });
    }

    qrPage.drawImage(qrImage, {
      x: qrX,
      y: qrY,
      width: qrSize,
      height: qrSize
    });
  }

  return pdfDoc.save();
}

// Admin: Scan uploaded PDF template, fill document details, stamp dynamic QR, and download
app.get('/api/admin/generate-pdf/:id', requireAdmin, async (req, res) => {
  try {
    const store = readStore();
    const docId = decodeURIComponent(req.params.id).trim().toUpperCase();
    const doc = store.documents.find((d) => d.id.toUpperCase() === docId);

    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const baseUrl = getBaseUrl(req, store.settings);
    const pdfBytes = await getTemplatePdfBuffer();
    if (!pdfBytes) {
      const outBytes = await buildDefaultVerificationPdf(store, doc, baseUrl);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${doc.id}-${doc.candidateName.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf"`);
      return res.send(Buffer.from(outBytes));
    }

    const template = store.template || {};
    const outBytes = await renderPdfFromTemplate(store, doc, template, baseUrl, pdfBytes);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${doc.id}-${doc.candidateName.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf"`);
    res.send(Buffer.from(outBytes));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'PDF generate karne mein error aaya.' });
  }
});

// Page Routes
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/verify/:id', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'verify.html'));
});

app.get('/verify', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'verify.html'));
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Document Verification Portal running at http://localhost:${PORT}`);
  });
}

module.exports = app;
