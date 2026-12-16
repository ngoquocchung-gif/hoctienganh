'use strict';
(function (root) {
  const Lx = (k, v) => window.AppI18n.t(k, v);
  Lx.map = (o) => window.AppI18n.lazy(o);
  const AISTUDIO = 'https://aistudio.google.com/apikey';

  const SECTIONS = Lx.map([
    {
      id: 'key', ic: '🔑', c: '#d97706', t: '@@guide.sections.lay_api_key_mien_phi', s: '@@guide.sections.bat_buoc_de_gia_su_hoat',
      blocks: [
        { dyn: 'keystatus' },
        { p: '@@guide.sections.api_key_la_mot_ma_khoa' },
        { note: '@@guide.sections.can_chuan_bi_mot_tai_khoan' },
        { acts: [['@@guide.sections.mo_trang_lay_key', 'url:' + AISTUDIO], ['@@guide.sections.chep_dia_chi', 'copy:' + AISTUDIO]] },
        {
          steps: [
            { t: '@@guide.sections.mo_trang_lay_key_2', d: '@@guide.sections.bam_nut_mo_trang_lay_key' },
            { t: '@@guide.sections.dang_nhap_google', d: '@@guide.sections.chon_tai_khoan_gmail_cua_ban' },
            { t: '@@guide.sections.dong_y_dieu_khoan_chi_lan', d: '@@guide.sections.google_hien_bang_dieu_khoan_cua' },
            { t: '@@guide.sections.tao_key', d: '@@guide.sections.bam_create_api_key_tao_khoa', mock: 'aistudio' },
            { t: '@@guide.sections.sao_chep_key', d: '@@guide.sections.key_la_mot_chuoi_dai_khoang' },
            { t: '@@guide.sections.dan_key_vao_app', d: '@@guide.sections.bam_nut_quay_lai_cua_dien' },
            { t: '@@guide.sections.xong', d: '@@guide.sections.app_tu_kiem_tra_key_voi' },
          ],
        },
        { acts: [['@@guide.sections.mo_trang_nhap_key', 'keys']] },
        { note: '@@guide.sections.khi_chua_co_key_banner' },
        { tip: '@@guide.sections.tren_dien_thoai_neu_khong_thay' },
        { h: '@@guide.sections.muon_dung_duoc_nhieu_hon_moi' },
        { p: '@@guide.sections.ban_mien_phi_gioi_han_so' },
        { tip: '@@guide.sections.nap_du_3_key_de_co' },
        { p: '@@guide.sections.luu_y_luot_mien_phi_duoc' },
        { warn: '@@guide.sections.giu_key_nhu_mat_khau_khong' },
        { note: '@@guide.sections.voi_ban_mien_phi_google_co' },
        { h: '@@guide.sections.gap_loi_voi_key' },
        {
          qa: [
            ['@@guide.sections.kiem_tra_key_bao_khong_hop', '@@guide.sections.thuong_do_sao_chep_thieu_ky'],
            ['@@guide.sections.bao_het_luot_the_loi', '@@guide.sections.ban_da_dung_het_luot_mien'],
            ['@@guide.sections.nut_create_api_key_bi_mo', '@@guide.sections.tai_khoan_dang_thuoc_truong_hoc'],
            ['@@guide.sections.khong_mo_duoc_trang_ai_studio', '@@guide.sections.kiem_tra_mang_thu_bang_chrome'],
          ],
        },
        { h: '@@guide.sections.anh_minh_hoa_cho_bai_tu' },
        { p: '@@guide.sections.anh_bai_hoc_cloudflare' },
        {
          steps: [
            { t: '@@guide.sections.mo_cloudflare', d: '@@guide.sections.dang_ky_hoac_dang_nhap_tai' },
            { t: '@@guide.sections.lay_token_va_account_id', d: '@@guide.sections.vao_muc_ai_workers_ai_use' },
            { t: '@@guide.sections.dan_vao_app', d: '@@guide.sections.tab_ca_nhan_dich_vu_ai' },
            { t: '@@guide.sections.thu_tao_anh', d: '@@guide.sections.bam_thu_tao_anh_sau_10' },
          ],
        },
      ],
    },
    {
      id: 'start', ic: '🚀', c: '#4f46e5', t: '@@guide.sections.bat_dau_trong_5_phut', s: '@@guide.sections.nhung_viec_nen_lam_ngay_lan',
      blocks: [
        {
          steps: [
            { t: '@@guide.sections.mo_app_lan_dau', d: '@@guide.sections.mo_app_chon_tieng_me_de' },
            { t: '@@guide.sections.dat_trinh_do_va_muc_tieu', d: '@@guide.sections.dat_trinh_do_o_ho_so' },
            { t: '@@guide.sections.hoc_bai_dau_tien', d: '@@guide.sections.tao_bai_hoc_dau_tien' },
            { t: '@@guide.sections.bat_dau_lo_trinh_6000_tu', d: '@@guide.sections.o_trang_chu_bam_o_tu' },
            { t: '@@guide.sections.hen_gio_hoc_moi_ngay', d: '@@guide.sections.nhac_tu_moi_bat_san' },
          ],
        },
        { acts: [['@@guide.sections.mo_ho_so_hoc', 'settings:'], ['@@guide.sections.hen_gio_hoc', 'remind:']] },
      ],
    },
    {
      id: 'home', ic: '🏠', c: '#7c3aed', t: '@@guide.sections.app_co_gi_5_khu_vuc', s: '@@guide.sections.ban_do_nhanh_cua_app',
      blocks: [
        { p: '@@guide.sections.thanh_duoi_vuot_ngang' },
        {
          list: [
            '@@guide.sections.trang_chu_loi_chao',
            '@@guide.sections.hoc_tap_2_trang',
            '@@guide.sections.gia_su_ai_noi_chuyen_voi',
            '@@guide.sections.tien_do_tong_quan_chuoi_ngay',
            '@@guide.sections.ca_nhan_thanh_chuyen_nhanh_toi',
          ],
        },
      ],
    },
    {
      id: 'lesson', ic: '📖', c: '#2563eb', t: '@@guide.sections.cach_hoc_tren_man_bai_hoc', s: '@@guide.sections.tra_loi_nghe_noi_xem_lai',
      blocks: [
        { p: '@@guide.sections.moi_khi_ban_chon_mot_muc' },
        {
          list: [
            '@@guide.sections.trac_nghiem_cham_thang_vao_the',
            '@@guide.sections.nut_to_co_mau_la_buoc',
            '@@guide.sections.tra_loi_bang_chu_khi_gia',
            '@@guide.sections.tra_loi_bang_giong_noi_giu',
            '@@guide.sections.nghe_bam_tren_trinh_phat_cham',
            '@@guide.sections.phan_truoc_cac_buoc_da_lam',
            '@@guide.sections.khi_co_loi_the_chua_lam',
            '@@guide.sections.ban_cung_co_the_go_lenh',
          ],
        },
        { tip: '@@guide.sections.bai_luyen_noi_duoc_cham_bang' },
      ],
    },
    {
      id: 'today', ic: '📚', c: '#ea580c', t: '@@guide.sections.bai_hoc_ai', s: '@@guide.sections.bai_co_san_bai_cua_ban',
      blocks: [
        { p: '@@guide.sections.tab_hoc_tap_bai_hoc_ai' },
        {
          list: [
            '@@guide.sections.bai_cua_toi_cac_bai_ban',
            '@@guide.sections.tao_bai_go_chu_de_muon',
            '@@guide.sections.bai_cong_dong',
          ],
        },
        { p: '@@guide.sections.moi_bai_duoc_chia_thanh_lo' },
        { p: '@@guide.sections.cach_hoc_vuot_ngang' },
        { tip: '@@guide.sections.bai_tao_moi_dung_luot_ai' },
        { acts: [['@@guide.sections.mo_bai_hoc_ai', 'webapp:/webapp/hoc-homnay?tab=mine'], ['@@guide.sections.tao_bai_moi', 'webapp:/webapp/hoc-homnay?tab=create']] },
      ],
    },
    {
      id: 'v6', ic: '🗺️', c: '#7c3aed', t: '@@guide.sections.lo_trinh_6000_tu_vung', s: '@@guide.sections.300_ngay_30_chu_de_trinh',
      blocks: [
        { p: '@@guide.sections.o_trang_chu_bam_o_tu_2' },
        {
          steps: [
            { t: '@@guide.sections.hom_nay', d: '@@guide.sections.vong_tron_cho_biet_so_tu' },
            { t: '@@guide.sections.hoc_mot_tu_moi', d: '@@guide.sections.man_hien_du_tu_phien_am' },
            { t: '@@guide.sections.on_mot_tu_cu', d: '@@guide.sections.chi_hien_tu_tieng_anh_tu' },
            { t: '@@guide.sections.app_tu_hen_lan_on', d: '@@guide.sections.ban_cham_cang_de_lan_on' },
          ],
        },
        {
          list: [
            '@@guide.sections.chu_de_30_chu_de_moi',
            '@@guide.sections.mindmap_ban_do_tu_duy_cua',
            '@@guide.sections.luyen_tap_cong_cu_chia_theo',
            '@@guide.sections.tien_do_thong_ke_bao_cao',
            '@@guide.sections.nut_o_tren_de_tim_tu',
          ],
        },
        { acts: [['@@guide.sections.mo_hoc_6000_tu', 'webapp:/webapp/tu6000/']] },
      ],
    },
    {
      id: 'skills', ic: '🎯', c: '#0d9488', t: '@@guide.sections.luyen_ky_nang', s: '@@guide.sections.ngu_phap_nghe_noi_viet_kiem',
      blocks: [
        {
          list: [
            '@@guide.sections.tu_vung_o_tu_vung_o',
            '@@guide.sections.ngu_phap_chon_nhom_co_ban',
            '@@guide.sections.luyen_nghe_trang_rieng_chon_trinh',
            '@@guide.sections.luyen_noi_trang_rieng_3_buoc',
            '@@guide.sections.luyen_viet_trang_rieng_chon_dang',
            '@@guide.sections.kiem_tra_trang_rieng_chon_so',
            '@@guide.sections.nut_back_trong_cac_trang_ky',
          ],
        },
      ],
    },
    {
      id: 'career', ic: '💼', c: '#0369a1', t: '@@ce.title', s: '@@guide.sections.chuyen_nganh_tom_tat',
      blocks: [
        { p: '@@guide.sections.chuyen_nganh_gioi_thieu' },
        {
          steps: [
            { t: '@@guide.sections.cn_ho_so', d: '@@guide.sections.cn_ho_so_mo_ta' },
            { t: '@@guide.sections.cn_kiem_tra', d: '@@guide.sections.cn_kiem_tra_mo_ta' },
            { t: '@@guide.sections.cn_hoc_bai', d: '@@guide.sections.cn_hoc_bai_mo_ta' },
          ],
        },
        { note: '@@guide.sections.chuyen_nganh_luu_y' },
        { acts: [['@@guide.sections.mo_chuyen_nganh', 'webapp:/webapp/career-english']] },
      ],
    },
    {
      id: 'ai', ic: '👩‍🏫', c: '#db2777', t: '@@guide.sections.giao_vien_ai_va_hoi_thoai', s: '@@guide.sections.noi_chuyen_truc_tiep_bang_giong',
      blocks: [
        {
          list: [
            '@@guide.sections.gap_giao_vien_phong_hoc_cua',
            '@@guide.sections.chon_giao_vien_giong_doc_co',
            '@@guide.sections.hoi_thoai_live_tro_chuyen_tu',
            '@@guide.sections.phien_dich_khong_gioi_han',
            '@@guide.sections.luyen_thi_ielts_sat_tab_gia',
            '@@guide.sections.dong_vai_hoi_gia_su_va',
            '@@guide.sections.tao_bai_hoc_bang_ai_tab',
          ],
        },
        { tip: '@@guide.sections.lan_dau_dung_cho_phep_quyen' },
        { note: '@@guide.sections.hoi_thoai_bang_giong_noi_ton' },
      ],
    },
    {
      id: 'pro', ic: '👑', c: '#b7791f', t: '@@guide.sections.goi_pro', s: '@@guide.sections.pro_tom_tat',
      blocks: [
        {
          list: [
            '@@guide.sections.pro_ban_mien_phi',
            '@@guide.sections.pro_ban_tra_phi',
          ],
        },
        { p: '@@guide.sections.pro_hai_goi' },
        { h: '@@guide.sections.pro_cach_mua' },
        {
          steps: [
            { t: '@@guide.sections.pro_mo_trang', d: '@@guide.sections.pro_mo_trang_mo_ta' },
            { t: '@@guide.sections.pro_chon_goi', d: '@@guide.sections.pro_chon_goi_mo_ta' },
            { t: '@@guide.sections.pro_thanh_toan', d: '@@guide.sections.pro_thanh_toan_mo_ta' },
          ],
        },
        { note: '@@guide.sections.pro_khong_thay_cho_api_key' },
        { acts: [['@@guide.sections.mo_trang_pro', 'pro:']] },
      ],
    },
    {
      id: 'progress', ic: '📊', c: '#16a34a', t: '@@guide.sections.tien_do_va_ho_so_hoc', s: '@@guide.sections.xem_minh_tien_bo_den_dau',
      blocks: [
        {
          list: [
            '@@guide.sections.tab_tien_do_tong_quan_diem',
            '@@guide.sections.bao_cao_tuan_chi_tiet_trong',
            '@@guide.sections.ho_so_hoc_vien_muc',
            '@@guide.sections.ngon_ngu_o_giao_dien',
            '@@guide.sections.tu_hom_nay_trang_chu_tu',
          ],
        },
      ],
    },
    {
      id: 'remind', ic: '⏰', c: '#ca8a04', t: '@@guide.sections.nhac_hoc_moi_ngay', s: '@@guide.sections.thong_bao_dung_gio_ke_ca',
      blocks: [
        { note: '@@guide.sections.nhac_bat_san_luu_y' },
        {
          steps: [
            { t: '@@guide.sections.mo_lich', d: '@@guide.sections.tab_ca_nhan_hoc_tap_nhac_2' },
            { t: '@@guide.sections.chon_gio', d: '@@guide.sections.trong_bang_hien_len_bam_mot' },
            { t: '@@guide.sections.chon_so_tu', d: '@@guide.sections.so_tu_moi_lan_theo_tu' },
          ],
        },
        { tip: '@@guide.sections.khong_thay_thong_bao_vao_cai' },
      ],
    },
    {
      id: 'backup', ic: '💾', c: '#475569', t: '@@guide.sections.sao_luu_va_chuyen_sang_may', s: '@@guide.sections.dung_de_mat_tien_do',
      blocks: [
        { warn: '@@guide.sections.sao_luu_luu_y' },
        {
          steps: [
            { t: '@@guide.sections.sao_luu', d: '@@guide.sections.tab_ca_nhan_xuat_ban_sao' },
            { t: '@@guide.sections.khoi_phuc_tren_may_moi', d: '@@guide.sections.cai_app_tab_ca_nhan_khoi' },
            { t: '@@guide.sections.nhap_lai_key', d: '@@guide.sections.sao_luu_nhap_key' },
          ],
        },
      ],
    },
    {
      id: 'ads', ic: '📣', c: '#64748b', t: '@@guide.sections.quang_cao', s: '@@guide.sections.vi_sao_co_quang_cao_video',
      blocks: [
        {
          list: [
            '@@guide.sections.quang_cao_banner',
            '@@guide.sections.quang_cao_toan_man',
            '@@guide.sections.khong_co_quang_cao_khi_ban',
            '@@guide.sections.xem_video_nhan_buoi',
          ],
        },
      ],
    },
    {
      id: 'privacy', ic: '🔒', c: '#334155', t: '@@guide.sections.du_lieu_va_quyen_rieng_tu', s: '@@guide.sections.app_luu_gi_gui_di_dau',
      blocks: [
        {
          list: [
            '@@guide.sections.du_lieu_tren_may',
            '@@guide.sections.noi_dung_can_ai_xu_ly',
            '@@guide.sections.du_lieu_cong_dong',
            '@@guide.sections.du_lieu_thanh_toan',
            '@@guide.sections.quang_cao_do_google_admob_cung',
            '@@guide.sections.quyen_app_xin_micro_luyen_noi',
          ],
        },
      ],
    },
    {
      id: 'faq', ic: '🛠️', c: '#b91c1c', t: '@@guide.sections.khac_phuc_su_co', s: '@@guide.sections.cau_hoi_thuong_gap',
      blocks: [
        {
          qa: [
            ['@@guide.sections.app_dung_lau_o_man_dang', '@@guide.sections.lan_dau_can_10_40_giay'],
            ['@@guide.sections.bam_vao_bai_ma_khong_ra', '@@guide.sections.doc_dong_ly_do_tren_the'],
            ['@@guide.sections.khong_ghi_am_duoc', '@@guide.sections.cap_quyen_micro_cai_dat_dien'],
            ['@@guide.sections.khong_nghe_thay_tieng_doc', '@@guide.sections.tang_am_luong_phuong_tien_tat'],
            ['@@guide.sections.go_tieng_viet_nhung_chu_khong', '@@guide.sections.cap_nhat_app_len_ban_moi'],
            ['@@guide.sections.go_tra_loi_ma_gia_su', '@@guide.sections.o_mot_so_buoc_gia_su'],
            ['@@guide.sections.doi_dien_thoai_co_mat_tien', '@@guide.sections.co_neu_chua_sao_luu_xem'],
            ['@@guide.sections.pro_chua_mo_khoa', '@@guide.sections.pro_chua_mo_khoa_tra_loi'],
          ],
        },
        { acts: [['@@guide.sections.danh_sach_lenh_cua_gia_su', 'cmd:/help']] },
      ],
    },
  ]);

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const inline = (s) => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\[\[(.+?)\]\]/g, '<span class="ui">$1</span>')
    .replace(/`(.+?)`/g, '<code>$1</code>');

  const MOCKS = {
    get aistudio() {
      return `<div class="gmock" aria-hidden="true"><div class="gm-bar"><span>☰</span><b>API Keys</b><span class="gm-btn">Create API key</span></div>
      <div class="gm-row"><div><b>Gemini API Key</b><small>Default Gemini Project</small></div><code>AQ.Ab8R••••••3xQ</code><span class="gm-copy">⧉</span></div>
      <div class="gm-cap">${Lx('guide.mocks.minh_hoa_don_gian_giao_dien')}</div></div>`;
    },
  };

  function block(b, ctx) {
    if (b.p) return `<p class="gp">${inline(b.p)}</p>`;
    if (b.h) return `<h4 class="gh">${inline(b.h)}</h4>`;
    if (b.tip) return `<div class="gbox tip"><span>💡</span><div>${inline(b.tip)}</div></div>`;
    if (b.warn) return `<div class="gbox warn"><span>⚠️</span><div>${inline(b.warn)}</div></div>`;
    if (b.note) return `<div class="gbox note"><span>ℹ️</span><div>${inline(b.note)}</div></div>`;
    if (b.list) return `<ul class="glist">${b.list.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`;
    if (b.steps) return `<ol class="gsteps">${b.steps.map((st, i) => `<li><span class="gn">${i + 1}</span><div><b>${inline(st.t)}</b><p>${inline(st.d)}</p>${st.mock ? MOCKS[st.mock] || '' : ''}</div></li>`).join('')}</ol>`;
    if (b.qa) return `<div class="gqa">${b.qa.map(([q, a]) => `<details><summary>${inline(q)}</summary><p>${inline(a)}</p></details>`).join('')}</div>`;
    if (b.acts) return `<div class="gacts">${b.acts.map(([l, a], i) => `<button class="gbtn${i === 0 ? ' pri' : ''}" data-act="${esc(a)}">${esc(l)}</button>`).join('')}</div>`;
    if (b.dyn === 'keystatus') {
      const n = ctx && ctx.keyCount ? ctx.keyCount() : 0;
      return n ? `<div class="gstat ok">${Lx('guide.block.ban_dang_co_key_tren_may', { n: n })}</div>` : Lx('guide.block.ban_chua_nhap_key_nao_lam');
    }
    return '';
  }

  function render(el, ctx = {}) {
    const open = ctx.open || ((ctx.keyCount && ctx.keyCount() === 0) ? 'key' : null);
    el.innerHTML = `<div class="ghero"><div class="ghi">📘</div><div><h2>${Lx('guide.render.huong_dan_su_dung')}</h2><p>${Lx('guide.render.english_ai_tutor_gia_su_tieng')}</p></div></div>
      <div class="gchips">${SECTIONS.map((s) => `<button data-go="${s.id}">${s.ic} ${esc(s.t.split(' (')[0])}</button>`).join('')}</div>
      ${SECTIONS.map((s) => `<details class="gsec" id="g-${s.id}" style="--gc:${s.c}"${s.id === open ? ' open' : ''}>
        <summary><span class="gi">${s.ic}</span><span class="gt"><b>${esc(s.t)}</b><small>${esc(s.s)}</small></span><span class="gx">⌄</span></summary>
        <div class="gbody">${s.blocks.map((b) => block(b, ctx)).join('')}</div></details>`).join('')}
      <p class="gfoot">${Lx('guide.render.can_ho_tro_them_chup_man')}</p>`;
    el.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => go(el, b.dataset.go); });
    el.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => ctx.act && ctx.act(b.dataset.act, b); });
    if (open && ctx.scroll !== false) setTimeout(() => go(el, open), 60);
  }

  function go(el, id) {
    const d = el.querySelector('#g-' + id); if (!d) return;
    d.open = true;
    const sc = el.closest('.view') || el.parentElement;
    sc.scrollTo({ top: Math.max(0, d.offsetTop - 8), behavior: 'smooth' });
  }

  const md = (s) => String(s).replace(/\[\[(.+?)\]\]/g, '**$1**');
  function toMarkdown() {
    const out = [Lx('guide.to_markdown.huong_dan_su_dung_english_ai'), '', Lx('guide.to_markdown.english_ai_tutor_gia_su_tieng'), ''];
    out.push(Lx('guide.to_markdown.muc_luc'), '', ...SECTIONS.map((s, i) => `${i + 1}. [${s.ic} ${s.t}](#${i + 1}-${s.id})`), '');
    SECTIONS.forEach((s, i) => {
      out.push(`<a id="${i + 1}-${s.id}"></a>`, `## ${i + 1}. ${s.ic} ${s.t}`, '', `_${s.s}_`, '');
      for (const b of s.blocks) {
        if (b.p) out.push(md(b.p), '');
        else if (b.h) out.push(`### ${md(b.h)}`, '');
        else if (b.tip) out.push(`> 💡 ${md(b.tip)}`, '');
        else if (b.warn) out.push(`> ⚠️ ${md(b.warn)}`, '');
        else if (b.note) out.push(`> ℹ️ ${md(b.note)}`, '');
        else if (b.list) out.push(...b.list.map((x) => `- ${md(x)}`), '');
        else if (b.steps) out.push(...b.steps.map((st, k) => `${k + 1}. **${md(st.t)}** – ${md(st.d)}`), '');
        else if (b.qa) out.push(...b.qa.map(([q, a]) => `- **${md(q)}**  \n  ${md(a)}`), '');
        else if (b.acts) { const links = b.acts.filter(([, a]) => a.startsWith('url:')).map(([l, a]) => `[${l}](${a.slice(4)})`); if (links.length) out.push(links.join(' · '), ''); }
      }
    });
    return out.join('\n');
  }

  const Guide = { SECTIONS, AISTUDIO, render, go, toMarkdown };
  if (typeof module !== 'undefined' && module.exports) module.exports = Guide;
  else root.Guide = Guide;
})(typeof window !== 'undefined' ? window : globalThis);
