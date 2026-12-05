# RahatHesab

Kiçik bizneslər üçün sadə əməkhaqqı, avans, davamiyyət və məzuniyyət uçotu platforması.
Statik SPA + Supabase (PostgreSQL) — server tələb etmir, telefondan da tam işləyir.

---

## Layihə haqqında

- **Ad**: RahatHesab (v2.1)
- **Məqsəd**: Excel cədvəllərini əvəz edən, çox biznesli, real vaxtda hesablaşan əməkhaqqı sistemi
- **Texnologiya**: Vanilla JS (ES modules) + Hono olmayan statik SPA, Supabase Auth/PostgREST, Row Level Security
- **Dillər**: Azərbaycan dili (interfeys tam az)

---

## Cari funksionallıq (tamamlanmış)

### Hesab və giriş
- E-poçt/şifrə ilə qeydiyyat və giriş, e-poçt təsdiqi, şifrə bərpası
- «Məni xatırla», şifrə gücü göstəricisi, şifrə göstərmə/gizlətmə
- Sahibkar **və** işçi eyni formadan daxil olur — rol avtomatik təyin edilir
- Çox biznesli iş: sahibkar istənilən sayda biznes, işçi bir neçə biznesdə çalışa bilər
- Biznes keçidi (sidebar switcher) + yadda saxlanılan aktiv biznes

### İşçilər
- Əlavə et / redaktə et / sil, aktiv-passiv statusu
- Avtomatik 8 simvollu **giriş kodu** (kopyala, yenilə)
- CSV ilə kütləvi idxal (Excel-dən kopyala-yapışdır)
- CSV ixracı (bütün sahələr: maaş, kod, ödənilib, qalıq)
- Axtarış, filtr (aktiv/passiv/borclu/qoşulmayan), sıralama (ad/maaş/borc)
- İşçi kartı: hesablaşma, ödəniş tarixçəsi, davamiyyət, məzuniyyət

### Əməkhaqqı
- Aylıq hesablaşma cədvəli (dövr seçimi), avtomatik qalıq hesablanması
- **Toplu ödəniş** — bütün qalıqları bir kliklə maaş kimi qeyd edir
- **Hesablaşma vərəqəsi** (расчетный листок): işçi üzrə detallı çap forması + Excel-ə kopyalama
- CSV ixracı və çap (print CSS)

### Ödənişlər
- Növlər: avans, maaş, mükafat, tutulma
- Üsullar: nağd, kart, bank köçürməsi, digər
- Filtr (növ/dövr/işçi) + axtarış + redaktə/silmə
- Ödəniş formasında işçinin cari balansı göstərilir

### Davamiyyət
- Gündəlik iş saatı + əlavə iş (overtime), işçi üzrə aylıq xülasə
- Upsert məntiqi (eyni gün üçün təkrar yazılış yeniləyir)
- CSV ixracı, işçi öz saatını yaza bilir

### Məzuniyyət
- İstək yaratma, sahibkar təsdiqi/rəddi, gün sayı avtomatik
- Status nişanları, bildirişlərə inteqrasiya

### Bildirişlər (yeni — ayrıca bölmə)
- **Ayrıca «Bildirişlər» səhifəsi** + topbar zəng ikonu (badge ilə) + yan panel sayğacı
- Ağıllı bildiriş mühərriki: cavab gözləyən məzuniyyət, vaxtı keçmiş qeydlər,
  qoşulmamış işçilər, maaşı 0 olanlar, tam ödənilməmiş ay, ümumi borc,
  maaş gününə qalan gün, bu gün üçün davamiyyətsizlik
- İşçi tərəfində: məzuniyyət qərarı, bu günkü saat qeydi, aylıq ödəniş, qalıq
- Filtrlər: hamısı / oxunmamış / diqqət tələb edən
- Oxundu/oxunmadı vəziyyəti localStorage-da biznes üzrə saxlanılır
- «Hamısını oxu», «Sıfırla», birbaşa bölməyə keçid

### Jurnal (yeni)
- Bütün əməliyyatlar (ödəniş, davamiyyət, məzuniyyət, qeyd, işçi) **tək xronologiyada**
- Növ filtri, axtarış, «daha çox göstər» (60-lıq səhifələmə)
- CSV ixracı və Excel-ə yapışdırmaq üçün tab-ayrılmış kopyalama

### Hesabatlar
- 3/6/12 aylıq dinamika, orta ödəniş, trend (%)
- Ödəniş üsulları üzrə paylanma, işçilər üzrə yekun + ödəniş faizi
- CSV və çap

### Qeydlər
- Tapşırıq/xatırlatma, son tarix, tamamlanmışlar filtri
- Vaxtı keçmiş qeydlər qırmızı vurğulanır

### Tənzimləmələr / profil
- Biznes profili (ad, hüquqi ad, valyuta, maaş günü, telefon, ünvan)
- Biznes qoşulma kodu (yenilə/kopyala), şəxsi məlumatlar, şifrə dəyişmə
- Ehtiyat nüsxə (JSON), biznesi silmə (təsdiqlə)

### UX / performans (yeni)
- **Ani açılış**: son biznesin snapshot-u keşdən dərhal çəkilir, sonra fonda yenilənir
- **Skeleton yükləmə** ekranı — boş ekran yerinə struktur
- **Sinxronizasiya indikatoru** (Hazır / Yüklənir / Oflayn / Yenilənmədi)
- `preconnect`/`dns-prefetch` Supabase-ə (ilk sorğu gecikməsi azalır)
- Şəbəkə onlayn/oflayn hadisələrinə reaksiya, tab-a qayıdanda avtomatik yeniləmə
- Son baxılan bölmə yadda saxlanılır (səhifə yeniləyəndə qalır)
- Şəkillər optimallaşdırıldı: **~290 KB → ~76 KB** (logo-mark 66.5 KB → 3.6 KB)

### Layout və əlçatanlıq (yeni)
- Mobil cədvəllər **kart görünüşünə** çevrilir (üfüqi sürüşmə yoxdur)
- Toxunma hədəfləri ≥ 36–42 px, `-webkit-tap-highlight-color` söndürülüb
- Modallar mobilde aşağıdan açılır, sahələr `inputmode` ilə düzgün klaviatura alır
- Klaviatura: `Ctrl+K` axtarış, `Esc` bağlama, fokus tələsi (focus trap)
- `aria-*` atributları, `role`, `aria-live` bildirişlər, skip-link
- Dark/Light tema, `prefers-reduced-motion` dəstəyi

---

## İstifadəçi bələdçisi

1. **Qeydiyyat** — ad, e-poçt, şifrə (≥8 simvol) və razılıq.
2. **Sahibkar**: yan paneldəki biznes adına klik → «Yeni biznes» → ad, valyuta, maaş günü.
3. **İşçi əlavə et** — «İşçilər» → «Yeni işçi» (ad, vəzifə, aylıq maaş). Sistem giriş kodu verir.
4. **Kodu işçiyə ver** — siyahıda koda klikləyərək kopyalayın.
5. **İşçi**: qeydiyyatdan keçib «Kodu daxil et» ilə biznesə qoşulur, öz kabinetini görür.
6. **Ödəniş** — «Əlavə et» düyməsi (topbar) və ya «Ödənişlər» → «Yeni ödəniş».
7. **Çap/ixrac** — hər cədvəldə CSV, çap və Excel-ə kopyalama düymələri var.

### Klaviatura qısayolları
| Qısayol | Funksiya |
| --- | --- |
| `Ctrl/Cmd + K` | Qlobal axtarış (işçi, ödəniş, bölmə) |
| `Esc` | Modal / panel / menyu bağlama |

---

## İctimai ünvanlar

- **GitHub**: https://github.com/618-pixel/sahibkarl-q1
- **Lokal preview**: `http://localhost:3000` (`npm run preview`)
- **Deploy**: statik `dist/` — Cloudflare Pages / Netlify / GitHub Pages / Render

---

## Data arxitekturası

**Storage**: Supabase (PostgreSQL + Auth + RLS)

| Cədvəl / görünüş | Təyinat |
| --- | --- |
| `profiles` | istifadəçi adı, telefon |
| `businesses` | biznes profili, valyuta, `pay_day`, `join_code` |
| `business_members` | biznes↔istifadəçi rol xəritəsi |
| `employees` | işçi kartı, `monthly_salary`, `access_code` |
| `salary_payments` | ödənişlər (advance/salary/bonus/deduction) |
| `work_logs` | gündəlik saat + overtime (employee_id+work_date unikal) |
| `leave_requests` | məzuniyyət istəkləri və qərarlar |
| `notes` | tapşırıq/xatırlatma |
| `activity_log` | audit jurnalı |
| `v_employee_balances` | hesablaşma görünüşü (accrued, paid, balance) |

**Qalıq düsturu** (`v_employee_balances`):
```
accrued_total = monthly_salary × months_count
balance       = accrued_total − total_paid − total_deduction
```

**Təhlükəsizlik**: hər cədvəldə RLS aktivdir; `can_manage_business()` / `is_self_employee()`
funksiyaları ilə biznes izolyasiyası. İşçi yalnız öz sətrini görür.
Frontend yalnız **publik** açar (`sb_publishable_` / `anon`) istifadə edir — `service_role` build zamanı bloklanır.

---

## Deployment

- **Platform**: statik hostinq (Cloudflare Pages tövsiyə olunur)
- **Status**: ✅ Aktiv (statik build hazır)
- **Tech stack**: Vanilla JS ES modules + Supabase
- **Build**: `npm run build` → `dist/`

### Mühit dəyişənləri
```bash
SUPABASE_URL=https://<ref>.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...   # və ya SUPABASE_ANON_KEY
```
Verilməzsə `scripts/build.mjs` daxilindəki publik fallback istifadə olunur.

### Əmrlər
```bash
npm run build     # dist/ yarat + bütün yoxlamaları keç
npm run preview   # lokal preview (port 3000)
npm run check     # yalnız yoxlama (build daxilində avtomatik)
```

### QA
`qa/harness.html` — 47 avtomatik yoxlama: bütün görünüşlər (owner/işçi/boş),
13 modal forma, bildiriş məntiqi və jurnal. Nəticə: **47/47 keçdi**.

```bash
python3 -m http.server 3100   # sonra /qa/harness.html açın
```

---

## Hazelda implement edilməyib (növbəti addımlar)

- [ ] Əməkhaqqından avtomatik vergi/sosial ayırma (DSMF, gəlir vergisi) hesablaması
- [ ] Excel (.xlsx) faylının birbaşa idxalı (hazırda CSV/kleştirme var)
- [ ] PDF hesablaşma vərəqəsi (hazırda brauzer çapı → PDF)
- [ ] Qrafik (növbə cədvəli) planlaşdırma
- [ ] Avtomatik e-poçt bildirişləri (Resend/SendGrid inteqrasiyası)
- [ ] Çoxdilli interfeys (rus/ingilis)
- [ ] Bank ödəniş fayllarının generasiyası
- [ ] Offline-first tam rejim (service worker + IndexedDB)

---

## Lisenziya
MIT

---

## v2.2 — Admin panel, vergi, chatbot (yeni)

### 1. Admin panel (`/admin.html`)
İstifadəçi interfeysində **heç bir keçid yoxdur** — yalnız URL ilə açılır.
Ayrıca səhifə, ayrıca CSS/JS, `noindex` meta ilə.

- **Giriş**: `ad: sahibkarliq` · `şifrə: 0618`
  - Şifrə bazada **bcrypt hash** kimi saxlanılır (açıq mətn deyil)
  - Token 8 saat etibarlıdır, `sessionStorage`-da saxlanılır
  - Brute-force qorunması: 10 dəqiqədə 10 uğursuz cəhd → müvəqqəti kilid
  - Bütün cəhdlər `admin_login_attempts` cədvəlinə yazılır
- **Bütün istifadəçilərin biznesləri** bir cədvəldə: sahibkar adı/e-poçtu,
  işçi sayı, ödəniş cəmi, status
- **Əməliyyatlar**: Dayandır · Aktiv et · Bağla · **Həmişəlik sil**
- **Detallı baxış** (6 tab): Məlumat · İşçilər · Ödənişlər · Davamiyyət ·
  Məzuniyyət · Qeydlər
- **Audit jurnalı** — hər admin əməliyyatı qeyd olunur
- Statistika: biznes sayı, aktiv/dayandırılmış/bağlanmış, istifadəçi, işçi,
  ödənişlər məbləği, davamiyyət

**Statusların istifadəçiyə təsiri** (bazada RLS ilə təmin olunur):

| Status | Oxuma | Yazma | İnterfeys |
| --- | --- | --- | --- |
| `active` | ✅ | ✅ | normal |
| `suspended` | ✅ | ❌ | sarı xəbərdarlıq banneri |
| `closed` | ✅ | ❌ | qırmızı blok bannerı |

> Yəni ödəniş etməyən biznesin hesabı **bağlanır**: məlumat görünür, amma
> heç bir yazılış (ödəniş, işçi, davamiyyət) mümkün olmur.

### 2. Vergi hesablayıcısı (`Vergi hesablayıcısı` bölməsi)
Azərbaycan Vergi Məcəlləsinin **2026-cı ildən qüvvədə olan** dərəcələri ilə.

- İki rejim: **Bruttodan** (maaş → net) və **Xalisdan** (net → brutto)
- İllər: 2026 / 2027 / 2028 (mərhələli gəlir vergisi)
- Sektorlar: qeyri-neft/qaz **özəl** və **dövlət**
- Ayrı-ayrı göstərilir: gəlir vergisi (FŞGV), DSMF (işçi + işəgötürən),
  işsizlikdən sığorta, icbari tibbi sığorta, net, işəgötürən xərci
- **Əməkhaqqı cədvəlinə tətbiq**: «vergi ilə / vergisiz» düyməsi ilə
  cədvəldə Brutto · Vergi · Net sütunları açılır (yalnız görünüş)
- Hesablaşma vərəqəsinə də vergi bloku əlavə olunur

**Dərəcələr (2026, özəl sektor):**

| Aylıq gəlir | Gəlir vergisi |
| --- | --- |
| 0 – 200 ₼ | 0% (güzəşt) |
| 200 – 2 500 ₼ | 3% (2027: 5%, 2028: 7%) |
| 2 500 – 8 000 ₼ | 10% |
| 8 000 ₼-dən yuxarı | 14% |

DSMF işçi 3%/10% · işəgötürən 22%/15%/11% · işsizlik 0.5%+0.5% ·
İTS 2%/0.5% (2 500 ₼ həddi).

Hesablamalar rəsmi nümunələrlə **hərfi-hərfinə** yoxlanılıb
(1500 ₼ → net 1287.50 ₼; 9000 ₼ → net 7221.50 ₼).

### 3. Chatbot (keyword-based, 30 sual)
Sağ aşağı küncdəki düymə ilə açılır. Xarici API/AI istifadə etmir — tam
JavaScript, oflayn işləyir.

- 30 niyyət (intent), hər biri üçün sinonim açar sözlər + çəki (weight)
- Azərbaycan hərflərinin normallaşdırılması (ə→e, ş→s, ğ→g, ı→i ...)
- Cavab tapılmasa: təklif düymələri göstərilir (fallback)
- Mövzular: başlanğıc, qeydiyyat, giriş, şifrə, biznes, keçid, işçi,
  kod, ödəniş, qalıq, əməkhaqqı, hesablaşma vərəqəsi, davamiyyət,
  məzuniyyət, bildiriş, hesabat, jurnal, qeydlər, vergi (4 mövzu),
  mobil, təhlükəsizlik

### 4. Mobil klaviatura düzəlişi
Əsas problem: iOS/Android-də klaviatura açılanda `position: fixed`
modallar ekranın altında qalır, sahə görünmür.

Həll:
- `visualViewport.height` → CSS `--app-vh` dəyişəni (canlı sinxron)
- `.modal-root` hündürlüyü görünən sahəyə bərabərləşdirilir
- Fokuslanan sahə `scrollIntoView({ block:'center' })` ilə mərkəzə çəkilir
- Modal altlığı (`modal__foot`) `sticky` — düymələr həmişə görünür
- `scroll-padding-bottom: 55%` — son sahələr klaviatura altında qalmır
- Bütün mobil sahələrdə `font-size: 16px` (iOS avtomatik zoom-unun qarşısı)
- `safe-area-inset-bottom` dəstəyi (iPhone notch)

### 5. Mobil sadələşdirmə
- Cədvəllər `< 700px`-də kart görünüşünə keçir
- Toxunma hədəfləri ≥ 42–44 px
- Toolbar düymələrində mətn gizlədilərək yalnız ikon qalır
- Chatbot düyməsi toast-ların üstündə yerləşdirilib
- Segmented düymələr tam en götürür

---

## Quraşdırma (vacib!)

### 1. Baza sxemi
Supabase → SQL Editor:
```sql
-- birinci dəfə
-- supabase/schema.sql   (mövcud sxem)

-- sonra (admin panel üçün) — İDEMPOTENT, təkrar işə salmaq təhlükəsizdir
-- supabase/admin.sql
```

`admin.sql` bunları yaradır:
- `businesses.status` sütunu + indeks + CHECK
- `admin_users`, `admin_sessions`, `admin_login_attempts`, `admin_audit`
- Default admin `sahibkarliq` / `0618` (bcrypt hash)
- RPC-lər: `admin_login`, `admin_logout`, `admin_stats`,
  `admin_list_businesses`, `admin_list_users`, `admin_business_detail`,
  `admin_set_business_status`, `admin_delete_business`, `admin_audit_log`,
  `session_blocked_businesses`
- RLS yeniləməsi: bloklanmış biznesdə oxuma ✅ / yazma ❌

### 2. Build
```bash
npm run build   # dist/ yarat (index.html + admin.html)
npm run preview # port 3000
```

### 3. QA
`qa/harness.html` — 50+ yoxlama:
- 26 görünüş (owner/işçi/boş, o cümlədən vergi rejimi)
- 14 modal forma (hesablaşma vərəqəsi vergi ilə)
- Chatbot: 30/30 niyyət + 10 real sual + fallback + AZ hərfləri
- Vergi: 8 rəsmi nümunə + tərs hesablama + sərhəd halları
- Bildiriş məntiqi, jurnal

```bash
python3 -m http.server 3100 --directory .   # /qa/harness.html
```

### 4. Admin SQL testləri
`PGlite` (real Postgres/WASM) üzərində **22 funksional test** keçdi:
giriş, səhv şifrə, brute-force kilidi, token yoxlaması, status dəyişmə,
RLS (oxuma/yazma), cascade silmə, audit, logout.

---

## Fayl strukturu (yeni hissələr)
```
admin.html                    # admin panel səhifəsi (noindex)
assets/css/admin.css          # admin stilləri (ayrıca dizayn sistemi)
assets/js/admin.js            # admin məntiqi (RPC + UI)
assets/js/lib/tax.js          # vergi hesablamaları (AZ 2026-2028)
assets/js/lib/chatbot.js      # keyword-based chatbot (30 niyyət)
assets/js/ui/views/tax.js     # vergi hesablayıcı görünüşü
supabase/admin.sql            # admin sxemi + RPC + RLS
```
