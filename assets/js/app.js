import { callApi, getAuthToken, setAuthToken } from './api.js';

const state = {
  portal: 'parent',
  view: 'parent-home',
  user: null,
  catalog: { ageGroups: [], skills: [] },
  children: [],
  visits: [],
  followUps: [],
  dashboard: null,
  selectedChild: null,
  screeningAnswers: {},
  deferredPrompt: null
};

const AGE_GROUPS_FALLBACK = [
  ['AG01','0-1','แรกเกิด–1 เดือน',false],['AG02','1-2','1–2 เดือน',false],['AG03','3-4','3–4 เดือน',false],
  ['AG04','5-6','5–6 เดือน',false],['AG05','7-8','7–8 เดือน',false],['AG06','9','9 เดือน',true],
  ['AG07','10-12','10–12 เดือน',false],['AG08','13-15','13–15 เดือน',false],['AG09','16-17','16–17 เดือน',false],
  ['AG10','18','18 เดือน',true],['AG11','19-24','19–24 เดือน',false],['AG12','25-29','25–29 เดือน',false],
  ['AG13','30','30 เดือน',true],['AG14','31-36','31–36 เดือน',false],['AG15','37-41','37–41 เดือน',false],
  ['AG16','42','42 เดือน',true],['AG17','43-48','43–48 เดือน',false],['AG18','49-54','49–54 เดือน',false],
  ['AG19','55-59','55–59 เดือน',false],['AG20','60','60 เดือน',true],['AG21','61-66','61–66 เดือน',false],
  ['AG22','67-72','67–72 เดือน',false],['AG23','73-78','73–78 เดือน',false]
];

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.getElementById('toastContainer').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function formatThaiDateBE(isoDate) {
  if (!isoDate) return '-';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('th-TH-u-ca-buddhist', { year: 'numeric', month: 'short', day: 'numeric' });
}

function calcAgeYMD(birthDateStr) {
  const b = new Date(birthDateStr);
  const now = new Date();
  let y = now.getFullYear() - b.getFullYear();
  let m = now.getMonth() - b.getMonth();
  let d = now.getDate() - b.getDate();
  if (d < 0) { m--; d += new Date(now.getFullYear(), now.getMonth(), 0).getDate(); }
  if (m < 0) { y--; m += 12; }
  return { years: y, months: m, days: d, totalMonths: y * 12 + m };
}

function recommendGroupId(totalMonths) {
  const ranges = [
    [1,'AG01'],[2,'AG02'],[4,'AG03'],[6,'AG04'],[8,'AG05'],[9,'AG06'],[12,'AG07'],[15,'AG08'],
    [17,'AG09'],[18,'AG10'],[24,'AG11'],[29,'AG12'],[30,'AG13'],[36,'AG14'],[41,'AG15'],[42,'AG16'],
    [48,'AG17'],[54,'AG18'],[59,'AG19'],[60,'AG20'],[66,'AG21'],[72,'AG22']
  ];
  for (const [maxM, id] of ranges) if (totalMonths <= maxM) return id;
  return 'AG23';
}

function evaluateClient(skills, answers) {
  let hasFail = false, hasNotAssessed = false;
  skills.forEach(s => {
    const r = answers[s.SkillID] || 'NotAssessed';
    if (r === 'Fail') hasFail = true;
    if (r === 'NotAssessed') hasNotAssessed = true;
  });
  if (hasFail) return { code: 'SuspectedDelay', label: 'สงสัยล่าช้า / ควรปรึกษาเจ้าหน้าที่', badge: 'badge-danger' };
  if (hasNotAssessed) return { code: 'Incomplete', label: 'ประเมินยังไม่ครบทุกข้อ', badge: 'badge-warn' };
  return { code: 'Pass', label: 'ผ่านเกณฑ์ตามช่วงอายุที่ทดลอง', badge: 'badge-pass' };
}

function renderParentPortal() {
  const groups = state.catalog.ageGroups.length
    ? state.catalog.ageGroups
    : AGE_GROUPS_FALLBACK.map(([id, m, label, main]) => ({ AgeGroupID: id, AgeGroupMonths: m, AgeGroupLabel: label, StaffScreeningMain: main }));

  document.getElementById('pageTitle').textContent = 'Parent Portal — ทดลองเฝ้าระวังพัฒนาการ';
  document.getElementById('breadcrumb').textContent = 'หน้าหลัก / ผู้ปกครอง';
  document.getElementById('appContent').innerHTML = `
    <div class="disclaimer">
      <strong>ข้อควรทราบ:</strong> หน้านี้เป็นการเฝ้าระวังพัฒนาการเบื้องต้นที่บ้าน <strong>ไม่ใช่การวินิจฉัยทางการแพทย์</strong> และระบบจะไม่บันทึกข้อมูลส่วนบุคคลของเด็กหรือผลการทดลองลงฐานข้อมูล
    </div>
    <div class="card">
      <h3>1. คำนวณอายุและเลือกช่วงอายุ DSPM</h3>
      <div class="grid-2">
        <label>วันเดือนปีเกิดของเด็ก <input id="parentBirthDate" type="date" /></label>
        <div>
          <div class="kpi-label">อายุปัจจุบัน / ช่วงอายุที่แนะนำ</div>
          <div id="parentAgeSummary" style="font-weight:700;margin-top:6px;">กรุณาเลือกวันเกิด</div>
        </div>
      </div>
      <label style="margin-top:12px;">เลือกช่วงอายุ DSPM เพื่อทดลองประเมิน
        <select id="parentAgeGroupSelect">
          ${groups.map(g => `<option value="${g.AgeGroupID}">${g.AgeGroupLabel} ${g.StaffScreeningMain ? '(ช่วงคัดกรองหลัก)' : ''}</option>`).join('')}
        </select>
      </label>
    </div>
    <div id="parentSkillList" class="card"></div>
  `;

  const birthInput = document.getElementById('parentBirthDate');
  const selectEl = document.getElementById('parentAgeGroupSelect');

  const refreshSkills = () => {
    const agId = selectEl.value;
    const skills = state.catalog.skills.filter(s => s.AgeGroupID === agId);
    const ev = evaluateClient(skills, state.screeningAnswers);
    document.getElementById('parentSkillList').innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        <h3 style="margin:0;">2. รายการทักษะ (${skills.length} ข้อ)</h3>
        <span class="badge ${ev.badge}">${ev.label}</span>
      </div>
      ${skills.length ? skills.map(s => `
        <div style="border-top:1px solid var(--border);padding:12px 0;">
          <div style="font-weight:700;">${s.SkillID} — ${s.SkillName} <span class="badge badge-pass">${s.DomainCode}</span></div>
          <div style="font-size:13px;color:var(--muted);margin-top:4px;">วิธีทดลอง: ${s.AssessmentMethod || '-'}</div>
          <div style="font-size:13px;color:var(--muted);">อุปกรณ์: ${s.Equipment || 'ไม่ต้องใช้อุปกรณ์'} | แนวทางส่งเสริม: ${s.TrainingMethod || '-'}</div>
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
            ${['Pass','Fail','NotAssessed'].map(st => {
              const label = st === 'Pass' ? 'ทำได้' : st === 'Fail' ? 'ยังทำไม่ได้' : 'ยังไม่ได้ทดลอง';
              const active = (state.screeningAnswers[s.SkillID] || 'NotAssessed') === st;
              return `<button class="btn btn-sm ${active ? 'btn-primary' : 'btn-outline'}" data-skill="${s.SkillID}" data-val="${st}">${label}</button>`;
            }).join('')}
          </div>
        </div>
      `).join('') : '<p style="color:var(--muted);">ยังไม่มีข้อมูลทักษะในช่วงอายุนี้ใน Catalog (เชื่อมต่อ API เพื่อดึง DSPM_Skills)</p>'}
    `;

    document.querySelectorAll('#parentSkillList [data-skill]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.screeningAnswers[btn.dataset.skill] = btn.dataset.val;
        refreshSkills();
      });
    });
  };

  birthInput.addEventListener('change', () => {
    if (!birthInput.value) return;
    const age = calcAgeYMD(birthInput.value);
    const rec = recommendGroupId(age.totalMonths);
    selectEl.value = rec;
    document.getElementById('parentAgeSummary').textContent =
      `เกิด ${formatThaiDateBE(birthInput.value)} | อายุ ${age.years} ปี ${age.months} เดือน ${age.days} วัน | แนะนำ: ${rec}`;
    refreshSkills();
  });

  selectEl.addEventListener('change', refreshSkills);
  refreshSkills();
}

async function renderStaffView() {
  const content = document.getElementById('appContent');
  document.getElementById('pageTitle').textContent = `Staff Portal — ${state.view}`;
  document.getElementById('breadcrumb').textContent = `เจ้าหน้าที่ / ${state.view}`;

  if (state.view === 'dashboard') {
    const res = await callApi('dashboard.summary');
    const d = (res && res.data) || { totalChildren: 0, totalVisits: 0, screenedChildren: 0, passVisits: 0, suspectedDelayVisits: 0, activeFollowUps: 0 };
    content.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">เด็กทั้งหมด (ไม่ซ้ำ)</div><div class="kpi-value">${d.totalChildren}</div></div>
        <div class="kpi-card"><div class="kpi-label">Visit ทั้งหมด</div><div class="kpi-value">${d.totalVisits}</div></div>
        <div class="kpi-card"><div class="kpi-label">เด็กที่ได้รับการคัดกรอง</div><div class="kpi-value">${d.screenedChildren}</div></div>
        <div class="kpi-card"><div class="kpi-label">ผลผ่าน (Visit)</div><div class="kpi-value">${d.passVisits}</div></div>
        <div class="kpi-card"><div class="kpi-label">สงสัยล่าช้า (Visit)</div><div class="kpi-value">${d.suspectedDelayVisits}</div></div>
        <div class="kpi-card"><div class="kpi-label">กำลังติดตาม</div><div class="kpi-value">${d.activeFollowUps}</div></div>
      </div>
      <div class="card"><canvas id="domainChart" height="90"></canvas></div>
    `;
    const dom = d.byDomain || { GM: 0, FM: 0, RL: 0, EL: 0, PS: 0 };
    new Chart(document.getElementById('domainChart'), {
      type: 'bar',
      data: {
        labels: ['GM', 'FM', 'RL', 'EL', 'PS'],
        datasets: [{ label: 'จำนวนข้อที่ไม่ผ่านแยกตามด้าน', data: [dom.GM, dom.FM, dom.RL, dom.EL, dom.PS] }]
      }
    });
    return;
  }

  if (state.view === 'children') {
    const res = await callApi('children.list');
    const rows = (res && res.data) || [];
    content.innerHTML = `
      <div class="card">
        <h3>ลงทะเบียนเด็กใหม่</h3>
        <form id="childForm" class="grid-2">
          <label>CID (13 หลัก) <input name="cid" maxlength="13" required /></label>
          <label>เพศ <select name="gender"><option value="M">ชาย</option><option value="F">หญิง</option></select></label>
          <label>ชื่อ <input name="firstName" required /></label>
          <label>นามสกุล <input name="lastName" required /></label>
          <label>วันเกิด <input type="date" name="birthDate" required /></label>
          <label>ผู้ปกครอง <input name="parentName" /></label>
          <label>เบอร์โทร <input name="parentPhone" /></label>
          <label>ที่อยู่ <input name="address" /></label>
          <button class="btn btn-primary" type="submit">บันทึกทะเบียนเด็ก</button>
        </form>
      </div>
      <div class="card table-wrap">
        <h3>ทะเบียนเด็ก (${rows.length})</h3>
        <table>
          <thead><tr><th>CID (Masked)</th><th>ชื่อ-นามสกุล</th><th>อายุ</th><th>ช่วง DSPM แนะนำ</th></tr></thead>
          <tbody>
            ${rows.map(r => `<tr>
              <td>${r.MaskedCID}</td>
              <td>${r.FirstName} ${r.LastName}</td>
              <td>${r.Age.years} ปี ${r.Age.months} ด.</td>
              <td>${r.RecommendedAgeGroup}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
    document.getElementById('childForm').addEventListener('submit', async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const out = await callApi('children.create', Object.fromEntries(fd.entries()));
      toast(out.message || 'เสร็จสิ้น');
      if (out.ok) renderStaffView();
    });
    return;
  }

  content.innerHTML = `<div class="card"><h3>โมดูล ${state.view}</h3><p style="color:var(--muted);">พร้อมเชื่อมต่อ API กับ Backend ชุดที่ 1</p></div>`;
}

async function initAuthAndCatalog() {
  try {
    const cat = await callApi('public.getDSPMCatalog');
    if (cat && cat.ok && cat.data) state.catalog = cat.data;
  } catch (e) {}

  if (getAuthToken()) {
    const me = await callApi('auth.me');
    if (me && me.ok && me.user) {
      state.user = me.user;
      document.getElementById('staffSessionBox').classList.remove('hidden');
      document.getElementById('staffNameLabel').textContent = me.user.fullName;
      document.getElementById('staffRoleLabel').textContent = me.user.role;
      if (me.user.role === 'Admin') document.getElementById('adminNavGroup').classList.remove('hidden');
    } else {
      setAuthToken('');
    }
  }
}

function bindEvents() {
  const updateOnline = () => {
    const online = navigator.onLine;
    document.getElementById('onlineStatusBadge').textContent = online ? 'Online' : 'Offline';
    document.getElementById('onlineStatusBadge').className = `status-pill ${online ? 'online' : 'offline'}`;
    document.getElementById('offlineBanner').classList.toggle('hidden', online);
  };
  window.addEventListener('online', updateOnline);
  window.addEventListener('offline', updateOnline);
  updateOnline();

  document.getElementById('btnToggleSidebar').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  document.getElementById('btnParentPortal').addEventListener('click', () => {
    state.portal = 'parent';
    document.getElementById('btnParentPortal').classList.add('active');
    document.getElementById('btnStaffPortal').classList.remove('active');
    document.getElementById('navParent').classList.remove('hidden');
    document.getElementById('navStaff').classList.add('hidden');
    renderParentPortal();
  });

  document.getElementById('btnStaffPortal').addEventListener('click', () => {
    if (!state.user) {
      document.getElementById('authModal').classList.remove('hidden');
      return;
    }
    state.portal = 'staff';
    document.getElementById('btnStaffPortal').classList.add('active');
    document.getElementById('btnParentPortal').classList.remove('active');
    document.getElementById('navStaff').classList.remove('hidden');
    document.getElementById('navParent').classList.add('hidden');
    renderStaffView();
  });

  document.querySelectorAll('#navStaff .nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#navStaff .nav-item').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.view = btn.dataset.view;
      renderStaffView();
    });
  });

  document.getElementById('btnCloseAuthModal').addEventListener('click', () => {
    document.getElementById('authModal').classList.add('hidden');
  });
  document.getElementById('tabLogin').addEventListener('click', () => {
    document.getElementById('tabLogin').classList.add('active');
    document.getElementById('tabRegister').classList.remove('active');
    document.getElementById('loginForm').classList.remove('hidden');
    document.getElementById('registerForm').classList.add('hidden');
  });
  document.getElementById('tabRegister').addEventListener('click', () => {
    document.getElementById('tabRegister').classList.add('active');
    document.getElementById('tabLogin').classList.remove('active');
    document.getElementById('registerForm').classList.remove('hidden');
    document.getElementById('loginForm').classList.add('hidden');
  });

  document.getElementById('loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    const out = await callApi('auth.login', data);
    toast(out.message || (out.ok ? 'เข้าสู่ระบบสำเร็จ' : 'เข้าสู่ระบบไม่สำเร็จ'));
    if (out.ok) {
      setAuthToken(out.token);
      state.user = out.user;
      document.getElementById('authModal').classList.add('hidden');
      document.getElementById('staffSessionBox').classList.remove('hidden');
      document.getElementById('staffNameLabel').textContent = out.user.fullName;
      document.getElementById('staffRoleLabel').textContent = out.user.role;
      if (out.user.role === 'Admin') document.getElementById('adminNavGroup').classList.remove('hidden');
      document.getElementById('btnStaffPortal').click();
    }
  });

  document.getElementById('registerForm').addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    const out = await callApi('auth.register', data);
    toast(out.message || 'ส่งคำขอแล้ว');
    if (out.ok) document.getElementById('tabLogin').click();
  });

  document.getElementById('btnLogout').addEventListener('click', async () => {
    await callApi('auth.logout');
    setAuthToken('');
    state.user = null;
    document.getElementById('staffSessionBox').classList.add('hidden');
    document.getElementById('adminNavGroup').classList.add('hidden');
    document.getElementById('btnParentPortal').click();
    toast('ออกจากระบบแล้ว');
  });

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    state.deferredPrompt = e;
    document.getElementById('btnInstallPwa').classList.remove('hidden');
  });
  document.getElementById('btnInstallPwa').addEventListener('click', async () => {
    if (!state.deferredPrompt) return;
    state.deferredPrompt.prompt();
    await state.deferredPrompt.userChoice;
    state.deferredPrompt = null;
  });
}

(async function boot() {
  lucide.createIcons();
  bindEvents();
  await initAuthAndCatalog();
  renderParentPortal();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {});
  }
})();
