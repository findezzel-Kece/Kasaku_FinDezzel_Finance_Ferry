/* ===== PENGATURAN (mudah diubah) ===== */
const KAS_DEFAULT = 10000;          // iuran kas per bulan (asumsi, ubah sesuai kelas)
const OPENING_BALANCE = 0;         // saldo awal sebelum transaksi (0 = mulai dari nol)
const KEY = "kasaku-data-v2";         // nama penyimpanan di localStorage
const NAV_ADMIN = [["home", "⌂", "Home"], ["trans", "↕", "Transaksi"], ["siswa", "♙", "Siswa"], ["laporan", "▥", "Laporan"], ["profil", "●", "Profil"]];
const NAV_SISWA = [["home", "⌂", "Home"], ["trans", "↕", "Riwayat"], ["profil", "●", "Profil"]];

/* ===== FUNGSI BANTU ===== */
const $app = document.getElementById("app");
const rp = n => "Rp " + Number(n).toLocaleString("id-ID");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const monthKey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1);
const NOW = new Date();
const MONTH = monthKey(NOW);
const MONTH_NAME = NOW.toLocaleString("id-ID", { month: "long" });
const ago = (days, h, m) => { const d = new Date(); d.setDate(d.getDate() - days); d.setHours(h, m, 0, 0); return d.toISOString(); };
const hhmm = iso => { const d = new Date(iso); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };
const dayLabel = iso => {
  const d = new Date(iso), diff = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 864e5);
  const dm = pad(d.getDate()) + " " + d.toLocaleString("id-ID", { month: "short" });
  return diff === 0 ? "Hari ini" : diff === 1 ? "Kemarin" : dm;
};

const groupLabel = iso => {   // contoh: "HARI INI • 04 NOVEMBER"
  const d = new Date(iso), diff = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 864e5);
  const lead = diff === 0 ? "Hari ini" : diff === 1 ? "Kemarin" : d.toLocaleString("id-ID", { weekday: "long" });
  return (lead + " • " + pad(d.getDate()) + " " + d.toLocaleString("id-ID", { month: "long" })).toUpperCase();
};
const jt = n => (n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 2 }) + " jt";   // 2400000 -> "2,4 jt"

/* ===== DATA (disimpan di localStorage, tanpa password) ===== */
function defaultData() {
  return { users: [], session: null, qris: null, pay: {}, tx: [], notifs: [] };   // aplikasi mulai kosong, tanpa data contoh
}
let data;
try { data = JSON.parse(localStorage.getItem(KEY)) || defaultData(); } catch (e) { data = defaultData(); }
function migrate() {
  const d = data; d.settings = Object.assign({ school: "Nama Sekolah", year: (NOW.getMonth() >= 6 ? NOW.getFullYear() + " / " + (NOW.getFullYear() + 1) : (NOW.getFullYear() - 1) + " / " + NOW.getFullYear()), kas: KAS_DEFAULT, notif: true, pin: "", theme: "Terang" }, d.settings || {});
  d.cats = d.cats || { in: ["Iuran siswa", "Kas rutin", "Donasi", "Sponsor", "Lainnya"], out: ["Operasional sekolah", "ATK", "Konsumsi", "Kegiatan", "Lainnya"] }; d.log = d.log || [];
  if (!d.pv) { d.pv = 1; d.session = null; d.users.forEach(u => { if (!u.pass) u.acct = false; }); }   // akun lama tanpa sandi: daftar ulang
  if (d.v !== 4) {   // bersihkan data contoh bawaan versi lama (jika masih tersimpan di perangkat)
    d.v = 4;
    const demoUsers = ["Bendahara Sekolah", "Alya Putri", "Raka Pratama", "Rafi Maulana", "Nadia Safitri", "Dimas Akbar", "Fira Ananda"];
    const demoTx = ["Iuran kelas XI DKV 1", "Donasi kegiatan sekolah", "Kas kelas X PPLG 2", "Sponsor acara sekolah", "Pembelian alat tulis", "Konsumsi rapat guru", "Perlengkapan kebersihan"];
    const demoNotif = ["Pembayaran diterima", "Tagihan mendekati jatuh tempo", "Laporan bulanan siap"];
    d.users = d.users.filter(u => u.pass || !demoUsers.includes(u.name));
    d.tx = d.tx.filter(t => !(demoTx.includes(t.title) && t.id <= 7));
    d.notifs = (d.notifs || []).filter(n => !(demoNotif.includes(n.title) && n.id <= 3));
    Object.values(d.pay || {}).forEach(m => demoUsers.forEach(n => { delete m[n]; }));
    if (d.settings.school === "SMK Tunas Bangsa") d.settings.school = "Nama Sekolah";
    if (d.settings.year === "2026 / 2027" && !d.tx.length && !d.users.length) d.settings.year = (NOW.getMonth() >= 6 ? NOW.getFullYear() + " / " + (NOW.getFullYear() + 1) : (NOW.getFullYear() - 1) + " / " + NOW.getFullYear());
  }
}
migrate();
const hasAccount = () => data.users.some(u => u.pass);          // sudah ada akun yang terdaftar (punya kata sandi)?
function entry() { return hasAccount() ? "login" : "daftar"; }   // halaman pertama: wajib daftar dulu jika belum ada akun
const pwHash = (email, pw) => hp(String(email).toLowerCase() + ":" + pw);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { toast("Penyimpanan penuh"); } };

/* ===== STATE TAMPILAN ===== */
let ui = { page: data.session ? "home" : entry(), tab: "all", ntab: "all", q: "", type: "in", fmt: "PDF", rep: "keuangan", fMonth: "month", fCat: "all", fMet: "all" };
const isAdmin = () => data.session && data.session.role === "bendahara";
const me = () => (isAdmin() ? "bendahara" : data.session.name);
const students = () => data.users.filter(u => u.role === "siswa");
const payOf = name => (data.pay[MONTH] || {})[name];
const myNotifs = () => data.notifs.filter(n => n.to === me()).sort((a, b) => b.date.localeCompare(a.date));
const monthTotal = (type, key) => data.tx.filter(t => t.type === type && monthKey(new Date(t.date)) === key).reduce((a, t) => a + t.amount, 0);
const sum = type => data.tx.filter(t => t.type === type).reduce((a, t) => a + t.amount, 0);
const balance = () => OPENING_BALANCE + sum("in") - sum("out");

function addNotif(to, kind, icon, title, text) {
  if (data.settings.notif === false && to === "bendahara" && kind === "bayar") return;
  data.notifs.push({ id: Date.now() + Math.random(), to, kind, icon, title, text, date: new Date().toISOString(), read: false });
}
function toast(msg) {
  const t = document.createElement("div"); t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
}

/* ===== KOMPONEN ===== */
function header(title, sub, withBell = true) {
  const unread = myNotifs().some(n => !n.read);
  return `<div class="header"><div class="header-top">
    <div class="brand"><img src="assets/kasku-logo.png" alt="KASAKU"><div><small>SCHOOL FINANCE</small></div></div>
    ${withBell ? `<button class="bell" data-go="notif">🔔${unread ? "<i></i>" : ""}</button>` : ""}
  </div><h1>${title}</h1><p>${sub}</p></div>`;
}
function nav(active) {
  const items = isAdmin() ? NAV_ADMIN : NAV_SISWA;
  return `<nav class="nav">${items.map(([id, ic, label]) =>
    `<button data-go="${id}" class="${id === active ? "active" : ""}"><span>${ic}</span>${label}</button>`).join("")}</nav>`;
}
function txRows(list, mode = "hist") {
  if (!list.length) return `<p class="muted" style="padding:14px 0">Belum ada transaksi.</p>`;
  let last = "", out = "";
  list.forEach(t => {
    const g = groupLabel(t.date), inc = t.type === "in";
    if (mode !== "dash" && g !== last) { out += `<div class="day">${g}</div>`; last = g; }
    const sub = mode === "list" ? t.cat + " • " + t.method : mode === "dash" ? dayLabel(t.date) + " • " + hhmm(t.date) : (inc ? "Pemasukan" : "Pengeluaran") + " • " + hhmm(t.date);
    out += `<div class="row" data-act="detail" data-id="${t.id}"><div class="avatar ${inc ? "" : "out"}">${esc(t.title[0])}</div>
      <div class="info"><b>${esc(t.title)}</b><span class="muted">${esc(sub)}</span></div>
      <span class="${inc ? "in" : "out-t"}">${inc ? "+" : "−"} ${rp(t.amount)}</span><span class="chev">›</span></div>`;
  });
  return out;
}
const sorted = () => [...data.tx].sort((a, b) => b.date.localeCompare(a.date));
function statusPill(s) {
  return s === "lunas" ? `<span class="pill green">Lunas</span>` : s === "pending" ? `<span class="pill orange">Menunggu konfirmasi</span>` : `<span class="pill red">Belum bayar</span>`;
}
function qrisCard() {
  return `<h2>QRIS Pembayaran <a data-act="qris-add">${data.qris ? "Ganti" : "+ Tambah"}</a></h2>
  <div class="card qris-box">${data.qris
    ? `<img src="${data.qris}" alt="QRIS"><button class="btn danger small" data-act="qris-del">Hapus QRIS</button>`
    : `<div class="qris-empty"><button class="btn small" data-act="qris-add">+ Tambah QRIS</button><p style="margin-top:8px">Belum ada QRIS. Tambahkan gambar QRIS untuk di-scan murid.</p></div>`}
  </div><input type="file" id="qrisFile" class="hidden-input" accept="image/*">`;
}

/* ===== HALAMAN: LOGIN & DAFTAR ===== */
function pageLogin() {
  return `<div class="hero"><div class="brand"><img src="assets/kasku-logo.png" alt="KASAKU"><div><small>SISTEM KEUANGAN SEKOLAH</small></div></div>
    <h1>Kelola kas sekolah,<br>lebih mudah &amp; transparan.</h1><p>Catat transaksi, pantau iuran, dan susun laporan dalam satu aplikasi.</p></div>
  <div class="sheet"><h2>Selamat datang 👋</h2><p class="muted" style="margin-bottom:22px">Masuk dengan akun yang sudah kamu daftarkan</p>
    <label class="field"><small>EMAIL</small><input id="lEmail" type="email" autocomplete="username" placeholder="nama@sekolah.sch.id" data-enter></label>
    <label class="field"><small>KATA SANDI</small><input id="lPass" type="password" autocomplete="current-password" placeholder="Kata sandi" data-enter></label>
    <button class="btn" data-act="login">Masuk</button>
    <p class="muted" style="text-align:center;margin-top:24px">Belum punya akun? <a class="link" data-go="daftar">Daftar</a></p></div>`;
}
function pageDaftar() {
  const back = hasAccount() ? `<p class="muted" style="text-align:center;margin-top:18px">Sudah punya akun? <a class="link" data-go="login">Masuk</a></p>` : `<p class="muted" style="text-align:center;margin-top:18px">Daftar dulu untuk mulai memakai KASAKU.</p>`;
  return `<div class="hero"><div class="brand"><img src="assets/kasku-logo.png" alt="KASAKU"><div><small>SISTEM KEUANGAN SEKOLAH</small></div></div>
    <h1>Buat akun baru</h1><p>Daftar dulu sebelum masuk ke KASAKU.</p></div>
  <div class="sheet"><h2>Daftar</h2><p class="muted" style="margin-bottom:18px">Data hanya disimpan di perangkat ini.</p>
    <label class="field"><small>NAMA LENGKAP</small><input id="rName" autocomplete="name" placeholder="Nama kamu"></label>
    <label class="field"><small>EMAIL</small><input id="rEmail" type="email" autocomplete="username" placeholder="nama@sekolah.sch.id"></label>
    <label class="field"><small>DAFTAR SEBAGAI</small><select id="rRole"><option value="siswa">Siswa</option><option value="bendahara">Bendahara</option></select></label>
    <label class="field"><small>KATA SANDI (MIN. 6 KARAKTER)</small><input id="rPass" type="password" autocomplete="new-password" placeholder="Buat kata sandi"></label>
    <label class="field"><small>ULANGI KATA SANDI</small><input id="rPass2" type="password" autocomplete="new-password" placeholder="Ketik ulang kata sandi" data-enter></label>
    <button class="btn" data-act="register">Daftar &amp; Masuk</button>${back}</div>`;
}

/* ===== HALAMAN: HOME ===== */
function pageHome() {
  const name = data.session.name.split(" ")[0];
  const recent = sorted().slice(0, isAdmin() ? 3 : 2);
  const hello = `<div class="hello"><div class="dot"></div><div><b>Halo, ${esc(isAdmin() ? "Bendahara" : name)}${isAdmin() ? "!" : ""}</b><br><small>Semoga harimu produktif</small></div></div>`;
  const bal = `<div class="balance"><small>TOTAL SALDO KAS</small><strong>${rp(balance())}</strong><span class="pill">↗ 12,8% bulan ini</span></div>`;
  const activity = `<h2>Aktivitas terbaru <a data-go="${isAdmin() ? "riwayat" : "trans"}">Semua</a></h2><div class="card">${txRows(recent, "dash")}</div>`;
  if (isAdmin()) {
    return header("Dashboard", "Ringkasan kondisi kas sekolah hari ini") + `<div class="content">${hello}${bal}
      <div class="grid2"><div class="card stat"><small>PEMASUKAN</small><b>${jt(monthTotal("in", MONTH))}</b></div><div class="card stat out"><small>PENGELUARAN</small><b>${jt(monthTotal("out", MONTH))}</b></div></div>
      <h2>Aksi cepat</h2><div class="quick">
        <button data-go="trans"><span>+</span>Pemasukan</button>
        <button class="out" data-go="keluar"><span>−</span>Pengeluaran</button>
        <button class="stu" data-go="siswa"><span>♙</span>Data siswa</button>
        <button class="stu" data-go="tagihan"><span>▤</span>Tagihan</button><button class="stu" data-go="grafik"><span>↗</span>Grafik</button><button class="stu" data-go="export"><span>↓</span>Export</button></div>
      ${qrisCard()}${activity}</div>` + nav("home");
  }
  const st = payOf(data.session.name);
  const status = st ? st.status : "belum";
  return header("Dashboard", "Ringkasan kondisi kas sekolah hari ini") + `<div class="content">${hello}
    <h2>Kas ${MONTH_NAME}</h2><div class="card"><div class="row" style="border:0"><div class="info"><b>${rp(kas())}</b><span class="muted">Iuran bulan ${MONTH_NAME}</span></div>${statusPill(status)}</div>
      ${status === "belum" ? `<button class="btn" data-act="add-form" data-type="in">Bayar Kas</button>` : ""}</div>
    ${bal}<h2>Aksi cepat</h2><div class="quick"><button data-act="add-form" data-type="in"><span>+</span>Pemasukan</button></div>${activity}</div>` + nav("home");
}

/* ===== HALAMAN: TRANSAKSI / RIWAYAT ===== */
function pageTrans() {
  const q = ui.q.toLowerCase();
  const list = sorted().filter(t => (ui.tab === "all" || t.type === ui.tab) && (t.title + " " + t.cat + " " + t.amount).toLowerCase().includes(q));
  const tabs = [["all", "Semua"], ["in", "Masuk"], ["out", "Keluar"]];
  return header(isAdmin() ? "Transaksi" : "Riwayat Transaksi", "Lacak semua aktivitas kas sekolah") + `<div class="content">${subTabs("riwayat")}
    <div class="balance"><small>TOTAL TRANSAKSI BULAN INI</small><strong>${sorted().filter(t => monthKey(new Date(t.date)) === MONTH).length} transaksi</strong></div>
    <label class="field"><small>PENCARIAN</small><input data-q placeholder="Cari transaksi atau nominal…" value="${esc(ui.q)}"></label>
    <div class="tabs">${tabs.map(([id, l]) => `<button data-act="tab" data-v="${id}" class="${ui.tab === id ? "active" : ""}">${l}</button>`).join("")}</div>
    <h2>${MONTH_NAME} ${NOW.getFullYear()} <a data-act="csv">Unduh CSV</a></h2><div class="card">${txRows(list)}</div>
    ${isAdmin() ? `<button class="btn" data-act="add-form" data-type="in">+ Tambah Pemasukan</button><button class="btn danger" data-act="add-form" data-type="out">− Tambah Pengeluaran</button>` : ""}</div>` + nav("trans");
}

/* ===== HALAMAN: FORM TAMBAH (pemasukan/pengeluaran, bayar kas siswa) ===== */
function pageForm() {
  const inc = ui.type === "in", adm = isAdmin();
  const isKas = !adm;
  return header(inc ? "Tambah Pemasukan" : "Tambah Pengeluaran", inc ? "Catat dana yang diterima" : "Catat dana yang keluar") + `<div class="content">
    <a class="link" data-go="${ui.from}">‹ Kembali</a><h2>${isKas ? "Bayar kas " + MONTH_NAME : "Nominal"}</h2>
    <div class="card amount"><span>Rp</span><input id="fAmount" type="number" inputmode="numeric" value="${isKas ? kas() : ""}" placeholder="0" ${isKas ? "readonly" : ""}></div>
    <p class="muted" style="margin:6px 4px 14px">Masukkan nominal tanpa titik atau koma</p>
    <h2>Informasi transaksi</h2>
    <label class="field"><small>${inc ? "SUMBER / PENERIMA" : "KEPERLUAN"}</small>${adm
      ? `<input id="fTitle" placeholder="${inc ? "Contoh: Iuran kas kelas" : "Contoh: Pembelian ATK"}">`
      : `<input id="fTitle" value="${esc("Kas " + MONTH_NAME + " - " + data.session.name)}" readonly>`}</label>
    <label class="field"><small>METODE</small><select id="fMethod">${adm ? `<option>Tunai</option><option>Transfer</option>` : `<option>QRIS</option><option>Tunai</option>`}</select></label>
    <label class="field"><small>CATATAN</small><input id="fNote" placeholder="Opsional"></label>
    <div class="note">✓ Pastikan sumber dana dan nominal sudah benar</div>
    <button class="btn" data-act="save-tx">${isKas ? "Lanjut Bayar" : inc ? "Simpan Pemasukan" : "Simpan Pengeluaran"}</button></div>` + nav("trans");
}
function pageScan() {
  return header("Scan QRIS", "Bayar kas " + MONTH_NAME) + `<div class="content"><a class="link" data-go="home">‹ Batal</a>
    <div class="card qris-box"><b>${rp(kas())}</b><br>${data.qris
      ? `<img src="${data.qris}" alt="QRIS"><p class="muted">Scan QRIS ini dengan aplikasi pembayaran, lalu tekan tombol di bawah.</p>`
      : `<div class="qris-empty" style="margin-top:12px">QRIS belum diatur bendahara. Pilih metode Tunai atau hubungi bendahara.</div>`}</div>
    ${data.qris ? `<button class="btn" data-act="scan-done">Saya sudah scan &amp; bayar</button>` : ""}</div>` + nav("home");
}

/* ===== HALAMAN: DAFTAR PEMASUKAN / PENGELUARAN (bendahara) ===== */
function pageList(type) {
  const inc = type === "in", q = ui.q.toLowerCase();
  const all = sorted().filter(t => t.type === type);
  const list = all.filter(t => (ui.fMonth === "all" || monthKey(new Date(t.date)) === MONTH)
    && (ui.fCat === "all" || t.cat === ui.fCat) && (ui.fMet === "all" || t.method === ui.fMet)
    && (t.title + " " + t.cat + " " + t.amount).toLowerCase().includes(q));
  const cur = monthTotal(type, MONTH), prev = monthTotal(type, monthKey(new Date(NOW.getFullYear(), NOW.getMonth() - 1, 1)));
  const growth = prev > 0 ? (cur >= prev ? "↗ " : "↘ ") + Math.abs((cur - prev) / prev * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + "% dari bulan lalu" : "Belum ada data bulan lalu";
  const sel = (key, val) => (ui[key] === val ? " selected" : "");
  const cats = [...new Set(all.map(t => t.cat))];
  const word = inc ? "Pemasukan" : "Pengeluaran";
  return header(word, inc ? "Pantau dana yang diterima sekolah" : "Kontrol pemakaian dana sekolah") + `<div class="content">${subTabs(inc ? "trans" : "keluar")}
    <div class="sum ${inc ? "" : "red"}"><small>TOTAL ${word.toUpperCase()} • ${MONTH_NAME.toUpperCase()}</small><strong>${rp(cur)}</strong><span class="chip">${growth}</span></div>
    <label class="field"><small>PENCARIAN</small><input data-q placeholder="Cari nama, kategori, nominal…" value="${esc(ui.q)}"></label>
    <div class="filters card">
      <select data-f="fMonth"><option value="month"${sel("fMonth", "month")}>Bulan ini</option><option value="all"${sel("fMonth", "all")}>Semua bulan</option></select>
      <select data-f="fCat"><option value="all">Kategori</option>${cats.map(c => `<option${sel("fCat", c)}>${esc(c)}</option>`).join("")}</select>
      <select data-f="fMet"><option value="all">Metode</option>${["Tunai", "Transfer", "QRIS"].map(m => `<option${sel("fMet", m)}>${m}</option>`).join("")}</select>
    </div>
    <h2>Daftar ${word.toLowerCase()} <span class="link">${list.length} transaksi</span></h2>
    <div class="card">${txRows(list, "list")}</div>
    <button class="btn ${inc ? "" : "red"}" data-act="add-form" data-type="${type}">+ Tambah ${word}</button></div>` + nav("trans");
}
const CATS = { in: ["Iuran siswa", "Kas rutin", "Donasi", "Sponsor", "Lainnya"], out: ["Operasional sekolah", "ATK", "Konsumsi", "Kegiatan", "Lainnya"] };
function pageFormAdmin() {
  const inc = ui.type === "in", today = NOW.getFullYear() + "-" + pad(NOW.getMonth() + 1) + "-" + pad(NOW.getDate());
  return header(inc ? "Tambah Pemasukan" : "Tambah Pengeluaran", inc ? "Catat dana yang diterima" : "Dokumentasikan setiap dana keluar") + `<div class="content">
    <a class="link" data-go="${inc ? "trans" : "keluar"}">‹ Kembali</a>
    <div><span class="tag ${inc ? "" : "red"}">FORM ${inc ? "PEMASUKAN" : "PENGELUARAN"} • DETAIL TRANSAKSI</span></div>
    <p class="lbl">NOMINAL ${inc ? "DITERIMA" : "PENGELUARAN"}</p>
    <div class="card amount"><span>Rp</span><input id="fAmount" type="number" inputmode="numeric" placeholder="0"></div>
    <p class="muted" style="margin:6px 4px 0">Masukkan nominal tanpa titik atau koma</p>
    <h2>Informasi transaksi</h2>
    <div class="grid2">
      <label class="field"><small>KATEGORI</small><select id="fCat">${data.cats[ui.type].map(c => `<option>${c}</option>`).join("")}</select></label>
      <label class="field"><small>SUMBER / PENERIMA</small>${inc
        ? `<select id="fSource"><option value="">Pilih siswa / kelas</option>${students().map(s => `<option>${esc(s.name)}</option>`).join("")}<option>Kelas / umum</option></select>`
        : `<input id="fSource" placeholder="Nama penerima">`}</label>
      <label class="field"><small>TANGGAL</small><input id="fDate" type="date" value="${today}"></label>
      <label class="field"><small>METODE</small><select id="fMethod">${inc ? `<option value="Transfer">Transfer bank</option><option>Tunai</option><option>QRIS</option>` : `<option>Tunai</option><option>Transfer</option>`}</select></label>
    </div>
    <label class="field"><small>CATATAN</small><input id="fNote" placeholder="${inc ? "Iuran kas mingguan bulan " + MONTH_NAME : "Pembelian kebutuhan kelas"}"></label>
    <label class="upload"><span class="up">↑</span><span><b>${inc ? "Lampirkan bukti pembayaran" : "Unggah bukti transaksi"}</b><br><small id="proofName" class="muted">JPG, PNG atau PDF • Maks. 5 MB</small></span><input type="file" id="fProof" class="hidden-input" accept="image/*,.pdf"></label>
    <div class="note ${inc ? "" : "warn"}">${inc ? "✓ Pastikan sumber dana dan nominal sudah benar" : "! Lampirkan bukti agar mudah diverifikasi"}</div>
    <button class="btn ${inc ? "" : "red"}" data-act="save-admin">Simpan ${inc ? "Pemasukan" : "Pengeluaran"}</button></div>` + nav("trans");
}

/* ===== FITUR TAMBAHAN: helper ===== */
const kas = () => (data.settings && data.settings.kas) || KAS_DEFAULT;
const MONTHS = []; for (let i = 0; i < 6; i++) { const d = new Date(NOW.getFullYear(), NOW.getMonth() - i, 1); MONTHS.push([monthKey(d), d.toLocaleString("id-ID", { month: "long", year: "numeric" })]); }
const mLabel = k => new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleString("id-ID", { month: "short" });
const addM = (k, n) => monthKey(new Date(+k.slice(0, 4), +k.slice(5) - 1 + n, 1));
const isoL = s => { const d = new Date(s); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const defFrom = () => isoL(new Date(NOW.getFullYear(), NOW.getMonth(), 1)), defTo = () => isoL(new Date(NOW.getFullYear(), NOW.getMonth() + 1, 0));
const balAt = t => OPENING_BALANCE + data.tx.filter(x => isoL(x.date) <= t).reduce((a, x) => a + (x.type === "in" ? x.amount : -x.amount), 0);
const ini = n => n.split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase();
const kGroup = k => (k || "-").replace(/\s*\d+$/, "");
const stOf = n => { const p = payOf(n); return p ? p.status : "belum"; };
const stInfo = n => { const s = stOf(n); return s === "lunas" ? ["Lunas", "green"] : s === "pending" ? ["Menunggu", "orange"] : NOW.getDate() > 10 ? ["Menunggak", "red"] : ["Belum bayar", "orange"]; };
const stPill = n => { const [l, c] = stInfo(n); return `<span class="pill ${c}">${l}</span>`; };
const trxCode = t => "TRX-" + new Date(t.date).getFullYear() + "-" + String(data.tx.indexOf(t) + 1).padStart(4, "0");
const hp = s => { let h = 5381; for (const c of s) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return String(h); };
let unlocked = false;
Object.assign(ui, { sKls: "all", sSort: "name", pMet: "Tunai", pPeriod: "", pDate: "", pNote: "", gTab: "6", kTab: "in", reorder: false, lapM: MONTH, exParts: [1, 1, 1], editId: null });
const series = (from, to) => { const o = []; let [y, m] = from.split("-").map(Number); const [ty, tm] = to.split("-").map(Number); while (y < ty || (y === ty && m <= tm)) { const k = y + "-" + pad(m); o.push({ k, in: monthTotal("in", k), out: monthTotal("out", k) }); if (++m > 12) { m = 1; y++; } } return o; };
const chart = s => { const mx = Math.max(1, ...s.flatMap(x => [x.in, x.out])); return `<div class="chart">${s.map(x => `<div class="col"><div class="bars"><i style="height:${x.in / mx * 100}%"></i><i class="o" style="height:${x.out / mx * 100}%"></i></div><small>${mLabel(x.k)}</small></div>`).join("")}</div><div class="legend"><span class="pill blue">■ Pemasukan</span><span class="pill" style="background:#DDF4FA;color:#1795B8">■ Pengeluaran</span></div>`; };
const catBreak = (type, from, to) => { const m = {}; data.tx.forEach(t => { const k = monthKey(new Date(t.date)); if (t.type === type && k >= from && k <= to) m[t.cat] = (m[t.cat] || 0) + t.amount; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
const catBars = (list, fmt) => { const tot = list.reduce((a, x) => a + x[1], 0) || 1, cl = ["var(--blue)", "var(--green)", "#E89B2D", "var(--red)", "#7C5CD6"]; return list.map(([n, v], i) => `<div class="kv" style="border:0;padding:6px 0 0"><b>${esc(n)}</b><span class="muted">${fmt(v, tot)}</span></div><div class="bar"><i style="width:${v / tot * 100}%;background:${cl[i % 5]}"></i></div>`).join("") || `<p class="muted">Belum ada data pada periode ini.</p>`; };
const subTabs = cur => isAdmin() ? `<div class="tabs">${[["trans", "Pemasukan"], ["keluar", "Pengeluaran"], ["riwayat", "Riwayat"]].map(([id, l]) => `<button data-go="${id}" class="${cur === id ? "active" : ""}">${l}</button>`).join("")}</div>` : "";
const csvText = rows => rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(",")).join("\n");
function dlFile(name, txt, type, bom) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([(bom ? "\ufeff" : "") + txt], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1500); }
function printRows(rows) {
  let p = document.getElementById("print"); if (!p) { p = document.createElement("div"); p.id = "print"; document.body.appendChild(p); }
  let h = "", open = false;
  rows.forEach(r => { if (r.length > 1) { if (!open) { h += "<table>"; open = true; } h += "<tr>" + r.map(c => "<td>" + esc(c) + "</td>").join("") + "</tr>"; } else { if (open) { h += "</table>"; open = false; } h += r.length ? `<h3>${esc(r[0])}</h3>` : ""; } });
  p.innerHTML = h + (open ? "</table>" : ""); window.print();
}
function logIn() { if (!data.session) return; const ua = navigator.userAgent || "", os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "macOS" : "Linux", br = /Edg/.test(ua) ? "Edge" : /Firefox/.test(ua) ? "Firefox" : /Chrome/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "Browser"; data.log.unshift({ u: data.session.name, date: new Date().toISOString(), dev: br + " di " + os }); data.log = data.log.slice(0, 30); save(); }

/* ===== HALAMAN: DATA SISWA & DETAIL & TAMBAH ===== */
function pageSiswa() {
  const q = ui.q.toLowerCase(), all = students(), groups = [...new Set(all.map(s => kGroup(s.kelas)))], rank = { Lunas: 2, Menunggu: 1 };
  const list = all.filter(s => (ui.sKls === "all" || kGroup(s.kelas) === ui.sKls) && (s.name + " " + (s.nis || "")).toLowerCase().includes(q));
  list.sort(ui.sSort === "nis" ? (a, b) => (a.nis || "").localeCompare(b.nis || "") : ui.sSort === "status" ? (a, b) => (rank[stInfo(a.name)[0]] || 0) - (rank[stInfo(b.name)[0]] || 0) : (a, b) => a.name.localeCompare(b.name));
  return header("Data Siswa", "Direktori dan status pembayaran kas") + `<div class="content"><div class="grid2"><div class="card stat" style="border-left-color:var(--blue)"><small>TOTAL SISWA</small><b style="color:var(--blue)">${all.length} siswa</b></div><div class="card stat out"><small>BELUM LUNAS</small><b>${all.filter(s => stOf(s.name) !== "lunas").length} siswa</b></div></div>
  <label class="field" style="margin-top:12px"><small>PENCARIAN</small><input data-q placeholder="Cari nama atau NIS siswa…" value="${esc(ui.q)}"></label>
  <div class="tabs scroll">${["all", ...groups].map(g => `<button data-act="skls" data-v="${esc(g)}" class="${ui.sKls === g ? "active" : ""}">${g === "all" ? "Semua kelas" : esc(g)}</button>`).join("")}</div>
  <h2>Daftar siswa <a data-act="ssort">Urutkan: ${{ name: "Nama", nis: "NIS", status: "Status" }[ui.sSort]} ▾</a></h2>
  <div class="card">${list.map(s => `<div class="row" data-act="sdetail" data-name="${esc(s.name)}"><div class="avatar ${stInfo(s.name)[1] === "green" ? "" : "out"}">${esc(ini(s.name))}</div><div class="info"><b>${esc(s.name)}</b><span class="muted">${esc(s.kelas || "-")} • ${esc(s.nis || "-")}</span><br>${stPill(s.name)}</div><span class="chev">›</span></div>`).join("") || `<p class="muted">Siswa tidak ditemukan.</p>`}</div>
  <button class="btn" data-go="tambahSiswa">+ Tambah Siswa</button>
  <div class="grid2"><button class="btn light" data-go="bayarSiswa">Input Pembayaran</button><button class="btn light" data-go="tagihan">Tagihan Kas</button></div></div>` + nav("siswa");
}
function pageDetailSiswa() {
  const s = students().find(x => x.name === ui.sel); if (!s) { ui.page = "siswa"; return pageSiswa(); }
  const hist = sorted().filter(t => t.type === "in" && (t.source === s.name || t.title.includes(s.name))), tot = hist.reduce((a, t) => a + t.amount, 0), st = stInfo(s.name), lunas = stOf(s.name) === "lunas";
  return header("Detail Siswa", "Profil dan riwayat pembayaran kas") + `<div class="content"><a class="link" data-go="siswa">‹ Kembali</a>
  <div class="profile-card" style="margin-top:12px"><div class="big">${esc(ini(s.name))}</div><div><b style="font-size:20px">${esc(s.name)}</b><br><span style="color:#C3CEEA;font-size:12px">NIS • ${esc(s.nis || "-")}<br>${esc(s.kelas || "-")} • ${esc(s.ta || data.settings.year)}</span><br><span class="pill ${st[1]}">${lunas ? "✓ " : ""}${st[0]}</span></div></div>
  <div class="grid2" style="margin-top:14px"><div class="card stat"><small>TOTAL DIBAYAR</small><b>${rp(tot)}</b></div><div class="card stat" style="border-left-color:var(--blue)"><small>SISA TAGIHAN</small><b style="color:var(--blue)">${rp(lunas ? 0 : kas())}</b></div></div>
  <h2>Informasi siswa</h2><div class="card"><div class="kv"><span class="muted">Nama lengkap</span><b>${esc(s.name)}</b></div><div class="kv"><span class="muted">Kelas</span><b>${esc(s.kelas || "-")}</b></div><div class="kv"><span class="muted">Wali kelas</span><b>${esc(s.wali || "-")}</b></div></div>
  <h2>Riwayat pembayaran</h2><div class="card">${hist.map(t => `<div class="row" data-act="detail" data-id="${t.id}"><div class="avatar">✓</div><div class="info"><b>${esc(t.title)}</b><span class="muted">${dayLabel(t.date)} • ${esc(t.method)}</span></div><span class="in">+ ${rp(t.amount)}</span><span class="chev">›</span></div>`).join("") || `<p class="muted">Belum ada pembayaran.</p>`}</div>
  ${lunas ? "" : `<button class="btn" data-act="pay-for" data-name="${esc(s.name)}">Input Pembayaran</button>`}<button class="btn light" data-act="remind" data-name="${esc(s.name)}">Kirim Pengingat</button></div>` + nav("siswa");
}
function pageTambahSiswa() {
  const f = (l, id, ph, v) => `<label class="field"><small>${l}</small><input id="${id}" placeholder="${ph || ""}" value="${v || ""}"></label>`;
  return header("Tambah Siswa", "Daftarkan siswa ke direktori kas") + `<div class="content"><a class="link" data-go="siswa">‹ Kembali</a>
  <div class="profile-card" style="margin:12px 0"><div class="big" id="pvIni">?</div><div><b style="font-size:18px" id="pvName">Nama siswa</b><br><span style="color:#C3CEEA;font-size:12px" id="pvKls">Kelas • NIS</span><br><span class="pill orange">Belum aktif</span></div></div>
  ${f("NAMA LENGKAP", "sName", "Nama siswa")}${f("KELAS", "sKelas", "Contoh: XI-1")}${f("WALI KELAS", "sWali", "Nama wali kelas")}${f("NIS", "sNis", "20261000")}${f("TAHUN AJARAN", "sTa", "", data.settings.year.replace(/\s/g, ""))}
  <button class="btn" data-act="add-siswa">Simpan Data Siswa</button></div>` + nav("siswa");
}
function pageBayarSiswa() {
  const all = students(), s = all.find(x => x.name === ui.payName) || all[0];
  if (!s) return header("Pembayaran Kas Siswa", "Input pembayaran iuran per siswa") + `<div class="content"><p class="muted">Belum ada siswa. Tambahkan siswa lebih dulu.</p></div>` + nav("siswa");
  return header("Pembayaran Kas Siswa", "Input pembayaran iuran per siswa") + `<div class="content"><a class="link" data-go="siswa">‹ Kembali</a><div><span class="tag">PEMBAYARAN • ${MONTH_NAME.toUpperCase()} ${NOW.getFullYear()}</span></div>
  <h2 style="margin-top:0">Pilih siswa</h2><label class="field"><small>NAMA / NIS SISWA</small><select id="pSiswa" data-f="payName">${all.map(x => `<option value="${esc(x.name)}"${x.name === s.name ? " selected" : ""}>${esc(x.name)} • ${esc(x.nis || "-")}</option>`).join("")}</select></label>
  <div class="card row" style="background:var(--green-soft)"><div class="avatar">${esc(ini(s.name))}</div><div class="info"><b>${esc(s.name)}</b><span class="muted">${esc(s.kelas || "-")} • ${esc(s.nis || "-")}</span></div>${stPill(s.name)}</div>
  <h2>Detail pembayaran</h2><div class="grid2"><label class="field"><small>PERIODE TAGIHAN</small><select data-k="pPeriod">${MONTHS.map(([k, l]) => `<option value="${k}"${(ui.pPeriod || MONTH) === k ? " selected" : ""}>${l}</option>`).join("")}</select></label><label class="field"><small>TANGGAL BAYAR</small><input type="date" data-k="pDate" value="${ui.pDate || isoL(new Date())}"></label></div>
  <div class="balance"><small>NOMINAL PEMBAYARAN</small><strong>${rp(kas())}</strong></div>
  <h2>Metode pembayaran</h2><div class="tabs">${["Tunai", "Transfer", "QRIS"].map(m => `<button data-act="pmet" data-v="${m}" class="${ui.pMet === m ? "active" : ""}">${m}</button>`).join("")}</div>
  <label class="field"><small>CATATAN (OPSIONAL)</small><input data-k="pNote" placeholder="Pembayaran kas rutin" value="${esc(ui.pNote)}"></label>
  <button class="btn" style="background:var(--green)" data-act="pay-confirm">✓ Konfirmasi Pembayaran</button></div>` + nav("siswa");
}
function pageTagihan() {
  const all = students(), n = all.length, ls = all.filter(s => stOf(s.name) === "lunas").length, pd = all.filter(s => stOf(s.name) === "pending"), tg = all.filter(s => stOf(s.name) === "belum").length, pct = n ? Math.round(ls / n * 100) : 0, late = NOW.getDate() > 10, cls = {};
  all.forEach(s => { (cls[s.kelas || "-"] = cls[s.kelas || "-"] || []).push(s); });
  return header("Tagihan Kas", "Kelola iuran dan pantau tunggakan") + `<div class="content"><div class="balance"><small>TAGIHAN KAS • ${MONTH_NAME.toUpperCase()} ${NOW.getFullYear()}</small><strong>${rp(kas())}</strong><span style="color:#C3CEEA;font-size:12px">Batas pembayaran 10 ${MONTH_NAME} ${NOW.getFullYear()}</span></div>
  <div class="card"><small class="muted">PROGRES PEMBAYARAN</small><div class="row" style="border:0"><b style="font-size:32px;color:var(--green)">${pct}%</b><span class="muted">${ls} dari ${n} siswa sudah membayar</span></div><div class="bar"><i style="width:${pct}%;background:var(--green)"></i></div><small style="color:var(--red);font-weight:600">${n - ls} siswa perlu ditindaklanjuti</small></div>
  <div class="grid3" style="margin-top:12px">${[["LUNAS", ls, "var(--green)"], [late ? "TERLAMBAT" : "BELUM BAYAR", tg, "var(--red)"], ["MENUNGGU", pd.length, "#D98200"]].map(([l, v, c]) => `<div class="card" style="padding:12px"><small class="muted" style="font-size:10px;font-weight:700">${l}</small><b style="display:block;color:${c};margin-top:4px">${v} siswa</b></div>`).join("")}</div>
  ${pd.length ? `<h2>Menunggu konfirmasi</h2><div class="card">${pd.map(s => `<div class="row"><div class="avatar">${esc(ini(s.name))}</div><div class="info"><b>${esc(s.name)}</b><span class="muted">${esc(payOf(s.name).method)}</span></div><button class="btn small" data-act="confirm" data-name="${esc(s.name)}">Konfirmasi</button></div>`).join("")}</div>` : ""}
  <h2>Tagihan per kelas <a data-go="siswa">Kelola</a></h2><div class="card">${Object.entries(cls).map(([k, l]) => { const lu = l.filter(s => stOf(s.name) === "lunas").length, bl = l.length - lu; return `<div class="row"><div class="info"><b>${esc(k)}</b><span class="muted">${l.length} siswa • ${lu} lunas</span></div><span class="pill ${bl ? "red" : "green"}">${bl ? bl + " belum bayar" : "Lunas semua"}</span></div>`; }).join("") || `<p class="muted">Belum ada siswa.</p>`}</div>
  <button class="btn" data-act="remind-all">Kirim Pengingat Massal</button></div>` + nav("siswa");
}

/* ===== HALAMAN: LAPORAN KEUANGAN, GRAFIK, EXPORT ===== */
function pageLaporan() {
  const k = ui.lapM, inn = monthTotal("in", k), out = monthTotal("out", k), end = OPENING_BALANCE + data.tx.filter(t => monthKey(new Date(t.date)) <= k).reduce((a, t) => a + (t.type === "in" ? t.amount : -t.amount), 0), diff = inn - out;
  return header("Laporan Keuangan", "Transparansi arus kas dalam satu ringkasan") + `<div class="content"><label class="field"><small>PERIODE</small><select data-f="lapM">${MONTHS.map(([x, l]) => `<option value="${x}"${x === k ? " selected" : ""}>${l}</option>`).join("")}</select></label>
  <div class="balance"><small>SALDO AKHIR</small><strong>${rp(end)}</strong><span class="pill">${diff >= 0 ? "↗ Saldo bertambah " : "↘ Saldo berkurang "}${rp(Math.abs(diff))} bulan ini</span></div>
  <div class="grid2"><div class="card stat"><small>PEMASUKAN</small><b>${jt(inn)}</b></div><div class="card stat out"><small>PENGELUARAN</small><b>${jt(out)}</b></div></div>
  <h2>Arus kas bulanan <a data-go="grafik">6 bulan</a></h2><div class="card">${chart(series(addM(k, -5), k))}</div>
  <h2>Rincian kategori</h2><div class="card">${catBars(catBreak("in", k, k), (v, t) => Math.round(v / t * 100) + "%")}</div>
  <button class="btn" data-go="export">Export Laporan</button><button class="btn light" data-go="grafik">Lihat Grafik Keuangan</button></div>` + nav("laporan");
}
function pageGrafik() {
  let from, to = MONTH; if (ui.gTab === "6") from = addM(MONTH, -5); else if (ui.gTab === "year") from = NOW.getFullYear() + "-01"; else { from = ui.gFrom || addM(MONTH, -2); to = ui.gTo || MONTH; if (from > to) [from, to] = [to, from]; }
  const s = series(from, to), I = s.reduce((a, x) => a + x.in, 0), O = s.reduce((a, x) => a + x.out, 0);
  return header("Grafik Keuangan", "Analisis tren pemasukan dan pengeluaran") + `<div class="content"><div class="tabs">${[["6", "6 Bulan"], ["year", "Tahun ini"], ["custom", "Kustom"]].map(([id, l]) => `<button data-act="gtab" data-v="${id}" class="${ui.gTab === id ? "active" : ""}">${l}</button>`).join("")}</div>
  ${ui.gTab === "custom" ? `<div class="grid2"><label class="field"><small>DARI BULAN</small><input type="month" data-f="gFrom" value="${from}"></label><label class="field"><small>SAMPAI BULAN</small><input type="month" data-f="gTo" value="${to}"></label></div>` : ""}
  <div class="grid2"><div class="card stat"><small>TOTAL PEMASUKAN</small><b>Rp ${jt(I)}</b></div><div class="card stat out"><small>TOTAL PENGELUARAN</small><b>Rp ${jt(O)}</b></div></div>
  <h2>Tren arus kas <span class="link">${MONTH_NAME} ${NOW.getFullYear()}</span></h2><div class="card">${chart(s)}</div>
  <h2>Rincian pemasukan</h2><div class="card">${catBars(catBreak("in", from, to), v => "Rp " + jt(v))}</div></div>` + nav("laporan");
}
function pageExport() {
  const opt = (id, l, d) => `<button class="field role" data-act="rep" data-v="${id}"><span><b>${l}</b><br><small>${d}</small></span><span class="in">${ui.rep === id ? "●" : "○"}</span></button>`, f = ui.exFrom || defFrom(), t = ui.exTo || defTo(), n = data.tx.filter(x => isoL(x.date) >= f && isoL(x.date) <= t).length;
  return header("Export Laporan", "Unduh laporan untuk arsip dan evaluasi") + `<div class="content"><a class="link" data-go="laporan">‹ Kembali</a>
  <h2>Jenis laporan</h2>${opt("keuangan", "Laporan keuangan", "Arus kas masuk dan keluar")}${opt("siswa", "Rekap pembayaran siswa", "Status lunas dan tunggakan")}
  <h2>Periode laporan</h2><div class="grid2"><label class="field"><small>DARI TANGGAL</small><input type="date" data-k="exFrom" value="${f}"></label><label class="field"><small>SAMPAI TANGGAL</small><input type="date" data-k="exTo" value="${t}"></label></div>
  <h2>Format file</h2><div class="tabs">${["PDF", "Excel", "CSV"].map(x => `<button data-act="fmt" data-v="${x}" class="${ui.fmt === x ? "active" : ""}">${x}</button>`).join("")}</div>
  <h2>Konten laporan</h2><div class="card">${["Ringkasan saldo", "Grafik pemasukan & pengeluaran", "Rincian transaksi"].map((c, i) => `<div class="row" data-act="part" data-v="${i}"><div class="avatar" style="border-radius:8px;width:26px;height:26px;${ui.exParts[i] ? "background:var(--blue);color:#fff" : ""}">${ui.exParts[i] ? "✓" : ""}</div><b style="font-weight:500">${c}</b></div>`).join("")}</div>
  <div class="balance" style="margin-top:14px"><small>PREVIEW LAPORAN</small><strong style="font-size:20px">Saldo akhir • ${rp(balAt(t))}</strong><span class="pill">${1 + (ui.rep === "keuangan" && ui.exParts[2] ? Math.ceil(n / 25) : Math.ceil(students().length / 25))} hlm</span></div>
  <button class="btn" data-act="export">↓ Export &amp; Unduh Laporan</button></div>` + nav("laporan");
}
function reportRows() {
  const f = ui.exFrom || defFrom(), t = ui.exTo || defTo(), tx = sorted().filter(x => isoL(x.date) >= f && isoL(x.date) <= t), P = ui.exParts, rows = [];
  const inn = tx.filter(x => x.type === "in").reduce((a, x) => a + x.amount, 0), out = tx.filter(x => x.type === "out").reduce((a, x) => a + x.amount, 0);
  rows.push(["KASAKU - " + (ui.rep === "keuangan" ? "Laporan Keuangan" : "Rekap Pembayaran Siswa") + " • " + data.settings.school], ["Periode", f, "s/d", t], []);
  if (ui.rep === "keuangan") {
    if (P[0]) rows.push(["Ringkasan saldo"], ["Pemasukan", inn], ["Pengeluaran", out], ["Saldo akhir", balAt(t)], []);
    if (P[1]) rows.push(["Arus kas bulanan"], ["Bulan", "Pemasukan", "Pengeluaran"], ...series(f.slice(0, 7), t.slice(0, 7)).map(x => [x.k, x.in, x.out]), []);
    if (P[2]) rows.push(["Rincian transaksi"], ["Tanggal", "Keterangan", "Kategori", "Metode", "Jenis", "Nominal"], ...tx.map(x => [isoL(x.date), x.title, x.cat, x.method, x.type === "in" ? "Masuk" : "Keluar", x.amount]));
  } else {
    const all = students(); if (P[0]) rows.push(["Ringkasan"], ["Total siswa", all.length], ["Lunas", all.filter(s => stOf(s.name) === "lunas").length], ["Belum lunas", all.filter(s => stOf(s.name) !== "lunas").length], []);
    rows.push(["Rekap pembayaran " + MONTH_NAME], ["Nama", "NIS", "Kelas", "Status", "Metode"], ...all.map(s => { const p = payOf(s.name); return [s.name, s.nis || "-", s.kelas || "-", stInfo(s.name)[0], p ? p.method : "-"]; }));
  }
  return rows;
}
function exportReport() {
  const f = ui.exFrom || defFrom(), t = ui.exTo || defTo(); if (f > t) return toast("Tanggal awal melebihi tanggal akhir");
  const rows = reportRows(), name = "laporan-kasaku-" + f + "_sd_" + t;
  if (ui.fmt === "PDF") { printRows(rows); return toast("Pilih 'Simpan sebagai PDF' pada dialog cetak"); }
  if (ui.fmt === "CSV") dlFile(name + ".csv", csvText(rows), "text/csv", true);
  else dlFile(name + ".xls", `<html><head><meta charset="utf-8"></head><body><table border="1">${rows.map(r => "<tr>" + r.map(c => "<td>" + esc(c) + "</td>").join("") + "</tr>").join("")}</table></body></html>`, "application/vnd.ms-excel", true);
  toast("Laporan " + ui.fmt + " diunduh");
}

/* ===== HALAMAN: DETAIL TRANSAKSI ===== */
function pageDetailTx() {
  const t = data.tx.find(x => String(x.id) === String(ui.txId)); if (!t) { ui.page = "trans"; return PAGES.trans(); }
  const inc = t.type === "in", back = ui.from && PAGES[ui.from] && ui.from !== "detailTx" ? ui.from : "trans";
  return header("Detail Transaksi", "Informasi lengkap transaksi kas") + `<div class="content"><a class="link" data-go="${back}">‹ Kembali</a>
  <div class="balance" style="margin-top:12px"><span class="pill">✓ BERHASIL</span><br><br><small>TOTAL ${inc ? "PEMASUKAN" : "PENGELUARAN"}</small><strong>${rp(t.amount)}</strong><small>ID Transaksi • ${trxCode(t)}</small></div>
  <div class="card"><b style="font-size:17px">Informasi transaksi</b>${[["Jenis transaksi", inc ? "Pemasukan" : "Pengeluaran"], ["Kategori", t.cat], ["Tanggal", new Date(t.date).toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" }) + " • " + hhmm(t.date)], ["Sumber dana", t.source || "-"], ["Metode", t.method], ["Dicatat oleh", t.by || "Bendahara Sekolah"]].map(([k, v]) => `<div class="kv"><span class="muted">${k}</span><b>${esc(v)}</b></div>`).join("")}</div>
  ${t.note ? `<div class="note" style="background:var(--blue-soft);color:var(--blue);margin-top:14px"><b>CATATAN</b><br>${esc(t.note)}</div>` : ""}${t.proof ? `<p class="muted" style="margin-top:10px">Bukti terlampir: ${esc(t.proof)}</p>` : ""}
  <div class="grid2" style="margin-top:14px"><button class="btn" data-act="bukti">Unduh Bukti</button>${isAdmin() ? `<button class="btn light" data-act="edit-tx">Edit Transaksi</button>` : ""}</div></div>` + nav("trans");
}
function prefill() {
  const t = data.tx.find(x => String(x.id) === String(ui.editId)); if (!t) return;
  const s = (id, v) => { const e = document.getElementById(id); if (!e) return; if (e.tagName === "SELECT" && ![...e.options].some(o => o.value === v)) e.add(new Option(v, v)); e.value = v; };
  s("fAmount", t.amount); s("fCat", t.cat); s("fSource", t.source || ""); s("fDate", isoL(t.date)); s("fMethod", t.method); s("fNote", t.note || "");
  document.querySelector(".header h1").textContent = "Edit Transaksi"; document.querySelector("[data-act=save-admin]").textContent = "Simpan Perubahan";
}

/* ===== HALAMAN: NOTIFIKASI, PROFIL, AKTIVITAS ===== */
function pageNotif() {
  const list = myNotifs().filter(n => ui.ntab === "all" || n.kind === ui.ntab); let last = "";
  return header("Notifikasi", "Update aktivitas kas sekolah") + `<div class="content"><div class="tabs">${[["all", "Semua"], ["bayar", "Pembayaran"], ["sistem", "Sistem"]].map(([id, l]) => `<button data-act="ntab" data-v="${id}" class="${ui.ntab === id ? "active" : ""}">${l}</button>`).join("")}</div>
  <h2>Aktivitas <a data-act="read-all">Tandai dibaca</a></h2><div class="card">${list.map(n => { const g = dayLabel(n.date).toUpperCase(), h = g !== last ? `<div class="day">${(last = g)}</div>` : ""; return h + `<div class="notif ${n.warn ? "warn" : ""}" data-act="nread" data-id="${n.id}"><div class="ico">${n.icon}</div><div class="info" style="flex:1"><b>${esc(n.title)}</b><br><span class="muted">${esc(n.text)}</span><br><small class="muted">${hhmm(n.date)}</small></div>${n.read ? "" : `<i class="unread"></i>`}</div>`; }).join("") || `<p class="muted">Belum ada notifikasi.</p>`}</div></div>` + nav("home");
}
function pageProfil() {
  const u = data.session, ph = u.phone ? u.phone.slice(0, 2) + "•• •••• " + u.phone.slice(-4) : "-", mn = (g, t, d) => `<div class="row" data-go="${g}"><div class="info"><b>${t}</b><span class="muted">${d}</span></div><span class="chev">›</span></div>`;
  return header("Profil", "Kelola informasi akun Anda") + `<div class="content">
  <div class="profile-card"><div class="big">${esc(u.name[0])}</div><div><b style="font-size:20px">${esc(u.name)}</b><br><span style="color:#C3CEEA;font-size:13px">${isAdmin() ? "Administrator" : "Siswa"} • Aktif</span><br><span class="pill">✓ TERVERIFIKASI</span></div></div>
  <h2>Informasi akun</h2><div class="card"><div class="kv"><span class="muted">Nama lengkap</span><b>${esc(u.name)}</b></div><div class="kv"><span class="muted">Email</span><b>${esc(u.email || "-")}</b></div><div class="kv"><span class="muted">Telepon</span><b>${esc(ph)}</b></div><div class="kv"><span class="muted">Peran</span><b>${u.role}</b></div></div>
  <h2>Pengaturan akun</h2><div class="card">${mn("dataPribadi", "Data pribadi", "Ubah nama dan informasi akun")}<div class="row" data-act="pin"><div class="info"><b>Keamanan akun</b><span class="muted">PIN pengaman aplikasi (${data.settings.pin ? "aktif" : "nonaktif"})</span></div><span class="chev">›</span></div>${mn("aktivitas", "Riwayat aktivitas", "Perangkat yang digunakan")}</div>
  ${isAdmin() ? `<h2>Kelola sekolah</h2><div class="card">${mn("pengaturan", "Pengaturan", "Preferensi kas, tampilan, cadangan data")}${mn("kategori", "Kategori transaksi", "Atur klasifikasi arus dana")}${mn("pengguna", "Kelola pengguna", "Tim dan hak akses")}</div>` : ""}
  <button class="btn danger" data-act="logout" style="margin-top:20px">Keluar dari akun</button></div>` + nav("profil");
}
function pageDataPribadi() {
  const u = data.session, f = (l, id, v, t) => `<label class="field"><small>${l}</small><input id="${id}" type="${t || "text"}" value="${esc(v || "")}"></label>`;
  return header("Data Pribadi", "Ubah nama dan informasi akun") + `<div class="content"><a class="link" data-go="profil">‹ Kembali</a><div style="height:12px"></div>${f("NAMA LENGKAP", "dName", u.name)}${f("EMAIL", "dEmail", u.email, "email")}${f("TELEPON", "dPhone", u.phone, "tel")}<button class="btn" data-act="save-profil">Simpan Perubahan</button></div>` + nav("profil");
}
function pageAktivitas() {
  const l = data.log.filter(x => x.u === data.session.name);
  return header("Riwayat Aktivitas", "Perangkat yang digunakan") + `<div class="content"><a class="link" data-go="profil">‹ Kembali</a><div class="card" style="margin-top:12px">${l.map((x, i) => `<div class="row"><div class="avatar">◎</div><div class="info"><b>${esc(x.dev)}${i === 0 ? " • perangkat ini" : ""}</b><span class="muted">Masuk ${dayLabel(x.date)} • ${hhmm(x.date)}</span></div></div>`).join("") || `<p class="muted">Belum ada riwayat masuk.</p>`}</div></div>` + nav("profil");
}

/* ===== HALAMAN: KATEGORI, PENGGUNA, PENGATURAN, LOCK ===== */
function pageKategori() {
  const t = ui.kTab, l = data.cats[t], tot = data.cats.in.length + data.cats.out.length, amt = c => data.tx.filter(x => x.type === t && x.cat === c && monthKey(new Date(x.date)) === MONTH).reduce((a, x) => a + x.amount, 0);
  return header("Kategori Transaksi", "Atur klasifikasi arus dana sekolah") + `<div class="content"><a class="link" data-go="profil">‹ Kembali</a><div class="tabs" style="margin-top:12px">${[["in", "Pemasukan"], ["out", "Pengeluaran"]].map(([id, x]) => `<button data-act="ktab" data-v="${id}" class="${t === id ? "active" : ""}">${x}</button>`).join("")}</div>
  <div class="card" style="background:var(--blue-soft);border:0"><b style="font-size:17px">${tot} kategori aktif</b><br><span class="muted">Pengelompokan transaksi untuk laporan</span></div>
  <h2>Kategori ${t === "in" ? "pemasukan" : "pengeluaran"} <a data-act="kreorder">${ui.reorder ? "Selesai" : "Atur urutan"}</a></h2><div class="card">${l.map((c, i) => `<div class="row"><div class="avatar" style="border-radius:14px">${esc(c[0])}</div><div class="info"><b>${esc(c)}</b><span class="muted">${rp(amt(c))} bulan ini</span></div>${ui.reorder ? `<button class="btn small light" data-act="kup" data-i="${i}">▲</button><button class="btn small light" data-act="kdown" data-i="${i}">▼</button><button class="btn small danger" data-act="kdel" data-i="${i}">✕</button>` : `<span class="muted">⠿</span>`}</div>`).join("")}</div>
  <div class="note">Kategori konsisten membuat laporan lebih akurat.</div><button class="btn" data-act="kadd">+ Tambah Kategori</button></div>` + nav("profil");
}
function pagePengguna() {
  const acc = data.users.map((u, i) => [u, i]).filter(([u]) => u.acct !== false), ad = acc.filter(([u]) => u.role === "bendahara").length;
  return header("Kelola Pengguna", "Atur tim dan hak akses aplikasi") + `<div class="content"><a class="link" data-go="profil">‹ Kembali</a><div class="balance" style="margin-top:12px"><small>PENGGUNA AKTIF</small><strong>${acc.length} pengguna</strong><span class="pill">${ad} ADMIN • ${acc.length - ad} SISWA</span></div>
  <h2>Anggota tim</h2><div class="card">${acc.map(([u, i]) => `<div class="row"><div class="avatar ${u.role === "bendahara" ? "" : "out"}" style="${u.role === "bendahara" ? "background:var(--blue-soft);color:var(--blue)" : ""}">${esc(ini(u.name))}</div><div class="info"><b>${esc(u.name)}</b><span class="muted">${esc(u.email || "-")}</span><br><span class="pill ${u.role === "bendahara" ? "blue" : "green"}">${u.role === "bendahara" ? "ADMIN" : "SISWA"}</span></div><button class="btn small light" data-act="udel" data-i="${i}">Hapus</button></div>`).join("")}</div>
  <h2>Hak akses</h2><div class="card"><p class="muted" style="margin-bottom:10px">Pengaturan akses berdasarkan peran</p><b style="font-size:13px">Admin</b><div style="margin:6px 0 12px"><span class="pill blue">Lihat laporan</span> <span class="pill green">Input transaksi</span> <span class="pill orange">Verifikasi</span></div><b style="font-size:13px">Siswa</b><div style="margin-top:6px"><span class="pill green">Bayar kas</span> <span class="pill blue">Lihat riwayat</span></div></div>
  <button class="btn" data-go="tambahUser">+ Tambah Pengguna</button></div>` + nav("profil");
}
function pageTambahUser() {
  return header("Tambah Pengguna", "Daftarkan anggota tim baru") + `<div class="content"><a class="link" data-go="pengguna">‹ Kembali</a><div style="height:12px"></div><label class="field"><small>NAMA LENGKAP</small><input id="uName"></label><label class="field"><small>EMAIL</small><input id="uEmail" type="email"></label><label class="field"><small>KATA SANDI SEMENTARA (MIN. 6 KARAKTER)</small><input id="uPass" type="password" autocomplete="new-password"></label><label class="field"><small>PERAN</small><select id="uRole"><option value="siswa">Siswa</option><option value="bendahara">Bendahara (Admin)</option></select></label><button class="btn" data-act="add-user">Simpan Pengguna</button></div>` + nav("profil");
}
function pagePengaturan() {
  const s = data.settings, sw = on => `<span class="switch ${on ? "on" : ""}"></span>`, rw = (act, t, d, right) => `<div class="row" data-act="${act}"><div class="info"><b>${t}</b><span class="muted">${d}</span></div>${right || '<span class="chev">›</span>'}</div>`;
  return header("Pengaturan", "Sesuaikan preferensi kas sekolah") + `<div class="content"><a class="link" data-go="profil">‹ Kembali</a>
  <div class="profile-card" style="margin:12px 0"><div class="big">${esc(s.school[0])}</div><div style="flex:1"><b style="font-size:18px">${esc(s.school)}</b><br><span style="color:#C3CEEA;font-size:13px">Tahun ajaran ${esc(s.year)}</span></div><a class="link" style="color:#3DDC97" data-act="set-school">Edit</a></div>
  <h2>Umum</h2><div class="card">${rw("set-school", "Profil sekolah", "Nama dan identitas")}${rw("set-kas", "Nominal kas default", rp(s.kas) + " per siswa")}${rw("set-year", "Tahun ajaran", esc(s.year))}</div>
  <h2>Keamanan &amp; tampilan</h2><div class="card">${rw("pin", "PIN pengaman", "Kunci aplikasi saat dibuka", sw(s.pin))}${rw("tg-notif", "Notifikasi aplikasi", "Terima pengingat pembayaran", sw(s.notif))}${rw("tg-theme", "Mode tampilan", s.theme)}</div>
  <h2>Data</h2><div class="card">${rw("backup", "Cadangkan data kas", "Unduh file cadangan (JSON)", '<span class="link">Backup ›</span>')}${rw("restore", "Pulihkan data", "Muat file cadangan", '<span class="link">Pilih ›</span>')}</div><input type="file" id="restoreFile" class="hidden-input" accept="application/json,.json"></div>` + nav("profil");
}
function pageLock() {
  return `<div class="hero"><div class="brand"><img src="assets/kasku-logo.png" alt="KASAKU"><div><small>APLIKASI TERKUNCI</small></div></div><h1>Masukkan PIN</h1><p>Data kas dilindungi PIN di perangkat ini.</p></div><div class="sheet"><label class="field"><small>PIN</small><input id="pinIn" type="password" inputmode="numeric" maxlength="6"></label><button class="btn" data-act="unlock">Buka</button></div>`;
}

/* ===== RENDER ===== */
const PAGES = { login: pageLogin, daftar: pageDaftar, home: pageHome, trans: () => (isAdmin() ? pageList("in") : pageTrans()), keluar: () => pageList("out"), riwayat: pageTrans, formAdmin: pageFormAdmin, form: pageForm, scan: pageScan, siswa: pageSiswa, detailSiswa: pageDetailSiswa, tambahSiswa: pageTambahSiswa, bayarSiswa: pageBayarSiswa, tagihan: pageTagihan, laporan: pageLaporan, grafik: pageGrafik, export: pageExport, detailTx: pageDetailTx, notif: pageNotif, profil: pageProfil, dataPribadi: pageDataPribadi, aktivitas: pageAktivitas, kategori: pageKategori, pengguna: pagePengguna, tambahUser: pageTambahUser, pengaturan: pagePengaturan, lock: pageLock };
const ADMIN_ONLY = ["siswa", "detailSiswa", "tambahSiswa", "bayarSiswa", "tagihan", "laporan", "grafik", "export", "kategori", "pengguna", "pengaturan", "formAdmin", "keluar", "riwayat"];
function render() {
  if (data.settings.pin && !unlocked) ui.page = "lock"; else if (ui.page === "lock") ui.page = data.session ? "home" : entry();
  if (!data.session && !["login", "daftar", "lock"].includes(ui.page)) ui.page = entry();
  if (!data.session && ui.page === "login" && !hasAccount()) ui.page = "daftar";   // belum ada akun: wajib daftar dulu
  if (data.session && ADMIN_ONLY.includes(ui.page) && !isAdmin()) ui.page = "home";
  document.body.classList.toggle("dark", data.settings.theme === "Gelap");
  $app.innerHTML = PAGES[ui.page]();
  if (ui.page === "formAdmin" && ui.editId) prefill();
  window.scrollTo(0, 0);
}
function go(page) { ui.page = page; ui.editId = null; ui.q = ""; ui.fMonth = "month"; ui.fCat = "all"; ui.fMet = "all"; render(); }

/* ===== AKSI TOMBOL ===== */
const ACTIONS = {
  login() {
    const em = document.getElementById("lEmail").value.trim().toLowerCase(), pw = document.getElementById("lPass").value;
    if (!em || !pw) return toast("Isi email dan kata sandi");
    const user = data.users.find(u => u.pass && (u.email || "").toLowerCase() === em);
    if (!user || user.pass !== pwHash(em, pw)) return toast("Email atau kata sandi salah");
    data.session = user; save(); go("home");
  },
  register() {
    const v = id => document.getElementById(id).value, name = v("rName").trim(), email = v("rEmail").trim().toLowerCase(), pw = v("rPass"), role = v("rRole");
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) return toast("Isi nama dan email dengan benar");
    if (pw.length < 6) return toast("Kata sandi minimal 6 karakter");
    if (pw !== v("rPass2")) return toast("Konfirmasi kata sandi tidak sama");
    let user = data.users.find(u => (u.email || "").toLowerCase() === email);
    if (user && user.pass) return toast("Email sudah terdaftar, silakan masuk");
    // siswa yang namanya sudah ada di direktori (tanpa akun) otomatis tersambung ke datanya
    if (!user && role === "siswa") user = data.users.find(u => u.role === "siswa" && !u.pass && !u.email && u.name.toLowerCase() === name.toLowerCase());
    if (!user && data.users.some(u => u.name.toLowerCase() === name.toLowerCase())) return toast("Nama sudah terdaftar");
    if (user) { user.email = email; delete user.acct; }
    else { user = { name, email, role }; data.users.push(user); }
    user.pass = pwHash(email, pw); data.session = user; save(); go("home");
  },
  logout() { data.session = null; save(); go("login"); },
  tab(el) { ui.tab = el.dataset.v; render(); },
  ntab(el) { ui.ntab = el.dataset.v; render(); },
  fmt(el) { ui.fmt = el.dataset.v; render(); },
  rep(el) { ui.rep = el.dataset.v; render(); },
  export: exportReport,
  "read-all"() { myNotifs().forEach(n => (n.read = true)); save(); render(); },
  "add-form"(el) { ui.editId = null; ui.type = el.dataset.type; ui.from = ui.page; ui.page = isAdmin() ? "formAdmin" : "form"; render(); },
  "save-admin"() {
    const v = id => document.getElementById(id).value.trim(), inc = ui.type === "in";
    const amount = Number(v("fAmount")), source = v("fSource"), note = v("fNote"), cat = v("fCat");
    if (!amount || amount <= 0) return toast("Isi nominal dengan benar");
    if (!source) return toast(inc ? "Pilih siswa / kelas" : "Isi nama penerima");
    const file = document.getElementById("fProof").files[0];
    if (file && file.size > 5 * 1024 * 1024) return toast("Ukuran bukti maksimal 5 MB");
    const d = new Date(), [y, m, dd] = v("fDate").split("-"); d.setFullYear(+y, +m - 1, +dd);
    data.tx.push({ id: Date.now(), title: note || cat + " - " + source, type: ui.type, amount, cat, source, method: v("fMethod"), note, proof: file ? file.name : "", date: d.toISOString() });
    save(); toast(inc ? "Pemasukan disimpan" : "Pengeluaran disimpan"); go(inc ? "trans" : "keluar");
  },
  detail(el) {
    const t = data.tx.find(x => String(x.id) === el.dataset.id);
    if (t) toast(t.title + " • " + t.cat + " • " + t.method + (t.note ? " • " + t.note : "") + (t.proof ? " • bukti: " + t.proof : ""));
  },
  "save-tx"() {
    const amount = Number(document.getElementById("fAmount").value), title = document.getElementById("fTitle").value.trim();
    const method = document.getElementById("fMethod").value;
    if (!amount || amount <= 0 || !title) return toast("Isi nominal dan keterangan");
    if (!isAdmin()) return method === "QRIS" ? go("scan") : submitPayment("Tunai");
    data.tx.push({ id: Date.now(), title, type: ui.type, amount, cat: ui.type === "in" ? "Pemasukan" : "Pengeluaran", method, date: new Date().toISOString() });
    save(); toast("Transaksi disimpan"); go("trans");
  },
  "scan-done"() { submitPayment("QRIS"); },
  confirm(el) {
    const name = el.dataset.name, p = payOf(name);
    data.pay[MONTH] = data.pay[MONTH] || {};
    data.pay[MONTH][name] = { status: "lunas", method: p ? p.method : "Tunai" };
    data.tx.push({ id: Date.now(), title: "Iuran kas " + name, source: name, type: "in", amount: kas(), cat: "Kas rutin", method: data.pay[MONTH][name].method, date: new Date().toISOString() });
    addNotif(name, "bayar", "✓", "Pembayaran diterima", "Kas " + MONTH_NAME + " sudah dikonfirmasi bendahara");
    save(); toast("Pembayaran dikonfirmasi"); render();
  },
  "qris-add"() { document.getElementById("qrisFile").click(); },
  "qris-del"() { data.qris = null; save(); render(); }
};
// Murid mengirim pembayaran -> status menunggu + notifikasi ke bendahara
function submitPayment(method) {
  data.pay[MONTH] = data.pay[MONTH] || {};
  data.pay[MONTH][data.session.name] = { status: "pending", method };
  addNotif("bendahara", "bayar", "✓", "Pembayaran masuk", data.session.name + " membayar Kas " + MONTH_NAME + " via " + method + " • menunggu konfirmasi");
  addNotif(data.session.name, "bayar", "↗", "Pembayaran terkirim", "Menunggu konfirmasi bendahara");
  save(); toast("Pembayaran terkirim ke bendahara"); go("home");
}

/* ===== AKSI TAMBAHAN ===== */
const _login = ACTIONS.login, _register = ACTIONS.register;
Object.assign(ACTIONS, {
  login(el) { _login(el); logIn(); },
  register() { _register(); logIn(); },
  detail(el) { ui.txId = el.dataset.id; ui.from = ui.page; ui.page = "detailTx"; render(); },
  bukti() {
    const t = data.tx.find(x => String(x.id) === String(ui.txId)); if (!t) return;
    printRows([["BUKTI TRANSAKSI • " + data.settings.school], ["ID Transaksi", trxCode(t)], ["Tanggal", isoL(t.date) + " " + hhmm(t.date)], ["Jenis", t.type === "in" ? "Pemasukan" : "Pengeluaran"], ["Kategori", t.cat], ["Keterangan", t.title], ["Sumber dana", t.source || "-"], ["Metode", t.method], ["Nominal", rp(t.amount)], ["Catatan", t.note || "-"], ["Dicatat oleh", t.by || "Bendahara Sekolah"]]);
    toast("Pilih 'Simpan sebagai PDF' pada dialog cetak");
  },
  "edit-tx"() { const t = data.tx.find(x => String(x.id) === String(ui.txId)); if (!t) return; ui.editId = t.id; ui.type = t.type; ui.page = "formAdmin"; render(); },
  "save-admin"() {
    const v = id => document.getElementById(id).value.trim(), inc = ui.type === "in", ed = ui.editId ? data.tx.find(x => String(x.id) === String(ui.editId)) : null;
    const amount = Number(v("fAmount")), source = v("fSource"), note = v("fNote"), cat = v("fCat");
    if (!amount || amount <= 0) return toast("Isi nominal dengan benar");
    if (!source) return toast(inc ? "Pilih siswa / kelas" : "Isi nama penerima");
    const file = document.getElementById("fProof").files[0];
    if (file && file.size > 5 * 1024 * 1024) return toast("Ukuran bukti maksimal 5 MB");
    const d = new Date(), [y, m, dd] = v("fDate").split("-"); d.setFullYear(+y, +m - 1, +dd);
    const rec = { title: note || (ed ? ed.title : cat + " - " + source), type: ui.type, amount, cat, source, method: v("fMethod"), note, proof: file ? file.name : (ed ? ed.proof : ""), date: ed && isoL(ed.date) === v("fDate") ? ed.date : d.toISOString() };
    if (ed) Object.assign(ed, rec); else data.tx.push(Object.assign({ id: Date.now(), by: data.session.name }, rec));
    save(); toast(ed ? "Transaksi diperbarui" : inc ? "Pemasukan disimpan" : "Pengeluaran disimpan");
    if (ed) { ui.editId = null; ui.txId = ed.id; ui.from = "riwayat"; ui.page = "detailTx"; render(); } else go(inc ? "trans" : "keluar");
  },
  csv() {
    const q = ui.q.toLowerCase(), l = sorted().filter(t => (ui.tab === "all" || t.type === ui.tab) && (t.title + " " + t.cat + " " + t.amount).toLowerCase().includes(q));
    dlFile("riwayat-transaksi-" + MONTH + ".csv", csvText([["Tanggal", "Keterangan", "Kategori", "Metode", "Jenis", "Nominal"], ...l.map(t => [isoL(t.date), t.title, t.cat, t.method, t.type === "in" ? "Masuk" : "Keluar", t.amount])]), "text/csv", true); toast("CSV diunduh");
  },
  skls(el) { ui.sKls = el.dataset.v; render(); },
  ssort() { ui.sSort = { name: "nis", nis: "status", status: "name" }[ui.sSort]; render(); },
  sdetail(el) { ui.sel = el.dataset.name; ui.page = "detailSiswa"; render(); },
  "pay-for"(el) { ui.payName = el.dataset.name; go("bayarSiswa"); },
  pmet(el) { ui.pMet = el.dataset.v; render(); },
  gtab(el) { ui.gTab = el.dataset.v; render(); },
  part(el) { ui.exParts[+el.dataset.v] = ui.exParts[+el.dataset.v] ? 0 : 1; render(); },
  nread(el) { const n = data.notifs.find(x => String(x.id) === el.dataset.id); if (n && !n.read) { n.read = true; save(); render(); } },
  "add-siswa"() {
    const v = id => document.getElementById(id).value.trim(), name = v("sName"), nis = v("sNis"), kelas = v("sKelas");
    if (!name || !nis || !kelas) return toast("Nama, kelas, dan NIS wajib diisi");
    if (data.users.some(u => u.name.toLowerCase() === name.toLowerCase() || (u.nis && u.nis === nis))) return toast("Nama atau NIS sudah terdaftar");
    data.users.push({ name, email: "", role: "siswa", acct: false, nis, kelas, wali: v("sWali"), ta: v("sTa") }); save(); toast("Data siswa disimpan"); ui.sel = name; go("detailSiswa");
  },
  "pay-confirm"() {
    const name = document.getElementById("pSiswa").value, per = ui.pPeriod || MONTH, lbl = MONTHS.find(x => x[0] === per)[1];
    if (((data.pay[per] || {})[name] || {}).status === "lunas") return toast("Siswa sudah lunas untuk periode ini");
    const d = new Date(), [y, m, dd] = (ui.pDate || isoL(new Date())).split("-"); d.setFullYear(+y, +m - 1, +dd);
    data.pay[per] = data.pay[per] || {}; data.pay[per][name] = { status: "lunas", method: ui.pMet };
    data.tx.push({ id: Date.now(), title: "Iuran kas " + name + (per === MONTH ? "" : " (" + lbl + ")"), source: name, type: "in", amount: kas(), cat: "Kas rutin", method: ui.pMet, note: ui.pNote || "Pembayaran kas rutin", by: data.session.name, date: d.toISOString() });
    addNotif(name, "bayar", "✓", "Pembayaran diterima", "Kas " + lbl + " sudah dikonfirmasi bendahara");
    ui.pPeriod = ui.pDate = ui.pNote = ""; save(); toast("Pembayaran dikonfirmasi"); ui.sel = name; go("detailSiswa");
  },
  remind(el) { addNotif(el.dataset.name, "bayar", "!", "Pengingat kas " + MONTH_NAME, "Kas " + rp(kas()) + " belum dibayar. Batas pembayaran tanggal 10."); save(); toast("Pengingat dikirim ke " + el.dataset.name); },
  "remind-all"() {
    const l = students().filter(s => stOf(s.name) !== "lunas"); if (!l.length) return toast("Semua siswa sudah lunas");
    l.forEach(s => addNotif(s.name, "bayar", "!", "Pengingat kas " + MONTH_NAME, "Kas " + rp(kas()) + " belum dibayar. Batas pembayaran tanggal 10.")); save(); toast("Pengingat dikirim ke " + l.length + " siswa");
  },
  "save-profil"() {
    const v = id => document.getElementById(id).value.trim(), n = v("dName"), u = data.session, old = u.name; if (!n) return toast("Nama wajib diisi");
    const e = data.users.find(x => x.name === old && x.role === u.role);
    if (n !== old && data.users.some(x => x.name === n)) return toast("Nama sudah dipakai");
    [u, e].forEach(o => o && Object.assign(o, { name: n, email: v("dEmail"), phone: v("dPhone") }));
    if (n !== old) { Object.values(data.pay).forEach(m => { if (m[old]) { m[n] = m[old]; delete m[old]; } }); data.notifs.forEach(x => { if (x.to === old) x.to = n; }); data.log.forEach(x => { if (x.u === old) x.u = n; }); }
    save(); toast("Data pribadi disimpan"); go("profil");
  },
  pin() {
    if (data.settings.pin) { const p = prompt("Masukkan PIN saat ini untuk menonaktifkan:"); if (p === null) return; if (hp(p) !== data.settings.pin) return toast("PIN salah"); data.settings.pin = ""; toast("PIN dinonaktifkan"); }
    else { const p = prompt("Buat PIN (4-6 angka):"); if (p === null) return; if (!/^\d{4,6}$/.test(p)) return toast("PIN harus 4-6 angka"); data.settings.pin = hp(p); unlocked = true; toast("PIN aktif"); }
    save(); render();
  },
  unlock() { const p = document.getElementById("pinIn").value; if (hp(p) !== data.settings.pin) return toast("PIN salah"); unlocked = true; ui.page = data.session ? "home" : entry(); render(); },
  ktab(el) { ui.kTab = el.dataset.v; render(); },
  kreorder() { ui.reorder = !ui.reorder; render(); },
  kadd() { const n = (prompt("Nama kategori baru:") || "").trim(); if (!n) return; const l = data.cats[ui.kTab]; if (l.some(x => x.toLowerCase() === n.toLowerCase())) return toast("Kategori sudah ada"); l.push(n); save(); render(); },
  kup(el) { const l = data.cats[ui.kTab], i = +el.dataset.i; if (i > 0) { [l[i - 1], l[i]] = [l[i], l[i - 1]]; save(); render(); } },
  kdown(el) { const l = data.cats[ui.kTab], i = +el.dataset.i; if (i < l.length - 1) { [l[i + 1], l[i]] = [l[i], l[i + 1]]; save(); render(); } },
  kdel(el) { const l = data.cats[ui.kTab], i = +el.dataset.i; if (l.length > 1 && confirm("Hapus kategori " + l[i] + "?")) { l.splice(i, 1); save(); render(); } },
  "add-user"() {
    const v = id => document.getElementById(id).value.trim(), name = v("uName"), email = v("uEmail");
    if (!name || !email.includes("@")) return toast("Isi nama dan email dengan benar");
    if (v("uPass").length < 6) return toast("Kata sandi minimal 6 karakter");
    if (data.users.some(u => u.name.toLowerCase() === name.toLowerCase() || (u.email || "").toLowerCase() === email.toLowerCase())) return toast("Nama atau email sudah terdaftar");
    data.users.push({ name, email, role: v("uRole"), pass: pwHash(email, v("uPass")) }); save(); toast("Pengguna ditambahkan"); go("pengguna");
  },
  udel(el) {
    const u = data.users[+el.dataset.i]; if (!u) return;
    if (u.name === data.session.name && u.role === data.session.role) return toast("Akun yang sedang dipakai tidak bisa dihapus");
    if (u.role === "bendahara" && data.users.filter(x => x.role === "bendahara").length < 2) return toast("Minimal harus ada satu admin");
    if (confirm("Hapus pengguna " + u.name + "?")) { data.users.splice(+el.dataset.i, 1); save(); render(); }
  },
  "set-school"() { const n = (prompt("Nama sekolah:", data.settings.school) || "").trim(); if (n) { data.settings.school = n; save(); render(); } },
  "set-kas"() { const n = Number(prompt("Nominal kas default per siswa (Rp):", data.settings.kas)); if (n > 0) { data.settings.kas = n; save(); render(); toast("Nominal kas diperbarui"); } },
  "set-year"() { const n = (prompt("Tahun ajaran:", data.settings.year) || "").trim(); if (n) { data.settings.year = n; save(); render(); } },
  "tg-notif"() { data.settings.notif = !data.settings.notif; save(); render(); },
  "tg-theme"() { data.settings.theme = data.settings.theme === "Gelap" ? "Terang" : "Gelap"; save(); render(); },
  backup() { dlFile("kasaku-backup-" + isoL(new Date()) + ".json", JSON.stringify(data), "application/json"); toast("Cadangan diunduh"); },
  restore() { document.getElementById("restoreFile").click(); }
});
document.addEventListener("input", e => { const k = e.target.dataset && e.target.dataset.k; if (k) ui[k] = e.target.value; if (e.target.id === "sName") { document.getElementById("pvName").textContent = e.target.value || "Nama siswa"; document.getElementById("pvIni").textContent = e.target.value ? ini(e.target.value.trim()) : "?"; } if (e.target.id === "sKelas" || e.target.id === "sNis") document.getElementById("pvKls").textContent = (document.getElementById("sKelas").value || "Kelas") + " • " + (document.getElementById("sNis").value || "NIS"); });
document.addEventListener("change", e => {
  const k = e.target.dataset && e.target.dataset.k; if (k) ui[k] = e.target.value;
  if (e.target.id === "restoreFile" && e.target.files[0]) {
    const r = new FileReader(); r.onload = () => { try { const d = JSON.parse(r.result); if (!Array.isArray(d.tx) || !Array.isArray(d.users)) throw 0; data = d; migrate(); save(); toast("Data berhasil dipulihkan"); go(data.session ? "home" : "login"); } catch (x) { toast("File cadangan tidak valid"); } };
    r.readAsText(e.target.files[0]);
  }
});

/* ===== EVENT ===== */
document.addEventListener("click", e => {
  const go_ = e.target.closest("[data-go]"), act = e.target.closest("[data-act]");
  if (act && ACTIONS[act.dataset.act]) ACTIONS[act.dataset.act](act);
  else if (go_) go(go_.dataset.go);
});
document.addEventListener("input", e => {
  if (!e.target.matches("[data-q]")) return;
  ui.q = e.target.value; render();
  const box = document.querySelector("[data-q]"); box.focus(); box.setSelectionRange(ui.q.length, ui.q.length);
});
// Upload QRIS: gambar dikecilkan agar muat di localStorage
document.addEventListener("change", e => {
  if (e.target.dataset.f) { ui[e.target.dataset.f] = e.target.value; return render(); }   // filter daftar
  if (e.target.id === "fProof" && e.target.files[0]) document.getElementById("proofName").textContent = e.target.files[0].name;
  if (e.target.id !== "qrisFile" || !e.target.files[0]) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 700 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = img.width * s; c.height = img.height * s;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      data.qris = c.toDataURL("image/jpeg", 0.85); save(); toast("QRIS tersimpan"); render();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(e.target.files[0]);
});

document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches("[data-enter]")) { const b = document.querySelector(".sheet .btn"); if (b) b.click(); } });

render();
// Service worker hanya aktif di localhost / HTTPS
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("service-worker.js");
