/* ============ KONFIGURASI (ganti dengan data asli toko) ============ */
var CFG = {
  wa: "6282160400713", // nomor WhatsApp toko, format internasional tanpa tanda +
  rek: { bank: "BCA", no: "8080665548", an: "Fotokopi Fajar Putra" },
  buka: 8,
  tutup: 20,
  maxMB: 10,
  maxBerkas: 5,
};

var SVC = {
  fc: { n: "Fotokopi hitam putih", p: 300, base: 1, per: 0.12, u: "/lembar" },
  pbw: { n: "Print hitam putih", p: 500, base: 1, per: 0.1, u: "/lembar" },
  pc: { n: "Print warna", p: 1500, base: 1.5, per: 0.3, u: "/lembar" },
  jl: { n: "Jilid spiral", p: 8000, base: 6, per: 0, u: "/jilid", flat: 1 },
};
// Pilihan untuk pesan cetak online (harga cetak mengikuti SVC di atas)
var PRINT_KEYS = ["pbw", "pc"];
var PAPER = {
  a4: { n: "A4 HVS 70 gr", add: 0, mult: 1 },
  a4p: { n: "A4 HVS 80 gr", add: 50, mult: 1 },
  f4: { n: "F4 HVS 70 gr", add: 100, mult: 1 },
  a3: { n: "A3 HVS 70 gr", add: 0, mult: 2 },
};
var BIND = {
  none: { n: "Tanpa jilid", p: 0, m: 0 },
  staples: { n: "Jepit staples", p: 500, m: 1 },
  spiral: { n: "Jilid spiral", p: SVC.jl.p, m: 5 },
};
var CHK = ["Berkas final", "Format PDF", "Ukuran kertas pasti", "Warna/hitam putih jelas", "Halaman & salinan dihitung", "Jilid diputuskan", "Ada cadangan berkas", "Siap bayar"];
var STAT = {
  bayar: "Menunggu pembayaran",
  verif: "Menunggu verifikasi pembayaran",
  tunai: "Bayar tunai di kasir",
  lunas: "Pembayaran diterima, sedang dicetak",
  siap: "Siap diambil",
  batal: "Dibatalkan",
};
var STCLS = { bayar: "mid", verif: "mid", tunai: "mid", lunas: "ok", siap: "ok", batal: "bad" };

var HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
  LOAD = [2, 4, 6, 8, 10, 7, 4, 5, 9, 8, 5, 3, 2];
var KEY = "printpulse_state",
  mem = null,
  SL = [];

function defDraft() {
  return {
    chk: {},
    files: [],
    pages: 20,
    copies: 1,
    svc: "pbw",
    paper: "a4",
    side: 1,
    bind: "none",
    name: "",
    pick: "asap",
    note: "",
    ok: false,
  };
}
function def() {
  return {
    served: 14,
    issued: 21,
    avg: 4,
    ticket: null,
    upd: Date.now(),
    draft: defDraft(),
    order: null,
  };
}
function norm(o) {
  var d = defDraft();
  o.draft = o.draft || {};
  for (var k in d) if (o.draft[k] === undefined) o.draft[k] = d[k];
  if (o.order === undefined) o.order = null;
  return o;
}
function load() {
  try {
    var r = localStorage.getItem(KEY);
    if (r) return norm(JSON.parse(r));
  } catch (e) {}
  return norm(mem || def());
}
var S = load();
function persist() {
  mem = S;
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
    return true;
  } catch (e) {
    return false;
  }
}
// save: perubahan antrean (memperbarui waktu "Diperbarui")
function save() {
  S.upd = Date.now();
  persist();
  render();
}
// touch: perubahan pesanan saja
function touch() {
  persist();
  render();
}
// draftChanged: perubahan isian formulir (tanpa menimpa isian yang sedang diketik)
function draftChanged() {
  persist();
  renderSlots();
  renderOrder();
}

var $ = function (i) {
  return document.getElementById(i);
};
function pad(x) {
  return (x < 10 ? "0" : "") + x;
}
function clock(d) {
  return pad(d.getHours()) + "." + pad(d.getMinutes());
}
function clockMin(m) {
  m = Math.round(m);
  return pad(Math.floor(m / 60) % 24) + "." + pad(m % 60);
}
function plus(m) {
  return new Date(Date.now() + m * 60000);
}
function rp(x) {
  return "Rp" + x.toLocaleString("id-ID");
}
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function fmtSize(b) {
  return b >= 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";
}
function stLabel(w) {
  return w <= 3 ? "Sepi" : w <= 8 ? "Cukup ramai" : "Ramai";
}
function stCls(w) {
  return w <= 3 ? "ok" : w <= 8 ? "mid" : "bad";
}
function pickLabel(p) {
  return p == "asap"
    ? "Secepatnya (ikut antrean)"
    : "Jam " + pad(+p) + ".00 sampai " + pad(+p + 1) + ".00";
}
function waLink(msg) {
  return "https://wa.me/" + CFG.wa + "?text=" + encodeURIComponent(msg);
}
function job() {
  var s = SVC[$("svc").value],
    p = Math.max(1, parseInt($("pg").value) || 1);
  return { m: Math.ceil(s.base + s.per * p), c: s.flat ? s.p : s.p * p, s: s };
}
function waiting() {
  return S.issued - S.served;
}

/* ---------- Spesifikasi dan harga pesanan (fitur 4 dan 5) ---------- */
function spec() {
  var D = S.draft,
    s = SVC[D.svc] || SVC.pbw,
    pa = PAPER[D.paper] || PAPER.a4,
    bd = BIND[D.bind] || BIND.none;
  var pp = Math.max(1, Math.min(5000, parseInt(D.pages) || 1)),
    cp = Math.max(1, Math.min(99, parseInt(D.copies) || 1)),
    sd = +D.side === 2 ? 2 : 1,
    pgs = pp * cp,
    sheets = Math.ceil(pp / sd) * cp,
    unit = s.p * pa.mult,
    lines = [];
  lines.push({
    t: s.n + ", " + pa.n + (sd == 2 ? ", bolak-balik" : ", satu sisi"),
    q: pgs + " hlm \u00d7 " + rp(unit),
    a: pgs * unit,
  });
  if (pa.add)
    lines.push({
      t: "Tambahan kertas " + pa.n,
      q: sheets + " lembar \u00d7 " + rp(pa.add),
      a: sheets * pa.add,
    });
  if (bd.p)
    lines.push({ t: bd.n, q: cp + " set \u00d7 " + rp(bd.p), a: cp * bd.p });
  var total = 0;
  lines.forEach(function (l) {
    total += l.a;
  });
  return {
    pp: pp,
    cp: cp,
    sd: sd,
    pgs: pgs,
    sheets: sheets,
    lines: lines,
    total: total,
    minutes: Math.ceil(s.base + s.per * pgs) + cp * bd.m,
    saved: sd == 2 ? pgs - sheets : 0,
    desc:
      s.n + ", " + pa.n + ", " + (sd == 2 ? "bolak-balik" : "satu sisi") +
      ", " + pp + " hlm \u00d7 " + cp + " salinan, " + bd.n.toLowerCase(),
  };
}
function payTotal(o) {
  return o.total + (o.method && o.method != "cash" ? o.uniq || 0 : 0);
}

/* ---------- Rekomendasi waktu kunjungan (fitur 1) ---------- */
function slotsData() {
  var now = new Date(),
    hr = now.getHours(),
    nowMin = hr * 60 + now.getMinutes(),
    sp = spec(),
    tr = Math.max(0, parseInt($("tr").value) || 0),
    dl = $("dl").value,
    dlm = null,
    dlPassed = false;
  if (dl) {
    var q = dl.split(":");
    dlm = +q[0] * 60 + +q[1];
    if (dlm <= nowMin) {
      dlPassed = true;
      dlm = null;
    }
  }
  var out = [];
  HOURS.forEach(function (h, i) {
    if (h >= CFG.tutup || h < hr) return;
    var cur = h == hr,
      score = cur ? waiting() : LOAD[i],
      arrive = cur ? nowMin + tr : h * 60,
      wait = score * S.avg,
      fin = arrive + wait + sp.minutes;
    out.push({
      h: h,
      cur: cur,
      score: score,
      wait: wait,
      fin: fin,
      ok: dlm === null || fin <= dlm,
    });
  });
  return { list: out, dlm: dlm, dlPassed: dlPassed, minutes: sp.minutes, closed: !out.length };
}

function renderSlots() {
  var d = slotsData(),
    h = "",
    list = d.list.slice();
  SL = d.list;
  $("slotsub").textContent = d.dlm !== null ? "Deadline " + clockMin(d.dlm) : "Berdasarkan pola contoh";
  if (d.closed) {
    $("slots").innerHTML =
      '<div class="alert">Toko sudah tutup. Buka lagi besok pukul ' +
      pad(CFG.buka) +
      ".00. Berdasarkan pola contoh, jam lengang biasanya sekitar " +
      pad(HOURS[lowIdx()]) +
      ".00.</div>";
    return;
  }
  var okList = list.filter(function (s) {
    return s.ok;
  });
  var pool = okList.length
    ? okList.sort(function (a, b) { return a.score - b.score || a.h - b.h; }).slice(0, 3)
    : list.sort(function (a, b) { return a.fin - b.fin; }).slice(0, 1);
  if (d.dlm !== null && !okList.length)
    h +=
      '<div class="alert">Tidak ada jam hari ini yang keburu sebelum deadline ' +
      clockMin(d.dlm) +
      ". Ini yang tercepat.</div>";
  if (d.dlPassed)
    h += '<p class="mute" style="margin:0 0 8px">Jam deadline sudah lewat, rekomendasi dihitung tanpa deadline.</p>';
  pool.forEach(function (s, i) {
    var title = s.cur
      ? "Datang sekarang"
      : "Jam " + pad(s.h) + ".00 sampai " + pad(s.h + 1) + ".00";
    h +=
      '<div class="slot' + (i == 0 && okList.length ? " best" : "") + '"><div><b>' +
      title +
      '</b> <span class="pill sm ' + stCls(s.score) + '">' + stLabel(s.score) + "</span>" +
      (i == 0 && okList.length ? ' <span class="tag">Terbaik</span>' : "") +
      '<div>Tunggu <b>±' + s.wait + " mnt</b>, selesai <b>" +
      clockMin(s.fin) + "</b>" +
      (d.dlm !== null ? (s.ok ? ", keburu deadline" : ", tidak keburu deadline") : "") +
      '</div></div><button type="button" class="ghost sm" data-h="' +
      (s.cur ? "asap" : s.h) + '">Pilih</button></div>';
  });
  $("slots").innerHTML = h;
}
function lowIdx() {
  var low = -1,
    lv = 99;
  LOAD.forEach(function (v, i) {
    if (HOURS[i] >= 9 && HOURS[i] <= 19 && v < lv) {
      lv = v;
      low = i;
    }
  });
  return low;
}

/* ---------- Render utama ---------- */
function render() {
  var w = waiting(),
    wm = w * S.avg,
    cls = w <= 3 ? "ok" : w <= 8 ? "mid" : "bad";
  $("n").textContent = w;
  $("nl").textContent = w == 1 ? "orang menunggu" : "orang menunggu";
  $("pill").className = "pill " + cls;
  $("st").textContent = stLabel(w);
  $("advice").textContent = w <= 3 ? "Langsung datang saja." : "Ambil nomor online dulu.";
  $("wait").textContent = w ? "±" + wm + " mnt" : "0 mnt";
  $("serving").textContent = S.served > 0 ? "No. " + S.served : "-";
  var a = Math.floor((Date.now() - S.upd) / 60000);
  $("upd").textContent = a < 1 ? "baru saja" : a + " menit lalu";
  $("avg").value = S.avg;
  $("avgv").textContent = S.avg;
  // tiket
  var t = S.ticket,
    h = "";
  if (!t) {
    h = '<div class="ticket"><span>Nomor berikutnya</span><div class="n">' + (S.issued + 1) + '</div></div><button type="button" class="wide" id="take">Ambil nomor antrean</button>';
  } else {
    var ahead = t - S.served - 1;
    h = '<div class="ticket"><span>Nomor kamu</span><div class="n">' + t + "</div>" +
      (ahead <= 0 ? "<b>Giliranmu, ke kasir.</b>" : "<b>Dipanggil ±" + clock(plus(ahead * S.avg)) + "</b><div>" + ahead + " antrean di depanmu</div>") + "</div>";
    if (ahead > 0 && ahead <= 2) h += '<div class="alert">Berangkat sekarang.</div>';
    if (!(S.order && S.order.ticket == t && S.order.status != "batal"))
      h += '<button type="button" class="ghost wide" id="cancel">Batalkan nomor</button>';
  }
  $("tbox").innerHTML = h;
  if ($("take"))
    $("take").onclick = function () {
      S.issued++;
      S.ticket = S.issued;
      save();
    };
  if ($("cancel"))
    $("cancel").onclick = function () {
      S.ticket = null;
      save();
    };
  // status toko
  var hh = new Date().getHours(),
    open = hh >= CFG.buka && hh < CFG.tutup;
  $("openstat").textContent = open
    ? "Buka sekarang"
    : "Tutup, buka lagi " + pad(CFG.buka) + ".00";
  calc();
  renderSlots();
  renderOrder();
}

function calc() {
  var j = job(),
    w = waiting() * S.avg,
    fin = Math.max(0, w) + j.m;
  $("est").innerHTML = "Biaya <b>" + rp(j.c) + "</b> · selesai ±<b>" + clock(plus(fin)) + "</b>";
  var dl = $("dl").value,
    tr = Math.max(0, parseInt($("tr").value) || 0);
  if (!dl) {
    $("plan").textContent = "Isi jam deadline dulu.";
    return;
  }
  var p = dl.split(":"),
    d = new Date();
  d.setHours(+p[0], +p[1], 0, 0);
  var total = Math.max(tr, w) + j.m,
    done = plus(total),
    slack = Math.round((d - done) / 60000),
    leave = new Date(d.getTime() - (10 + total) * 60000);
  var msg = slack >= 15 ? "Aman" : slack >= 0 ? "Mepet" : "Berisiko telat",
    col = slack >= 15 ? "var(--ok)" : slack >= 0 ? "var(--mid)" : "var(--bad)";
  $("plan").innerHTML = '<b style="color:' + col + '">' + msg + "</b>. Selesai ±<b>" + clock(done) + "</b>, berangkat paling lambat <b>" + clock(leave) + "</b>.";
}

function chart() {
  var max = Math.max.apply(null, LOAD),
    hr = new Date().getHours(),
    low = lowIdx();
  $("bestsub").textContent = "Paling lengang ±" + pad(HOURS[low]) + ".00 (hijau). Biru: sekarang.";
  $("bars").innerHTML = HOURS.map(function (x, i) {
    return (
      '<div class="' +
      (x == hr ? "now" : i == low ? "low" : "") +
      '"><span style="height:' +
      Math.round((LOAD[i] / max) * 100) +
      '%"></span>' +
      x +
      "</div>"
    );
  }).join("");
}

/* ---------- Pesan cetak: render isian, rincian, ringkasan ---------- */
var step = 1;
function showStep() {
  var has = !!S.order;
  document.querySelectorAll("[data-pane]").forEach(function (p) { p.hidden = +p.dataset.pane != step; });
  $("back").hidden = step == 1;
  $("fwd").hidden = step == 3;
  $("o-send").hidden = step != 3;
  [].forEach.call($("steps").children, function (li, i) {
    li.className = i == (has ? 3 : step - 1) ? "on" : "";
  });
}
function goStep(n) {
  if (n > 1 && !S.draft.files.length) {
    $("uperr").textContent = "Unggah berkas dulu.";
    return;
  }
  step = n;
  $("o-err").hidden = true;
  showStep();
  $("pesan").scrollIntoView();
}
function showTab(t) {
  ["v-antrean", "pesan", "v-info"].forEach(function (id) { $(id).hidden = id.replace("v-", "") != t; });
  document.querySelectorAll("[data-tab]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.tab == t); });
}
function renderOrder() {
  var D = S.draft,
    sp = spec(),
    has = !!S.order;
  $("draftset").hidden = has;
  showStep();
  $("odone").hidden = !has;
  $("pay").hidden = !has;

  // checklist
  var n = 0;
  CHK.forEach(function (c, i) {
    if (D.chk[i]) n++;
  });
  $("chkbar").style.width = Math.round((n / CHK.length) * 100) + "%";
  $("chkp").textContent = n + "/" + CHK.length;

  // daftar berkas
  var fh = "",
    sum = 0,
    anyPages = false,
    anyNoPages = false;
  D.files.forEach(function (f, i) {
    if (f.pages) {
      sum += f.pages;
      anyPages = true;
    } else anyNoPages = true;
    fh +=
      '<li><span class="fn">' + esc(f.name) + '</span><span class="mute">' +
      fmtSize(f.size) + (f.pages ? ", sekitar " + f.pages + " hlm" : "") +
      '</span><button type="button" class="ghost sm" data-rm="' + i +
      '" aria-label="Hapus ' + esc(f.name) + '">Hapus</button></li>';
  });
  $("flist").innerHTML = fh;
  var hint = "";
  if (anyPages) {
    hint = "PDF: ±<b>" + sum + "</b> halaman.";
    if (sum != parseInt(D.pages))
      hint += ' <button type="button" class="ghost sm" id="usepg">Pakai angka ini</button>';
    if (anyNoPages) hint += " Berkas lain isi manual.";
  } else if (D.files.length) {
    hint = "Jumlah halaman tidak terbaca otomatis. Isi di langkah 2.";
  }
  $("pghint").innerHTML = hint;

  // rincian harga
  var bh = "<table><thead><tr><th>Rincian</th><th>Jumlah</th></tr></thead><tbody>";
  sp.lines.forEach(function (l) {
    bh += "<tr><td>" + esc(l.t) + '<div class="mute">' + esc(l.q) + "</div></td><td>" + rp(l.a) + "</td></tr>";
  });
  bh += '<tr class="tot"><td>Total</td><td>' + rp(sp.total) + "</td></tr></tbody></table>";
  if (sp.saved)
    bh += '<p class="mute" style="margin:8px 0 0">Bolak-balik menghemat ' + sp.saved + " lembar kertas.</p>";
  $("bill").innerHTML = bh;
  var fin = Math.max(0, waiting() * S.avg) + sp.minutes;
  $("bar-total").textContent = rp(sp.total);
  $("bar-time").textContent = "Selesai ±" + clock(plus(fin)) + " (" + fin + " mnt)";

  // ringkasan konfirmasi
  $("o-sum").innerHTML =
    "<b>" + D.files.length + " berkas</b> \u00b7 " + esc(sp.desc) + "<br>Total <b>" + rp(sp.total) + "</b>";

  // pilihan rencana datang
  var opts = [["asap", pickLabel("asap")]];
  SL.forEach(function (s) {
    if (!s.cur) opts.push([String(s.h), pickLabel(s.h) + " (" + stLabel(s.score).toLowerCase() + ")"]);
  });
  var sig = opts.map(function (o) { return o[0] + o[1]; }).join("|");
  var sel = $("o-pick");
  if (sel.getAttribute("data-sig") != sig) {
    sel.innerHTML = opts.map(function (o) { return '<option value="' + o[0] + '">' + esc(o[1]) + "</option>"; }).join("");
    sel.setAttribute("data-sig", sig);
  }
  if (!opts.some(function (o) { return o[0] == String(D.pick); })) D.pick = "asap";
  sel.value = String(D.pick);

  renderReceipt();
  renderPay();
  renderOfficer();
}

function orderMsg(o) {
  var m = [
    "Halo Fotokopi Fajar Putra, saya mau konfirmasi pesanan cetak dari PRINTPULSE.",
    "Kode: " + o.code,
    "Nama: " + o.name,
    "Nomor antrean: " + o.ticket,
    "Dokumen: " + o.files.join(", "),
    "Spesifikasi: " + o.desc,
    "Total: " + rp(payTotal(o)),
    "Rencana datang: " + o.pick,
  ];
  if (o.note) m.push("Catatan: " + o.note);
  m.push("Berkas aslinya saya kirim lewat chat ini.");
  return m.join("\n");
}

function renderReceipt() {
  var o = S.order;
  if (!o) return;
  var ahead = o.ticket - S.served - 1,
    st = o.status,
    h = '<h2>Pesanan terkirim</h2><span class="pill ' + STCLS[st] + '">' + esc(STAT[st]) + "</span>";
  h += '<div class="stats"><div><span>Nomor antrean</span><b class="huge">' + o.ticket + "</b></div><div><span>Kode pesanan</span><b>" + esc(o.code) +
    "</b></div><div><span>Total</span><b>" + rp(payTotal(o)) + "</b></div><div><span>Estimasi dipanggil</span><b>" +
    (st == "batal" ? "-" : ahead > 0 ? clock(plus(ahead * S.avg)) : "Sekarang") + "</b></div></div>";
  h += "<details><summary>Detail pesanan</summary>";
  [["Pemesan", o.name], ["Berkas", o.files.join(", ")], ["Cetak", o.desc], ["Jam datang", o.pick], ["Catatan", o.note]].forEach(function (r) {
    if (r[1]) h += '<div class="kv"><span>' + r[0] + "</span><b>" + esc(r[1]) + "</b></div>";
  });
  h += "</details>";

  if (st != "batal") {
    var cur = { bayar: 1, verif: 1, tunai: 1, lunas: 2, siap: 4 }[st];
    var T = ["Pesanan dikirim", "Pembayaran", "Dicetak", "Siap diambil"];
    h += '<ol class="track" aria-label="Tahapan pesanan">';
    T.forEach(function (t, i) {
      h += '<li class="' + (i < cur ? "done" : i == cur ? "cur" : "") + '"><span></span>' + t + "</li>";
    });
    h += "</ol>";
  }
  h += '<p class="mute">Kirim berkas asli lewat WhatsApp.</p><div class="row">';
  h += '<a class="btn wa" target="_blank" rel="noopener" href="' + esc(waLink(orderMsg(o))) + '">Kirim berkas via WhatsApp</a>';
  if (st == "bayar" || st == "verif" || st == "tunai")
    h += '<button type="button" class="ghost" data-act="cancel">Batalkan pesanan</button>';
  if (st == "siap" || st == "batal")
    h += '<button type="button" data-act="new">Buat pesanan baru</button>';
  h += "</div>";
  $("odone").innerHTML = h;
}

function renderPay() {
  var o = S.order;
  if (!o) return;
  var m = o.method,
    st = o.status,
    due = payTotal(o),
    rb = document.getElementsByName("pm");
  for (var i = 0; i < rb.length; i++) rb[i].checked = rb[i].value == m;
  $("p-form").hidden = st != "bayar";
  $("p-rej").hidden = !(o.rejected && st == "bayar");
  $("pm-tf").hidden = m != "tf";
  $("pm-cash").hidden = m != "cash";
  $("p-proofbox").hidden = !(m == "tf" || m == "qr");
  $("p-send").textContent = m == "cash" ? "Pilih bayar tunai" : "Kirim bukti";
  $("p-pick").textContent = o.proof ? "Ganti bukti transfer" : "Unggah bukti transfer";
  $("p-shown").innerHTML = o.proof
    ? proofHTML(o) + '<button type="button" class="ghost sm" data-act="rmproof">Hapus bukti</button>'
    : "";
  $("p-wa").href = waLink(
    "Halo Fotokopi Fajar Putra, saya sudah membayar pesanan " + o.code + " sebesar " + rp(due) + ". Bukti bayar saya lampirkan di chat ini."
  );
  $("p-amt").innerHTML =
    '<div class="mute">Total yang dibayar</div><div class="amt">' + rp(due) + "</div>" +
    (o.uniq && m && m != "cash" ? '<div class="mute">Termasuk kode unik ' + rp(o.uniq) + "</div>" : "");
  var s = "";
  var txt = {
    verif: "Bukti terkirim, menunggu verifikasi.",
    tunai: "Bayar di kasir, sebutkan kode " + o.code + ".",
    lunas: "Pembayaran diterima, sedang dicetak.",
    siap: "Siap diambil di kasir.",
    batal: "Pesanan dibatalkan.",
  }[st];
  if (txt) s = "<p><b>" + esc(txt) + "</b></p>";
  if (m != "cash" && o.proof && st != "bayar" && st != "batal") s += proofHTML(o);
  if (st == "verif" || st == "tunai")
    s += '<div class="row"><button type="button" class="ghost sm" data-act="change">Ubah cara bayar</button></div>';
  $("p-state").innerHTML = s;
}

function renderOfficer() {
  var o = S.order;
  $("ofc-info").textContent = o
    ? o.code + " a.n. " + o.name + ", " + STAT[o.status] + ", " + rp(payTotal(o))
    : "Belum ada pesanan online.";
  $("ofc-proof").innerHTML = o && o.proof && o.method != "cash" ? proofHTML(o) : "";
  $("o-paid").disabled = !o || ["bayar", "verif", "tunai"].indexOf(o.status) < 0;
  $("o-rej").disabled = !o || o.status != "verif";
  $("o-ready").disabled = !o || o.status != "lunas";
}

/* ---------- Aksi: berkas, checklist, pesanan, pembayaran ---------- */
function syncInputs() {
  var D = S.draft;
  $("f-svc").value = D.svc;
  $("f-paper").value = D.paper;
  $("f-pages").value = D.pages;
  $("f-copies").value = D.copies;
  $("f-side").value = String(D.side);
  $("f-bind").value = D.bind;
  $("o-name").value = D.name;
  $("o-note").value = D.note;
  $("o-ok").checked = !!D.ok;
  var cb = $("chk").getElementsByTagName("input");
  for (var i = 0; i < cb.length; i++) cb[i].checked = !!D.chk[i];
}
function readDraft() {
  var D = S.draft;
  D.svc = $("f-svc").value;
  D.paper = $("f-paper").value;
  D.pages = $("f-pages").value;
  D.copies = $("f-copies").value;
  D.side = +$("f-side").value;
  D.bind = $("f-bind").value;
  D.name = $("o-name").value;
  D.pick = $("o-pick").value;
  D.note = $("o-note").value;
  D.ok = $("o-ok").checked;
}

function countPdf(file, cb) {
  try {
    var r = new FileReader();
    r.onload = function () {
      var n = 0;
      try {
        var txt = new TextDecoder("latin1").decode(new Uint8Array(r.result));
        var m = txt.match(/\/Type\s*\/Page(?![A-Za-z])/g);
        n = m ? m.length : 0;
      } catch (e) {}
      cb(n || null);
    };
    r.onerror = function () {
      cb(null);
    };
    r.readAsArrayBuffer(file);
  } catch (e) {
    cb(null);
  }
}
function addFiles(list) {
  var D = S.draft,
    msgs = [],
    okExt = /\.(pdf|docx?|pptx?|jpe?g|png)$/i;
  Array.prototype.slice.call(list).forEach(function (f) {
    if (D.files.length >= CFG.maxBerkas) {
      msgs.push("Maksimal " + CFG.maxBerkas + " berkas per pesanan.");
      return;
    }
    if (!okExt.test(f.name)) {
      msgs.push(f.name + ": format tidak didukung.");
      return;
    }
    if (f.size > CFG.maxMB * 1048576) {
      msgs.push(f.name + ": lebih dari " + CFG.maxMB + " MB.");
      return;
    }
    if (D.files.some(function (x) { return x.name == f.name && x.size == f.size; })) return;
    var rec = { name: f.name, size: f.size, pages: null };
    D.files.push(rec);
    if (/\.pdf$/i.test(f.name))
      countPdf(f, function (n) {
        rec.pages = n;
        draftChanged();
      });
  });
  $("uperr").textContent = msgs.join(" ");
  draftChanged();
}

function sendOrder() {
  var D = S.draft,
    sp = spec(),
    err = [];
  readDraft();
  if (!D.files.length) err.push("Unggah berkas di langkah 1.");
  if (!D.name.trim()) err.push("Isi nama pemesan.");
  if (!D.ok) err.push("Centang persetujuan.");
  if (err.length) {
    $("o-err").textContent = err.join(" ");
    $("o-err").hidden = false;
    return;
  }
  $("o-err").hidden = true;
  if (!S.ticket) {
    S.issued++;
    S.ticket = S.issued;
  }
  S.order = {
    code: "PP-" + (1000 + Math.floor(Math.random() * 9000)),
    name: D.name.trim(),
    note: D.note.trim(),
    pick: pickLabel(D.pick),
    files: D.files.map(function (f) { return f.name; }),
    desc: sp.desc,
    total: sp.total,
    ticket: S.ticket,
    status: "bayar",
    method: null,
    uniq: 0,
    proof: null,
    rejected: false,
    at: Date.now(),
  };
  save();
  $("odone").scrollIntoView({ behavior: "smooth", block: "start" });
}

function newOrder() {
  var o = S.order;
  if (o && o.status == "siap" && S.ticket == o.ticket) S.ticket = null;
  var keep = o ? { name: o.name } : { name: "" };
  step = 1;
  S.order = null;
  S.draft = defDraft();
  S.draft.name = keep.name;
  syncInputs();
  save();
  $("pesan").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------- Bukti transfer ---------- */
function proofHTML(o) {
  var h = '<p class="mute">Bukti: ' + esc(o.proof) + "</p>";
  if (!o.proofData) return h;
  if (/^data:image\//.test(o.proofData))
    return h + '<img class="prev" alt="Bukti transfer" src="' + esc(o.proofData) + '">';
  return h + '<p><a download="' + esc(o.proof) + '" href="' + esc(o.proofData) + '">Unduh PDF bukti</a></p>';
}
function clearProof(o) {
  o.proof = null;
  o.proofData = null;
}
function proofError(msg) {
  $("p-err").textContent = msg;
  $("p-err").hidden = false;
}
// Gambar diperkecil (sisi terpanjang 1000 px) supaya muat di localStorage
function shrinkImage(file, cb) {
  var url = URL.createObjectURL(file),
    img = new Image();
  img.onload = function () {
    var k = Math.min(1, 1000 / Math.max(img.width, img.height)),
      c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * k));
    c.height = Math.max(1, Math.round(img.height * k));
    var x = c.getContext("2d");
    x.fillStyle = "#fff";
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    cb(c.toDataURL("image/jpeg", 0.75));
  };
  img.onerror = function () {
    URL.revokeObjectURL(url);
    cb(null);
  };
  img.src = url;
}
function addProof(f) {
  if (!f || !S.order || S.order.status != "bayar") return;
  var pdf = /\.pdf$/i.test(f.name),
    code = S.order.code;
  if (!/\.(jpe?g|png|pdf)$/i.test(f.name)) return proofError("Bukti harus JPG, PNG, atau PDF.");
  if (f.size > (pdf ? 1 : CFG.maxMB) * 1048576)
    return proofError("Ukuran terlalu besar. Maksimal " + (pdf ? 1 : CFG.maxMB) + " MB.");
  function done(data) {
    var o = S.order;
    if (!o || o.code != code || o.status != "bayar") return;
    if (!data) return proofError("Berkas tidak bisa dibaca. Coba berkas lain.");
    var oldName = o.proof,
      oldData = o.proofData;
    o.proof = f.name;
    o.proofData = data;
    o.rejected = false;
    if (!persist()) {
      o.proof = oldName;
      o.proofData = oldData;
      return proofError("Penyimpanan browser penuh atau diblokir. Bukti tidak tersimpan.");
    }
    $("p-err").hidden = true;
    render();
  }
  if (!pdf) return shrinkImage(f, done);
  var r = new FileReader();
  r.onload = function () { done(r.result); };
  r.onerror = function () { done(null); };
  r.readAsDataURL(f);
}

function paySubmit() {
  var o = S.order,
    err = $("p-err");
  if (!o) return;
  if (!o.method) {
    err.textContent = "Pilih cara bayar dulu.";
    err.hidden = false;
    return;
  }
  if (o.method != "cash" && !o.proof) {
    err.textContent = "Unggah bukti bayar dulu, atau pilih tunai di kasir.";
    err.hidden = false;
    return;
  }
  err.hidden = true;
  o.status = o.method == "cash" ? "tunai" : "verif";
  o.rejected = false;
  touch();
}

(function init() {
  var o = "";
  for (var k in SVC) o += '<option value="' + k + '">' + SVC[k].n + "</option>";
  $("svc").innerHTML = o;
  var r = "";
  for (var k2 in SVC)
    r += "<tr><td>" + SVC[k2].n + "</td><td>" + rp(SVC[k2].p) + SVC[k2].u + "</td></tr>";
  $("prices").innerHTML = r;

  // pilihan spesifikasi
  $("f-svc").innerHTML = PRINT_KEYS.map(function (k) {
    return '<option value="' + k + '">' + SVC[k].n + " (" + rp(SVC[k].p) + "/hlm)</option>";
  }).join("");
  var po = "";
  for (var pk in PAPER) {
    var p = PAPER[pk];
    po += '<option value="' + pk + '">' + p.n +
      (p.add ? " (+" + rp(p.add) + "/lembar)" : p.mult > 1 ? " (harga cetak " + p.mult + "\u00d7)" : "") + "</option>";
  }
  $("f-paper").innerHTML = po;
  var bo = "";
  for (var bk in BIND)
    bo += '<option value="' + bk + '">' + BIND[bk].n + (BIND[bk].p ? " (" + rp(BIND[bk].p) + "/set)" : "") + "</option>";
  $("f-bind").innerHTML = bo;

  // checklist
  $("chk").innerHTML = CHK.map(function (c, i) {
    return '<label class="check"><input type="checkbox" data-i="' + i + '" /><span>' + c + "</span></label>";
  }).join("");
  $("chk").addEventListener("change", function (e) {
    var i = e.target.getAttribute("data-i");
    if (i === null) return;
    S.draft.chk[i] = e.target.checked;
    draftChanged();
  });

  // informasi layanan dan rekening
  $("wa-main").href = waLink("Halo Fotokopi Fajar Putra, saya mau tanya soal layanan cetak.");
  $("bk-bank").textContent = CFG.rek.bank;
  $("bk-no").textContent = CFG.rek.no;
  $("bk-an").textContent = CFG.rek.an;
  document.querySelector("[data-copy]").setAttribute("data-copy", CFG.rek.no);

  syncInputs();

  // isian formulir
  ["f-svc", "f-paper", "f-pages", "f-copies", "f-side", "f-bind", "o-name", "o-pick", "o-note", "o-ok"].forEach(function (id) {
    $(id).addEventListener("input", function () {
      readDraft();
      draftChanged();
    });
    $(id).addEventListener("change", function () {
      readDraft();
      draftChanged();
    });
  });

  // unggah berkas
  $("f-file").addEventListener("change", function () {
    addFiles(this.files);
    this.value = "";
  });
  var drop = $("drop");
  ["dragenter", "dragover"].forEach(function (ev) {
    drop.addEventListener(ev, function (e) {
      e.preventDefault();
      drop.classList.add("over");
    });
  });
  ["dragleave", "drop"].forEach(function (ev) {
    drop.addEventListener(ev, function (e) {
      e.preventDefault();
      drop.classList.remove("over");
    });
  });
  drop.addEventListener("drop", function (e) {
    if (e.dataTransfer && e.dataTransfer.files) addFiles(e.dataTransfer.files);
  });
  $("flist").addEventListener("click", function (e) {
    var i = e.target.getAttribute("data-rm");
    if (i === null) return;
    S.draft.files.splice(+i, 1);
    draftChanged();
  });
  $("pghint").addEventListener("click", function (e) {
    if (e.target.id != "usepg") return;
    var sum = 0;
    S.draft.files.forEach(function (f) { sum += f.pages || 0; });
    S.draft.pages = sum;
    syncInputs();
    draftChanged();
  });

  // rekomendasi waktu
  $("slots").addEventListener("click", function (e) {
    var h = e.target.getAttribute("data-h");
    if (h === null) return;
    S.draft.pick = h;
    syncInputs();
    draftChanged();
    $("slotmsg").textContent = "Dipilih: " + pickLabel(h) + ".";
  });
  ["dl", "tr"].forEach(function (i) {
    $(i).addEventListener("input", renderSlots);
  });

  $("fwd").onclick = function () { goStep(step + 1); };
  $("back").onclick = function () { goStep(step - 1); };
  document.querySelectorAll("[data-tab]").forEach(function (b) {
    b.onclick = function () { showTab(b.dataset.tab); };
  });
  // konfirmasi pesanan
  $("o-send").onclick = sendOrder;
  $("odone").addEventListener("click", function (e) {
    var a = e.target.getAttribute("data-act");
    if (a == "new") newOrder();
    if (a == "cancel" && S.order && window.confirm("Batalkan pesanan " + S.order.code + "?")) {
      if (S.ticket == S.order.ticket) S.ticket = null;
      S.order.status = "batal";
      save();
    }
  });

  // pembayaran
  var rb = document.getElementsByName("pm");
  for (var i = 0; i < rb.length; i++)
    rb[i].addEventListener("change", function () {
      if (!S.order) return;
      S.order.method = this.value;
      if (this.value != "cash" && !S.order.uniq) S.order.uniq = 11 + Math.floor(Math.random() * 89);
      $("p-err").hidden = true;
      touch();
    });
  $("p-proof").addEventListener("change", function () {
    addProof(this.files[0]);
    this.value = "";
  });
  var pd = $("p-drop");
  ["dragenter", "dragover", "dragleave", "drop"].forEach(function (ev) {
    pd.addEventListener(ev, function (e) {
      e.preventDefault();
      pd.classList.toggle("over", ev == "dragenter" || ev == "dragover");
      if (ev == "drop" && e.dataTransfer) addProof(e.dataTransfer.files[0]);
    });
  });
  $("p-send").onclick = paySubmit;
  $("pay").addEventListener("click", function (e) {
    var c = e.target.getAttribute("data-copy");
    if (c) {
      try {
        navigator.clipboard.writeText(c);
        e.target.textContent = "Tersalin";
        setTimeout(function () {
          e.target.textContent = "Salin";
        }, 1500);
      } catch (x) {}
    }
    if (e.target.getAttribute("data-act") == "rmproof" && S.order) {
      clearProof(S.order);
      touch();
    }
    if (e.target.getAttribute("data-act") == "change" && S.order) {
      S.order.status = "bayar";
      touch();
    }
  });

  // mode petugas
  $("next").onclick = function () {
    if (S.served < S.issued) {
      S.served++;
      save();
    }
  };
  $("walk").onclick = function () {
    S.issued++;
    save();
  };
  $("rush").onclick = function () {
    S.issued += 10;
    save();
  };
  $("reset").onclick = function () {
    S = def();
    step = 1;
    syncInputs();
    save();
  };
  $("avg").oninput = function () {
    S.avg = +this.value;
    save();
  };
  $("o-paid").onclick = function () {
    if (S.order) {
      S.order.status = "lunas";
      touch();
    }
  };
  $("o-rej").onclick = function () {
    if (S.order) {
      S.order.status = "bayar";
      S.order.rejected = true;
      clearProof(S.order);
      touch();
    }
  };
  $("o-ready").onclick = function () {
    if (S.order) {
      S.order.status = "siap";
      touch();
    }
  };

  var th = document.documentElement,
    dark = false;
  $("theme").onclick = function () {
    dark = !dark;
    th.setAttribute("data-theme", dark ? "dark" : "light");
    this.textContent = dark ? "Mode terang" : "Mode gelap";
  };
  window.addEventListener("storage", function (e) {
    if (e.key == KEY) {
      S = load();
      syncInputs();
      render();
    }
  });
  setInterval(render, 30000);
  chart();
  render();
})();
