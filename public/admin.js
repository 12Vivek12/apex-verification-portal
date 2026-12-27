let adminPin = sessionStorage.getItem('adminPin') || '';
let allDocuments = [];
let currentSettings = {};
let resolvedBaseUrl = window.location.origin;
let editingDocId = null;

const loginSection = document.getElementById('loginSection');
const dashboardSection = document.getElementById('dashboardSection');
const loginForm = document.getElementById('loginForm');
const pinInput = document.getElementById('pinInput');
const loginError = document.getElementById('loginError');
const logoutBtn = document.getElementById('logoutBtn');
const settingsBtn = document.getElementById('settingsBtn');

const docForm = document.getElementById('docForm');
const formTitle = document.getElementById('formTitle');
const saveDocBtn = document.getElementById('saveDocBtn');
const cancelEditBtn = document.getElementById('cancelEditBtn');

const f = (id) => document.getElementById(id);

const searchInput = f('searchInput');
const docTableBody = f('docTableBody');

const qrModal = f('qrModal');
const qrModalImg = f('qrModalImg');
const qrModalSub = f('qrModalSub');
const qrModalUrl = f('qrModalUrl');
const downloadQrBtn = f('downloadQrBtn');
const downloadBadgeBtn = f('downloadBadgeBtn');
const copyVerifyLinkBtn = f('copyVerifyLinkBtn');
const openVerifyPageBtn = f('openVerifyPageBtn');

const settingsModal = f('settingsModal');
const settingsForm = f('settingsForm');

const extraFieldsList = f('extraFieldsList');
const addExtraFieldBtn = f('addExtraFieldBtn');

f('issueDate').value = new Date().toISOString().slice(0, 10);

function showToast(msg) {
  const el = f('toast');
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 2800);
}

async function apiFetch(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'x-admin-pin': adminPin,
    ...(options.headers || {})
  };
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) {
    sessionStorage.removeItem('adminPin');
    adminPin = '';
    showLogin();
    throw new Error('Unauthorized');
  }
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

function showLogin() {
  loginSection.style.display = 'block';
  dashboardSection.style.display = 'none';
  logoutBtn.style.display = 'none';
  settingsBtn.style.display = 'none';
  f('templateModalBtn').style.display = 'none';
  f('qrDesignBtn').style.display = 'none';
}

function showDashboard() {
  loginSection.style.display = 'none';
  dashboardSection.style.display = 'block';
  logoutBtn.style.display = 'inline-flex';
  settingsBtn.style.display = 'inline-flex';
  f('templateModalBtn').style.display = 'inline-flex';
  f('qrDesignBtn').style.display = 'inline-flex';
  loadDashboard();
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.style.display = 'none';
  const pin = pinInput.value.trim();
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin })
    });
    const data = await res.json();
    if (!res.ok) {
      loginError.textContent = data.error || 'Galat PIN';
      loginError.style.display = 'block';
      return;
    }
    adminPin = pin;
    sessionStorage.setItem('adminPin', pin);
    showDashboard();
  } catch (err) {
    loginError.textContent = 'Server se connect nahi ho paya.';
    loginError.style.display = 'block';
  }
});

logoutBtn.addEventListener('click', () => {
  sessionStorage.removeItem('adminPin');
  adminPin = '';
  pinInput.value = '';
  showLogin();
});

async function loadDashboard() {
  try {
    const data = await apiFetch('/api/admin/documents');
    allDocuments = data.documents || [];
    currentSettings = data.settings || {};
    resolvedBaseUrl = data.resolvedBaseUrl || window.location.origin;

    f('headerCompanyName').textContent = currentSettings.companyName || 'Document Registry';
    const adminBrandMark = document.querySelector('.brand-mark');
    if (currentSettings.companyLogo) {
      adminBrandMark.style.background = '#ffffff';
      adminBrandMark.style.border = '1px solid var(--border)';
      adminBrandMark.style.padding = '3px';
      adminBrandMark.innerHTML = `<img src="${escapeHtml(currentSettings.companyLogo)}" alt="Logo" style="width:100%;height:100%;object-fit:contain;border-radius:6px;" />`;
    } else {
      adminBrandMark.style.background = 'var(--navy)';
      adminBrandMark.style.border = 'none';
      adminBrandMark.style.padding = '0';
      adminBrandMark.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>`;
    }

    updateStats();
    renderTable();
  } catch (err) {
    console.error(err);
  }
}

function updateStats() {
  const total = allDocuments.length;
  const active = allDocuments.filter((d) => d.status === 'active').length;
  const revoked = total - active;
  f('statTotal').textContent = total;
  f('statActive').textContent = active;
  f('statRevoked').textContent = revoked;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

window.toggleDocStatus = async function (id) {
  const doc = allDocuments.find((d) => d.id === id);
  if (!doc) return;
  const nextStatus = doc.status === 'active' ? 'revoked' : 'active';
  try {
    await apiFetch(`/api/admin/documents/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({
        status: nextStatus,
        statusEn: nextStatus === 'active' ? 'Valid document' : 'Revoked document',
        statusAr: nextStatus === 'active' ? 'الوثيقة صالحة' : 'الوثيقة ملغاة'
      })
    });
    showToast(`${id} ab ${nextStatus === 'active' ? 'Valid' : 'Revoked'} hai.`);
    loadDashboard();
  } catch (err) {
    showToast(err.message);
  }
};

window.duplicateDoc = function (id) {
  const doc = allDocuments.find((d) => d.id === id);
  if (!doc) return;
  editingDocId = null;
  f('docId').value = '';
  f('docId').disabled = false;
  f('docStatus').value = doc.status || 'active';

  FIELD_IDS.forEach((fid) => {
    const key = KEY_MAP[fid];
    f(fid).value = doc[key] || '';
    if (fid.endsWith('Ar')) {
      f(fid).dataset.manual = doc[key] ? '1' : '0';
    }
  });

  extraFieldsList.innerHTML = '';
  if (Array.isArray(doc.extraFields)) {
    doc.extraFields.forEach((item) => addExtraFieldRow(item.label, item.value, item.valueAr || ''));
  }

  pendingDocFileBase64 = null;
  pendingDocFileName = '';
  pendingDocFileMime = '';
  removeDocFileFlag = false;
  f('docFileInput').value = '';
  if (doc.hasUploadedFile) {
    f('docFileStatus').textContent = `Attached: ${doc.uploadedFileName}`;
    f('removeDocFileBtn').style.display = 'inline-flex';
  } else {
    f('docFileStatus').textContent = 'No file attached';
    f('removeDocFileBtn').style.display = 'none';
  }

  formTitle.textContent = `Duplicate from ${doc.id}`;
  saveDocBtn.textContent = 'Save New Document & Generate QR';
  cancelEditBtn.style.display = 'inline-flex';
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

function renderTable() {
  const q = searchInput.value.trim().toLowerCase();
  const filtered = allDocuments.filter((doc) => {
    if (!q) return true;
    return (
      doc.id.toLowerCase().includes(q) ||
      doc.candidateName.toLowerCase().includes(q) ||
      doc.designation.toLowerCase().includes(q) ||
      doc.type.toLowerCase().includes(q)
    );
  });

  if (filtered.length === 0) {
    docTableBody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align:center; color: var(--text-muted); padding: 36px;">
          Koi document nahi mila. Left side form se naya document add karein.
        </td>
      </tr>`;
    return;
  }

  docTableBody.innerHTML = filtered
    .map(
      (doc) => `
    <tr>
      <td>
        <div class="mono" style="font-weight: 600; font-size: 13px;">${escapeHtml(doc.id)}</div>
        <div style="font-size: 12px; color: var(--text-muted);">Issued: ${escapeHtml(doc.issueDate)}</div>
      </td>
      <td>
        <div style="font-weight: 600;">${escapeHtml(doc.candidateName)}</div>
        <div style="font-size: 12px; color: var(--text-secondary);">
          ${escapeHtml(doc.designation)}${doc.department ? ' · ' + escapeHtml(doc.department) : ''}
        </div>
      </td>
      <td>
        <span style="font-size: 13px; font-weight: 500;">${escapeHtml(doc.type)}</span>
        ${doc.hasUploadedFile ? `<div style="font-size: 11px; color: var(--verified); margin-top: 2px;" title="${escapeHtml(doc.uploadedFileName)}">📎 File attached</div>` : ''}
      </td>
      <td>
        <button type="button" onclick="toggleDocStatus('${escapeHtml(doc.id)}')" title="Click to toggle Valid / Revoked" class="badge ${doc.status === 'active' ? 'badge-active' : 'badge-revoked'}" style="cursor: pointer;">
          ${doc.status === 'active' ? '● Valid' : '● Revoked'}
        </button>
      </td>
      <td>
        <div class="row-actions" style="flex-wrap: wrap;">
          <button class="btn btn-primary btn-sm" onclick="openQrModal('${escapeHtml(doc.id)}')">QR</button>
          <button class="btn btn-verified btn-sm" onclick="generatePdfForDoc('${escapeHtml(doc.id)}')">PDF</button>
          <a class="btn btn-secondary btn-sm" href="/verify/${encodeURIComponent(doc.id)}" target="_blank">View</a>
          <button class="btn btn-secondary btn-sm" onclick="startEdit('${escapeHtml(doc.id)}')">Edit</button>
          <button class="btn btn-secondary btn-sm" onclick="duplicateDoc('${escapeHtml(doc.id)}')">Copy</button>
          <button class="btn btn-danger btn-sm" onclick="deleteDoc('${escapeHtml(doc.id)}')">Delete</button>
        </div>
      </td>
    </tr>`
    )
    .join('');
}

searchInput.addEventListener('input', renderTable);

function addExtraFieldRow(label = '', value = '', valueAr = '') {
  const row = document.createElement('div');
  row.style.cssText = 'display: grid; grid-template-columns: 1fr 1fr 1fr auto; gap: 6px; align-items: center;';
  row.innerHTML = `
    <input type="text" class="extra-label" placeholder="Label" value="${escapeHtml(label)}" />
    <input type="text" class="extra-value" placeholder="English Value" value="${escapeHtml(value)}" />
    <input type="text" class="extra-value-ar" dir="rtl" placeholder="Arabic (Optional)" value="${escapeHtml(valueAr)}" />
    <button type="button" class="btn btn-danger btn-sm" title="Remove">✕</button>
  `;
  row.querySelector('button').addEventListener('click', () => row.remove());
  extraFieldsList.appendChild(row);
}

addExtraFieldBtn.addEventListener('click', () => addExtraFieldRow());

function getExtraFieldsPayload() {
  const rows = extraFieldsList.querySelectorAll('div');
  const result = [];
  rows.forEach((row) => {
    const label = row.querySelector('.extra-label')?.value.trim();
    const value = row.querySelector('.extra-value')?.value.trim();
    const valueAr = row.querySelector('.extra-value-ar')?.value.trim();
    if (label && (value || valueAr)) result.push({ label, value, valueAr });
  });
  return result;
}

f('docStatus').addEventListener('change', () => {
  f('statusAr').value = f('docStatus').value === 'revoked' ? 'الوثيقة ملغاة' : 'الوثيقة صالحة';
});

let pendingDocFileBase64 = null;
let pendingDocFileName = '';
let pendingDocFileMime = '';
let removeDocFileFlag = false;

f('docFileInput').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) {
    showToast('File size 20MB se chhoti honi chahiye.');
    e.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    pendingDocFileBase64 = reader.result;
    pendingDocFileName = file.name;
    pendingDocFileMime = file.type || 'application/octet-stream';
    removeDocFileFlag = false;
    f('docFileStatus').textContent = `Selected: ${file.name}`;
    f('removeDocFileBtn').style.display = 'inline-flex';
  };
  reader.readAsDataURL(file);
});

f('removeDocFileBtn').addEventListener('click', () => {
  pendingDocFileBase64 = null;
  pendingDocFileName = '';
  pendingDocFileMime = '';
  removeDocFileFlag = true;
  f('docFileInput').value = '';
  f('docFileStatus').textContent = 'No file attached';
  f('removeDocFileBtn').style.display = 'none';
});

function resetForm() {
  editingDocId = null;
  docForm.reset();
  extraFieldsList.innerHTML = '';
  pendingDocFileBase64 = null;
  pendingDocFileName = '';
  pendingDocFileMime = '';
  removeDocFileFlag = false;
  f('docFileInput').value = '';
  f('docFileStatus').textContent = 'No file attached';
  f('removeDocFileBtn').style.display = 'none';
  f('docId').disabled = false;
  f('docType').value = 'Offer Letter';
  f('docTypeAr').value = 'خطاب عرض عمل';
  ['docTypeAr', 'candidateNameAr', 'designationAr', 'nationalityAr', 'genderAr', 'visaTypeAr', 'passportTypeAr', 'embassyStatusAr'].forEach((id) => {
    if (f(id)) f(id).dataset.manual = '0';
  });
  f('documentVersion').value = '2.0';
  f('statusAr').value = 'الوثيقة صالحة';
  f('issueDate').value = new Date().toISOString().slice(0, 10);
  formTitle.textContent = 'Add New Document';
  saveDocBtn.textContent = 'Save Document & Generate QR';
  cancelEditBtn.style.display = 'none';
}

cancelEditBtn.addEventListener('click', resetForm);

const FIELD_IDS = [
  'docType',
  'docTypeAr',
  'documentVersion',
  'statusAr',
  'candidateName',
  'candidateNameAr',
  'designation',
  'designationAr',
  'nationality',
  'nationalityAr',
  'gender',
  'genderAr',
  'birthDate',
  'reference',
  'issueDate',
  'validUntil',
  'sponsor',
  'visaType',
  'visaTypeAr',
  'visaNumber',
  'periodOfStay',
  'visaIssue',
  'passportNumber',
  'passportType',
  'passportTypeAr',
  'expiryDateResident',
  'passportIssueDate',
  'passportExpiryDate',
  'embassyStatus',
  'embassyStatusAr',
  'department',
  'remarks'
];

const KEY_MAP = {
  docType: 'type',
  docTypeAr: 'typeAr',
  documentVersion: 'documentVersion',
  statusAr: 'statusAr',
  candidateName: 'candidateName',
  candidateNameAr: 'candidateNameAr',
  designation: 'designation',
  designationAr: 'designationAr',
  nationality: 'nationality',
  nationalityAr: 'nationalityAr',
  gender: 'gender',
  genderAr: 'genderAr',
  birthDate: 'birthDate',
  reference: 'reference',
  issueDate: 'issueDate',
  validUntil: 'validUntil',
  sponsor: 'sponsor',
  visaType: 'visaType',
  visaTypeAr: 'visaTypeAr',
  visaNumber: 'visaNumber',
  periodOfStay: 'periodOfStay',
  visaIssue: 'visaIssue',
  passportNumber: 'passportNumber',
  passportType: 'passportType',
  passportTypeAr: 'passportTypeAr',
  expiryDateResident: 'expiryDateResident',
  passportIssueDate: 'passportIssueDate',
  passportExpiryDate: 'passportExpiryDate',
  embassyStatus: 'embassyStatus',
  embassyStatusAr: 'embassyStatusAr',
  department: 'department',
  remarks: 'remarks'
};

window.startEdit = function (id) {
  const doc = allDocuments.find((d) => d.id === id);
  if (!doc) return;
  editingDocId = doc.id;
  f('docId').value = doc.id;
  f('docId').disabled = true;
  f('docStatus').value = doc.status || 'active';

  FIELD_IDS.forEach((fid) => {
    const key = KEY_MAP[fid];
    f(fid).value = doc[key] || '';
    if (fid.endsWith('Ar')) {
      f(fid).dataset.manual = doc[key] ? '1' : '0';
    }
  });

  extraFieldsList.innerHTML = '';
  if (Array.isArray(doc.extraFields)) {
    doc.extraFields.forEach((item) => addExtraFieldRow(item.label, item.value, item.valueAr || ''));
  }

  pendingDocFileBase64 = null;
  pendingDocFileName = '';
  pendingDocFileMime = '';
  removeDocFileFlag = false;
  f('docFileInput').value = '';
  if (doc.hasUploadedFile) {
    f('docFileStatus').textContent = `Attached: ${doc.uploadedFileName}`;
    f('removeDocFileBtn').style.display = 'inline-flex';
  } else {
    f('docFileStatus').textContent = 'No file attached';
    f('removeDocFileBtn').style.display = 'none';
  }

  formTitle.textContent = `Edit ${doc.id}`;
  saveDocBtn.textContent = 'Update Document';
  cancelEditBtn.style.display = 'inline-flex';
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

window.deleteDoc = async function (id) {
  if (!confirm(`Kya aap sach mein "${id}" ko delete karna chahte hain?`)) return;
  try {
    await apiFetch(`/api/admin/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    showToast(`Document ${id} delete ho gaya.`);
    if (editingDocId === id) resetForm();
    loadDashboard();
  } catch (err) {
    showToast(err.message);
  }
};

docForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    id: f('docId').value.trim(),
    status: f('docStatus').value,
    extraFields: getExtraFieldsPayload()
  };

  FIELD_IDS.forEach((fid) => {
    payload[KEY_MAP[fid]] = f(fid).value.trim();
  });

  if (pendingDocFileBase64) {
    payload.uploadedFileBase64 = pendingDocFileBase64;
    payload.uploadedFileName = pendingDocFileName;
    payload.uploadedFileMime = pendingDocFileMime;
  } else if (removeDocFileFlag) {
    payload.removeUploadedFile = true;
  }

  try {
    if (editingDocId) {
      await apiFetch(`/api/admin/documents/${encodeURIComponent(editingDocId)}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      showToast('Document updated!');
      const updatedId = editingDocId;
      resetForm();
      await loadDashboard();
      openQrModal(updatedId);
    } else {
      const data = await apiFetch('/api/admin/documents', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      showToast('Document saved! QR Code ready hai.');
      resetForm();
      await loadDashboard();
      openQrModal(data.document.id);
    }
  } catch (err) {
    showToast(err.message);
  }
});

let currentQrDocId = '';

window.openQrModal = function (id) {
  currentQrDocId = id;
  const verifyUrl = `${resolvedBaseUrl}/verify/${encodeURIComponent(id)}`;
  const qrSrc = `/api/qr/${encodeURIComponent(id)}?t=${Date.now()}`;

  qrModalSub.textContent = id;
  qrModalImg.src = qrSrc;
  qrModalUrl.textContent = verifyUrl;
  downloadQrBtn.href = `/api/qr/${encodeURIComponent(id)}?download=1`;
  downloadQrBtn.download = `QR-${id}.png`;
  openVerifyPageBtn.href = `/verify/${encodeURIComponent(id)}`;
  qrModal.classList.add('open');
};

f('closeQrModal').addEventListener('click', () => {
  qrModal.classList.remove('open');
});

qrModal.addEventListener('click', (e) => {
  if (e.target === qrModal) qrModal.classList.remove('open');
});

copyVerifyLinkBtn.addEventListener('click', async () => {
  const url = `${resolvedBaseUrl}/verify/${encodeURIComponent(currentQrDocId)}`;
  try {
    await navigator.clipboard.writeText(url);
    showToast('Verification link copied!');
  } catch {
    showToast(url);
  }
});

downloadBadgeBtn.addEventListener('click', () => {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const canvas = document.createElement('canvas');
    const width = 400;
    const height = 470;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, width - 16, height - 16);

    ctx.drawImage(img, 40, 28, 320, 320);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(currentQrDocId, width / 2, 385);

    ctx.fillStyle = '#475569';
    ctx.font = '15px sans-serif';
    ctx.fillText('Scan to Verify Authenticity', width / 2, 418);

    ctx.fillStyle = '#64748b';
    ctx.font = '13px sans-serif';
    ctx.fillText(currentSettings.companyName || '', width / 2, 444);

    const link = document.createElement('a');
    link.download = `Badge-${currentQrDocId}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };
  img.src = `/api/qr/${encodeURIComponent(currentQrDocId)}`;
});

function updateLogoPreview(dataUrl) {
  const box = f('logoPreviewBox');
  f('settingLogoData').value = dataUrl || '';
  if (dataUrl) {
    box.innerHTML = `<img src="${escapeHtml(dataUrl)}" alt="Logo" style="width:100%;height:100%;object-fit:contain;" />`;
  } else {
    box.innerHTML = `<span style="font-size: 11px; color: var(--text-muted);">No Logo</span>`;
  }
}

f('logoFileInput').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) {
    showToast('Logo image 2MB se chhoti honi chahiye.');
    e.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => updateLogoPreview(reader.result);
  reader.readAsDataURL(file);
});

f('removeLogoBtn').addEventListener('click', () => {
  f('logoFileInput').value = '';
  updateLogoPreview('');
});

function getQrDesignFromInputs() {
  return {
    darkColor: f('qrDarkColor').value || '#0f172a',
    lightColor: f('qrLightColor').value || '#ffffff',
    centerImage: f('settingQrCenterData').value || '',
    centerSizePct: Number(f('qrCenterSize').value) || 26,
    centerZoom: Number(f('qrCenterZoom').value) || 100,
    centerOffsetX: Number(f('qrCenterOffsetX').value) || 0,
    centerOffsetY: Number(f('qrCenterOffsetY').value) || 0,
    centerFit: f('qrCenterFit').value || 'contain',
    removeBg: f('qrRemoveBg').checked,
    whiteBacking: f('qrWhiteBacking').checked
  };
}

let qrPreviewTimer = null;
function verifyQrPreviewScannable(imgEl) {
  const statusEl = f('qrScanStatus');
  if (!statusEl) return;
  if (!window.jsQR) {
    statusEl.textContent = 'Ready (Safe scan size)';
    statusEl.style.color = 'var(--verified)';
    return;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = imgEl.naturalWidth || 512;
    canvas.height = imgEl.naturalHeight || 512;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(imgEl, 0, 0, canvas.width, canvas.height);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = window.jsQR(imgData.data, canvas.width, canvas.height);
    if (code && code.data) {
      statusEl.textContent = '✅ Scannable Link Active';
      statusEl.title = code.data;
      statusEl.style.background = 'var(--verified-bg)';
      statusEl.style.color = 'var(--verified)';
      statusEl.style.borderColor = 'var(--verified-border)';
    } else {
      statusEl.textContent = '❌ Scan nahi ho rha — Size kam karein';
      statusEl.style.background = 'var(--danger-bg)';
      statusEl.style.color = 'var(--danger)';
      statusEl.style.borderColor = 'var(--danger-border)';
    }
  } catch {
    statusEl.textContent = 'Preview loaded';
  }
}

async function refreshQrDesignPreview() {
  clearTimeout(qrPreviewTimer);
  qrPreviewTimer = setTimeout(async () => {
    try {
      const res = await fetch('/api/admin/qr-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-pin': adminPin },
        body: JSON.stringify({ qrDesign: getQrDesignFromInputs() })
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const prevUrl = f('qrDesignPreviewImg').dataset.blobUrl;
      if (prevUrl) URL.revokeObjectURL(prevUrl);
      const url = URL.createObjectURL(blob);
      const imgEl = f('qrDesignPreviewImg');
      imgEl.onload = () => verifyQrPreviewScannable(imgEl);
      imgEl.src = url;
      imgEl.dataset.blobUrl = url;
    } catch {
      // Ignore
    }
  }, 150);
}

f('qrCenterFileInput').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    showToast('QR design image 5MB se chhoti honi chahiye.');
    e.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 320;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      f('settingQrCenterData').value = c.toDataURL('image/png');
      refreshQrDesignPreview();
    };
    img.onerror = () => {
      f('settingQrCenterData').value = reader.result;
      refreshQrDesignPreview();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});

f('removeQrCenterBtn').addEventListener('click', () => {
  f('qrCenterFileInput').value = '';
  f('settingQrCenterData').value = '';
  f('qrDarkColor').value = '#0f172a';
  f('qrLightColor').value = '#ffffff';
  f('qrCenterSize').value = '26';
  f('qrCenterSizeLabel').textContent = '26%';
  f('qrCenterZoom').value = '100';
  f('qrCenterZoomLabel').textContent = '100%';
  f('qrCenterOffsetX').value = '0';
  f('qrCenterOffsetXLabel').textContent = '0%';
  f('qrCenterOffsetY').value = '0';
  f('qrCenterOffsetYLabel').textContent = '0%';
  f('qrCenterFit').value = 'contain';
  f('qrRemoveBg').checked = true;
  f('qrWhiteBacking').checked = false;
  refreshQrDesignPreview();
});

['qrDarkColor', 'qrLightColor', 'qrRemoveBg', 'qrWhiteBacking', 'qrCenterFit'].forEach((id) => {
  f(id).addEventListener('input', refreshQrDesignPreview);
  f(id).addEventListener('change', refreshQrDesignPreview);
});

f('qrCenterSize').addEventListener('input', () => {
  f('qrCenterSizeLabel').textContent = f('qrCenterSize').value + '%';
  refreshQrDesignPreview();
});

f('qrCenterZoom').addEventListener('input', () => {
  f('qrCenterZoomLabel').textContent = f('qrCenterZoom').value + '%';
  refreshQrDesignPreview();
});

f('qrCenterOffsetX').addEventListener('input', () => {
  f('qrCenterOffsetXLabel').textContent = f('qrCenterOffsetX').value + '%';
  refreshQrDesignPreview();
});

f('qrCenterOffsetY').addEventListener('input', () => {
  f('qrCenterOffsetYLabel').textContent = f('qrCenterOffsetY').value + '%';
  refreshQrDesignPreview();
});

const qrDesignModal = f('qrDesignModal');

function openQrDesignModal() {
  const qd = currentSettings.qrDesign || {};
  f('qrCenterFileInput').value = '';
  f('settingQrCenterData').value = qd.centerImage || '';
  f('qrDarkColor').value = qd.darkColor || '#0f172a';
  f('qrLightColor').value = qd.lightColor || '#ffffff';
  const clampedSize = Math.max(10, Math.min(32, Number(qd.centerSizePct) || 26));
  f('qrCenterSize').value = String(clampedSize);
  f('qrCenterSizeLabel').textContent = clampedSize + '%';
  f('qrCenterZoom').value = String(qd.centerZoom || 100);
  f('qrCenterZoomLabel').textContent = (qd.centerZoom || 100) + '%';
  f('qrCenterOffsetX').value = String(qd.centerOffsetX || 0);
  f('qrCenterOffsetXLabel').textContent = (qd.centerOffsetX || 0) + '%';
  f('qrCenterOffsetY').value = String(qd.centerOffsetY || 0);
  f('qrCenterOffsetYLabel').textContent = (qd.centerOffsetY || 0) + '%';
  f('qrCenterFit').value = qd.centerFit || 'contain';
  f('qrRemoveBg').checked = qd.removeBg !== false;
  f('qrWhiteBacking').checked = qd.whiteBacking === true;
  refreshQrDesignPreview();
  qrDesignModal.classList.add('open');
}

f('qrDesignBtn').addEventListener('click', openQrDesignModal);
f('closeQrDesignModal').addEventListener('click', () => qrDesignModal.classList.remove('open'));
qrDesignModal.addEventListener('click', (e) => {
  if (e.target === qrDesignModal) qrDesignModal.classList.remove('open');
});

document.querySelectorAll('.qr-preset').forEach((btn) => {
  btn.addEventListener('click', () => {
    f('qrDarkColor').value = btn.dataset.dark;
    f('qrLightColor').value = btn.dataset.light;
    refreshQrDesignPreview();
  });
});

f('saveQrDesignBtn').addEventListener('click', async () => {
  try {
    await apiFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({
        qrDesign: getQrDesignFromInputs()
      })
    });
    qrDesignModal.classList.remove('open');
    showToast('Custom QR Design saved! Naya QR ab har document par apply hoga.');
    loadDashboard();
  } catch (err) {
    showToast(err.message);
  }
});

settingsBtn.addEventListener('click', () => {
  updateLogoPreview(currentSettings.companyLogo || '');
  f('logoFileInput').value = '';
  f('settingCompanyName').value = currentSettings.companyName || '';
  f('settingTagline').value = currentSettings.companyTagline || '';
  f('settingAuthorityText').value = currentSettings.authorityText || '';
  f('settingPageTitle').value = currentSettings.pageTitle || 'Verification Details';
  f('settingDownloadText').value = currentSettings.downloadBtnText || 'Download';
  f('settingSignatory').value = currentSettings.signatoryName || '';
  f('settingBaseUrl').value = currentSettings.publicBaseUrl || '';
  settingsModal.classList.add('open');
});

f('closeSettingsModal').addEventListener('click', () => {
  settingsModal.classList.remove('open');
});

settingsModal.addEventListener('click', (e) => {
  if (e.target === settingsModal) settingsModal.classList.remove('open');
});

settingsForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await apiFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({
        companyLogo: f('settingLogoData').value,
        companyName: f('settingCompanyName').value,
        companyTagline: f('settingTagline').value,
        authorityText: f('settingAuthorityText').value,
        pageTitle: f('settingPageTitle').value,
        downloadBtnText: f('settingDownloadText').value,
        signatoryName: f('settingSignatory').value,
        publicBaseUrl: f('settingBaseUrl').value
      })
    });
    settingsModal.classList.remove('open');
    showToast('Logo & Portal settings updated!');
    loadDashboard();
  } catch (err) {
    showToast(err.message);
  }
});

// PDF Template & Dynamic QR Generator
if (window.pdfjsLib) {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

const templateModal = f('templateModal');
const templatePdfInput = f('templatePdfInput');
const pdfPreviewCanvas = f('pdfPreviewCanvas');
const pdfPreviewStage = f('pdfPreviewStage');
const pdfOverlayLayer = f('pdfOverlayLayer');

let currentTemplate = {
  fileName: '',
  fields: [],
  qrBox: { xPct: 0.78, yPct: 0.75, sizePct: 0.14, enabled: true }
};
let pendingPdfBase64 = null;
let hasServerTemplate = false;

window.generatePdfForDoc = async function (docId) {
  try {
    const res = await fetch(`/api/admin/generate-pdf/${encodeURIComponent(docId)}`, {
      headers: { 'x-admin-pin': adminPin }
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      if (res.status === 404 && errData.error && errData.error.includes('template')) {
        showToast(errData.error);
        openTemplateModal();
        return;
      }
      throw new Error(errData.error || 'PDF generate nahi ho paya');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${docId}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Filled PDF (${docId}) downloaded!`);
  } catch (err) {
    showToast(err.message);
  }
};

f('generatePdfFromModalBtn').addEventListener('click', () => {
  if (currentQrDocId) {
    generatePdfForDoc(currentQrDocId);
  }
});

async function openTemplateModal() {
  templateModal.classList.add('open');
  pendingPdfBase64 = null;
  templatePdfInput.value = '';
  try {
    const data = await apiFetch('/api/admin/template');
    hasServerTemplate = Boolean(data.hasTemplate);
    if (data.template) {
      currentTemplate = {
        fileName: data.template.fileName || 'template.pdf',
        fields: Array.isArray(data.template.fields) ? data.template.fields : [],
        qrBox: data.template.qrBox || { xPct: 0.78, yPct: 0.75, sizePct: 0.14, enabled: true },
        acroFields: data.template.acroFields || []
      };
      f('templateFileStatus').textContent = `Active PDF: ${currentTemplate.fileName}`;
      f('deleteTemplateBtn').style.display = 'inline-flex';
      f('qrSizeSlider').value = Math.round((currentTemplate.qrBox.sizePct || 0.14) * 100);
      f('qrEnabledCheck').checked = currentTemplate.qrBox.enabled !== false;

      if (currentTemplate.acroFields && currentTemplate.acroFields.length > 0) {
        f('acroFieldsBanner').style.display = 'block';
        f('acroFieldsBanner').textContent =
          `Auto-detected ${currentTemplate.acroFields.length} fillable form fields: ` +
          currentTemplate.acroFields.map((af) => af.name).join(', ');
      } else {
        f('acroFieldsBanner').style.display = 'none';
      }

      await renderPdfFromUrl('/api/admin/template/pdf', currentTemplate.fields.length === 0);
    } else {
      currentTemplate = {
        fileName: '',
        fields: [],
        qrBox: { xPct: 0.78, yPct: 0.75, sizePct: 0.14, enabled: true }
      };
      f('templateFileStatus').textContent = 'No PDF uploaded';
      f('deleteTemplateBtn').style.display = 'none';
      f('acroFieldsBanner').style.display = 'none';
      const ctx = pdfPreviewCanvas.getContext('2d');
      pdfPreviewCanvas.width = 520;
      pdfPreviewCanvas.height = 300;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, 520, 300);
      ctx.fillStyle = '#64748b';
      ctx.font = '15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Upload a PDF file above to preview & place fields', 260, 150);
      renderTemplateOverlays();
    }
  } catch (err) {
    showToast(err.message);
  }
}

f('templateModalBtn').addEventListener('click', openTemplateModal);
f('closeTemplateModal').addEventListener('click', () => templateModal.classList.remove('open'));
templateModal.addEventListener('click', (e) => {
  if (e.target === templateModal) templateModal.classList.remove('open');
});

f('placerMode').addEventListener('change', () => {
  const mode = f('placerMode').value;
  f('fieldControls').style.display = mode === 'field' ? 'flex' : 'none';
  f('qrControls').style.display = mode === 'qr' ? 'flex' : 'none';
});

f('qrSizeSlider').addEventListener('input', () => {
  currentTemplate.qrBox.sizePct = Number(f('qrSizeSlider').value) / 100;
  renderTemplateOverlays();
});

f('qrEnabledCheck').addEventListener('change', () => {
  currentTemplate.qrBox.enabled = f('qrEnabledCheck').checked;
  renderTemplateOverlays();
});

async function renderPdfFromUrl(url, shouldScan = false) {
  if (!window.pdfjsLib) return;
  const res = await fetch(url, { headers: { 'x-admin-pin': adminPin } });
  if (!res.ok) return;
  const buf = await res.arrayBuffer();
  await renderPdfFromBytes(new Uint8Array(buf), shouldScan);
}

async function renderPdfFromBytes(uint8, isNewUpload = false) {
  if (!window.pdfjsLib) return;
  const pdf = await window.pdfjsLib.getDocument({ data: uint8 }).promise;
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 1.15 });
  pdfPreviewCanvas.width = viewport.width;
  pdfPreviewCanvas.height = viewport.height;
  const ctx = pdfPreviewCanvas.getContext('2d');
  await page.render({ canvasContext: ctx, viewport }).promise;

  if (isNewUpload) {
    try {
      const textContent = await page.getTextContent();
      const detected = scanPdfLabels(textContent.items || [], viewport);
      if (detected.length > 0) {
        currentTemplate.fields = detected;
        showToast(`PDF scanned! ${detected.length} fields auto-detected. Save Template Layout dabayein.`);
      } else {
        showToast('PDF loaded! PDF par click karke fields & QR set karein, phir Save karein.');
      }
    } catch {
      // Ignore text scan failure for scanned-image PDFs
    }
  }
  renderTemplateOverlays();
}

function scanPdfLabels(items, viewport) {
  const rules = [
    { key: 'candidateName', label: 'Candidate Name', re: /\b(candidate\s*name|full\s*name|employee\s*name|applicant\s*name|name)\b/i },
    { key: 'id', label: 'Document / Visa ID', re: /\b(visa\s*no|visa\s*number|document\s*id|doc\s*id|id\s*no)\b/i },
    { key: 'designation', label: 'Occupation / Designation', re: /\b(occupation|designation|job\s*title|position|role)\b/i },
    { key: 'nationality', label: 'Nationality', re: /\b(nationality|citizenship)\b/i },
    { key: 'passportNumber', label: 'Passport Number', re: /\b(passport\s*no|passport\s*number|passport)\b/i },
    { key: 'issueDate', label: 'Issue Date', re: /\b(issue\s*date|date\s*of\s*issue|issued\s*on)\b/i },
    { key: 'validUntil', label: 'Expiry / Valid Until', re: /\b(expiry\s*date|valid\s*until|date\s*of\s*expiry|expires\s*on)\b/i },
    { key: 'birthDate', label: 'Birth Date', re: /\b(birth\s*date|date\s*of\s*birth|dob)\b/i },
    { key: 'gender', label: 'Gender', re: /\b(gender|sex)\b/i },
    { key: 'sponsor', label: 'Sponsor / Company', re: /\b(sponsor|employer|company\s*name)\b/i },
    { key: 'reference', label: 'Reference No', re: /\b(reference\s*no|ref\s*no|reference)\b/i },
    { key: 'department', label: 'Department', re: /\b(department)\b/i }
  ];

  const found = [];
  const seenKeys = new Set();

  // Pass 1: Match exact values from any existing document in the registry (best for filled PDFs)
  const valueKeys = [
    ['candidateName', 'Candidate Name'],
    ['id', 'Document / Visa ID'],
    ['passportNumber', 'Passport Number'],
    ['designation', 'Occupation / Designation'],
    ['nationality', 'Nationality'],
    ['reference', 'Reference No'],
    ['issueDate', 'Issue Date'],
    ['validUntil', 'Expiry / Valid Until'],
    ['birthDate', 'Birth Date'],
    ['gender', 'Gender']
  ];

  for (const item of items) {
    const str = String(item.str || '').trim();
    if (!str || str.length < 3) continue;
    const upper = str.toUpperCase();
    for (const doc of allDocuments) {
      for (const [key, label] of valueKeys) {
        if (seenKeys.has(key)) continue;
        const val = String(doc[key] || '').trim();
        if (val && val.length >= 3 && upper === val.toUpperCase()) {
          const tx = window.pdfjsLib.Util.transform(viewport.transform, item.transform);
          const xPct = Math.max(0.02, Math.min(0.85, tx[4] / viewport.width));
          const yPct = Math.max(0.02, Math.min(0.94, (tx[5] - 11) / viewport.height));
          seenKeys.add(key);
          found.push({
            key,
            label,
            xPct,
            yPct,
            fontSize: 11,
            color: '#0f172a',
            maskBg: true,
            bold: true
          });
        }
      }
    }
  }

  // Pass 2: Match label keywords for any remaining fields
  for (const item of items) {
    const str = String(item.str || '').trim();
    if (!str || str.length > 45) continue;
    for (const rule of rules) {
      if (seenKeys.has(rule.key)) continue;
      if (rule.re.test(str)) {
        const tx = window.pdfjsLib.Util.transform(viewport.transform, item.transform);
        const labelX = tx[4];
        const labelY = tx[5];
        const itemW = (item.width || 60) * viewport.scale;
        const xPct = Math.max(0.02, Math.min(0.75, (labelX + itemW + 10) / viewport.width));
        const yPct = Math.max(0.02, Math.min(0.94, (labelY - 11) / viewport.height));
        seenKeys.add(rule.key);
        found.push({
          key: rule.key,
          label: rule.label,
          xPct,
          yPct,
          fontSize: 11,
          color: '#0f172a',
          maskBg: true,
          bold: true
        });
        break;
      }
    }
  }
  return found;
}

f('scanTemplateBtn').addEventListener('click', async () => {
  if (!pendingPdfBase64 && !hasServerTemplate) {
    showToast('Pehle ek PDF file upload karein.');
    return;
  }
  currentTemplate.fields = [];
  if (pendingPdfBase64) {
    const base64 = pendingPdfBase64.split(',')[1];
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    await renderPdfFromBytes(bytes, true);
  } else {
    await renderPdfFromUrl('/api/admin/template/pdf', true);
  }
});

templatePdfInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (file.size > 12 * 1024 * 1024) {
    showToast('PDF file 12MB se chhoti honi chahiye.');
    e.target.value = '';
    return;
  }
  currentTemplate.fileName = file.name;
  currentTemplate.fields = [];
  f('templateFileStatus').textContent = `Selected: ${file.name} (Click Save Template Layout)`;
  const reader = new FileReader();
  reader.onload = async () => {
    pendingPdfBase64 = reader.result;
    const base64 = reader.result.split(',')[1];
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    await renderPdfFromBytes(bytes, true);
  };
  reader.readAsDataURL(file);
});

pdfPreviewStage.addEventListener('click', (e) => {
  if (!pendingPdfBase64 && !hasServerTemplate) {
    showToast('Pehle upar se ek PDF file upload karein.');
    return;
  }
  const rect = pdfPreviewCanvas.getBoundingClientRect();
  const xPct = Math.max(0, Math.min(0.95, (e.clientX - rect.left) / rect.width));
  const yPct = Math.max(0, Math.min(0.95, (e.clientY - rect.top) / rect.height));

  const mode = f('placerMode').value;
  if (mode === 'qr') {
    currentTemplate.qrBox = {
      xPct,
      yPct,
      sizePct: Number(f('qrSizeSlider').value) / 100,
      enabled: f('qrEnabledCheck').checked
    };
  } else {
    const sel = f('placerFieldKey');
    const key = sel.value;
    const label = sel.options[sel.selectedIndex].text;
    const existingIdx = currentTemplate.fields.findIndex((item) => item.key === key);
    const fieldObj = {
      key,
      label,
      xPct,
      yPct,
      fontSize: Number(f('placerFontSize').value) || 12,
      color: f('placerColor').value || '#0f172a',
      maskBg: f('placerMaskBg').checked,
      bold: true
    };
    if (existingIdx >= 0) {
      currentTemplate.fields[existingIdx] = fieldObj;
    } else {
      currentTemplate.fields.push(fieldObj);
    }
  }
  renderTemplateOverlays();
});

window.removeTemplateField = function (idx) {
  currentTemplate.fields.splice(idx, 1);
  renderTemplateOverlays();
};

function renderTemplateOverlays() {
  pdfOverlayLayer.innerHTML = '';
  const listEl = f('placedFieldsList');

  if (!currentTemplate.fields || currentTemplate.fields.length === 0) {
    listEl.innerHTML = '<span style="color: var(--text-muted);">PDF par click karke fields place karein.</span>';
  } else {
    listEl.innerHTML = currentTemplate.fields
      .map(
        (fld, idx) => `
      <div style="display:flex;align-items:center;justify-content:space-between;background:var(--surface-subtle);padding:5px 8px;border-radius:6px;border:1px solid var(--border);">
        <span><strong>${escapeHtml(fld.label)}</strong> (${fld.fontSize}px)</span>
        <button type="button" class="btn btn-danger btn-sm" style="padding:2px 7px;font-size:11px;" onclick="removeTemplateField(${idx})">✕</button>
      </div>`
      )
      .join('');
  }

  (currentTemplate.fields || []).forEach((fld) => {
    const tag = document.createElement('div');
    tag.style.cssText = `position:absolute;left:${fld.xPct * 100}%;top:${fld.yPct * 100}%;background:rgba(29,78,216,0.9);color:#fff;font-size:11px;font-weight:600;padding:2px 6px;border-radius:4px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.2);`;
    tag.textContent = `{${fld.label}}`;
    pdfOverlayLayer.appendChild(tag);
  });

  if (currentTemplate.qrBox && currentTemplate.qrBox.enabled !== false && (pendingPdfBase64 || hasServerTemplate)) {
    const qrDiv = document.createElement('div');
    const sizePct = (currentTemplate.qrBox.sizePct || 0.14) * 100;
    qrDiv.style.cssText = `position:absolute;left:${currentTemplate.qrBox.xPct * 100}%;top:${currentTemplate.qrBox.yPct * 100}%;width:${sizePct}%;aspect-ratio:1/1;border:2px dashed #059669;background:rgba(5,150,105,0.16);display:grid;place-items:center;font-size:11px;font-weight:700;color:#065f46;border-radius:4px;`;
    qrDiv.textContent = 'QR CODE';
    pdfOverlayLayer.appendChild(qrDiv);
  }
}

f('saveTemplateBtn').addEventListener('click', async () => {
  if (!pendingPdfBase64 && !hasServerTemplate) {
    showToast('Pehle ek PDF file upload karein.');
    return;
  }
  try {
    const res = await apiFetch('/api/admin/template', {
      method: 'POST',
      body: JSON.stringify({
        fileName: currentTemplate.fileName,
        pdfBase64: pendingPdfBase64,
        fields: currentTemplate.fields,
        qrBox: currentTemplate.qrBox
      })
    });
    hasServerTemplate = true;
    pendingPdfBase64 = null;
    f('deleteTemplateBtn').style.display = 'inline-flex';
    f('templateFileStatus').textContent = `Saved: ${res.template.fileName}`;
    showToast('PDF Template saved! Ab kisi bhi row par "PDF" click karke generate karein.');
  } catch (err) {
    showToast(err.message);
  }
});

f('deleteTemplateBtn').addEventListener('click', async () => {
  if (!confirm('Kya aap saved PDF template ko delete karna chahte hain?')) return;
  try {
    await apiFetch('/api/admin/template', { method: 'DELETE' });
    hasServerTemplate = false;
    pendingPdfBase64 = null;
    openTemplateModal();
    showToast('PDF Template deleted.');
  } catch (err) {
    showToast(err.message);
  }
});

// Auto-translate English fields to Arabic
const AUTO_TRANSLATE_PAIRS = [
  ['docType', 'docTypeAr'],
  ['candidateName', 'candidateNameAr'],
  ['designation', 'designationAr'],
  ['nationality', 'nationalityAr'],
  ['gender', 'genderAr'],
  ['visaType', 'visaTypeAr'],
  ['passportType', 'passportTypeAr'],
  ['embassyStatus', 'embassyStatusAr']
];

const translateTimers = {};

async function autoTranslatePair(enId, arId) {
  const enEl = f(enId);
  const arEl = f(arId);
  if (!enEl || !arEl) return;
  if (arEl.dataset.manual === '1' && arEl.value.trim() !== '') return;
  const text = enEl.value.trim();
  if (!text) {
    if (arEl.dataset.manual !== '1') arEl.value = '';
    return;
  }
  try {
    const data = await apiFetch('/api/admin/translate', {
      method: 'POST',
      body: JSON.stringify({ text })
    });
    if (data.translated && (arEl.dataset.manual !== '1' || arEl.value.trim() === '')) {
      arEl.value = data.translated;
    }
  } catch {
    // Silent fallback if offline
  }
}

AUTO_TRANSLATE_PAIRS.forEach(([enId, arId]) => {
  const enEl = f(enId);
  const arEl = f(arId);
  if (!enEl || !arEl) return;

  arEl.addEventListener('input', () => {
    arEl.dataset.manual = arEl.value.trim() === '' ? '0' : '1';
  });

  enEl.addEventListener('input', () => {
    clearTimeout(translateTimers[enId]);
    translateTimers[enId] = setTimeout(() => autoTranslatePair(enId, arId), 450);
  });

  enEl.addEventListener('blur', () => {
    clearTimeout(translateTimers[enId]);
    autoTranslatePair(enId, arId);
  });
});

f('docStatus').addEventListener('change', () => {
  const statusArEl = f('statusAr');
  if (!statusArEl) return;
  statusArEl.value = f('docStatus').value === 'active' ? 'الوثيقة صالحة' : 'الوثيقة ملغاة';
});

if (adminPin) {
  showDashboard();
} else {
  showLogin();
}
