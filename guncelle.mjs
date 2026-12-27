// Bakır fiyatını günceller; bekleyen GitHub formlarındaki (issue) zamları kaydeder.
import fs from 'node:fs';
const KAYNAK = 'https://www.westmetall.com/en/markdaten.php?action=table&field=';
const AYLAR = 'January February March April May June July August September October November December'.split(' ');
const DOSYA = process.env.VERI || 'veri.json';
const bugun = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
const gunEkle = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);

const yillar = {};
async function yil(alan, y) {
  const k = alan + y; if (yillar[k]) return yillar[k];
  const r = await fetch(`${KAYNAK}${alan}&year=${y}`, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error('Fiyat kaynağına ulaşılamadı.');
  const html = await r.text(), o = {};
  for (const m of html.matchAll(/<td[^>]*>\s*(\d{1,2})\. (\w+) (\d{4})\s*<\/td>\s*<td[^>]*>\s*([\d.,]+)\s*<\/td>/g)) {
    const ay = AYLAR.indexOf(m[2]) + 1, x = Number(m[4].replace(/,/g, ''));
    if (ay && x > 0) o[`${m[3]}-${String(ay).padStart(2, '0')}-${m[1].padStart(2, '0')}`] = x;
  }
  return yillar[k] = o;
}
// Bakır ve parite aynı günden; o gün yoksa en fazla 10 gün geriye gidilir.
async function fiyat(tarih) {
  for (let i = 0; i <= 10; i++) {
    const g = gunEkle(tarih, -i), usd = (await yil('LME_Cu_cash', g.slice(0, 4)))[g], eur = usd && (await yil('Euro_EZB', g.slice(0, 4)))[g];
    if (usd > 1000 && usd < 100000 && eur > .5 && eur < 2.5) return { gun: g, usd, eur };
  }
  throw new Error('Bu tarih için bakır fiyatı bulunamadı.');
}

const tr = d => d.split('-').reverse().join('.');
function form(govde) {
  const al = ad => (govde.replace(/\r/g, '').match(new RegExp(`### ${ad}[^\\n]*\\n+([^\\n#]*)`))?.[1] || '').trim();
  const t = al('Zam tarihi'), a = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  const tarih = a ? `${a[3]}-${a[2].padStart(2, '0')}-${a[1].padStart(2, '0')}` : t;
  if (!/^\d{4}-\d\d-\d\d$/.test(tarih) || isNaN(Date.parse(tarih)) || gunEkle(tarih, 0) !== tarih) throw new Error('Tarih anlaşılamadı. Örnek: 20.01.2026');
  if (tarih > bugun) throw new Error('Gelecek bir tarih girilemez.');
  return { tarih, oran: al('Zam oranı').replace(/[\s%]/g, '').replace(',', '.'), islem: al('İşlem').toLocaleLowerCase('tr') };
}

// Sayfadaki şifreli girişin anahtarı. Yalnızca şifreyle açılabilen metin saklanır.
function anahtar(govde) {
  const a = JSON.parse(govde.match(/\{[^}]*\}/)?.[0] || '{}'), b64 = /^[A-Za-z0-9+/]{16,600}={0,2}$/;
  if (![a.tuz, a.iv, a.veri].every(x => typeof x === 'string' && b64.test(x))) throw new Error('Anahtar anlaşılamadı.');
  return { tuz: a.tuz, iv: a.iv, veri: a.veri };
}

async function uygula(v, f) {
  const bas = v.kayit.find(r => r.bas), eski = v.kayit.find(r => !r.bas && r.tarih === f.tarih);
  if (f.islem === 'sil') {
    if (!eski) throw new Error('Bu tarihte kayıtlı zam yok.');
    v.kayit = v.kayit.filter(r => r !== eski); return `${tr(f.tarih)} zammı silindi.`;
  }
  if (f.islem === 'başlangıç') {
    if (v.kayit.some(r => !r.bas && r.tarih < f.tarih)) throw new Error('Başlangıç, kayıtlı zamlardan sonra olamaz.');
    Object.assign(bas, { tarih: f.tarih }, await fiyat(f.tarih)); return `Başlangıç tarihi ${tr(f.tarih)} oldu.`;
  }
  if (f.islem !== 'zam') throw new Error('İşlem alanına zam, sil veya başlangıç yazın.');
  const pct = Number(f.oran);
  if (!f.oran || !isFinite(pct) || pct <= -100 || pct > 1000) throw new Error('Zam oranı anlaşılamadı. Örnek: 12,5');
  if (f.tarih < bas.tarih) throw new Error(`Zam tarihi başlangıçtan (${tr(bas.tarih)}) önce olamaz.`);
  if (eski) { eski.pct = pct; return `${tr(f.tarih)} zammı %${String(pct).replace('.', ',')} olarak düzeltildi.`; }
  const p = await fiyat(f.tarih); v.kayit.push({ tarih: f.tarih, bas: false, pct, ...p });
  return `${tr(f.tarih)} için %${String(pct).replace('.', ',')} zam kaydedildi. Bakır: ${p.usd.toLocaleString('tr-TR')} USD/ton (${tr(p.gun)}).`;
}

const v = JSON.parse(fs.readFileSync(DOSYA, 'utf8'));
// Bekleyen bütün formlar sırayla işlenir: [{number, title, body}]
const formlar = process.env.FORMLAR ? JSON.parse(fs.readFileSync(process.env.FORMLAR, 'utf8')) : [], cevap = [];
for (const f of formlar.sort((a, b) => a.number - b.number)) {
  let m; try {
    if (f.title?.startsWith('Sayfa anahtarı')) { v.anahtar = anahtar(f.body || ''); m = 'Şifreli giriş açıldı.'; }
    else m = await uygula(v, form(f.body || ''));
  } catch (e) { m = 'Kaydedilmedi: ' + e.message; }
  console.log(m); cevap.push(`${f.number}\t${m}\n`);
}
if (process.env.CEVAP) fs.writeFileSync(process.env.CEVAP, cevap.join(''));
// Kaynağa ulaşılamazsa eski fiyat kalır, site çalışmaya devam eder.
try {
  v.son = await fiyat(bugun);
  for (const r of v.kayit) if (r.gun !== r.tarih && r.tarih >= gunEkle(bugun, -7)) { const p = await fiyat(r.tarih); if (p.gun > r.gun) Object.assign(r, p); }
} catch (e) { console.log('::warning::' + e.message); }
if (process.env.GITHUB_REPOSITORY) v.depo = process.env.GITHUB_REPOSITORY;
v.kayit.sort((a, b) => b.bas - a.bas || a.tarih.localeCompare(b.tarih));
fs.writeFileSync(DOSYA, JSON.stringify(v, null, 1) + '\n');
