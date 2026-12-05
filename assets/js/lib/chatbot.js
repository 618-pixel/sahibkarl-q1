/**
 * RahatHesab — Keyword-based chatbot (JavaScript, AI/API tələb etmir).
 *
 * Məntiq:
 *  1) İstifadəçi mətnini normallaşdır (Azərbaycan hərfləri, durğu işarələri).
 *  2) Hər niyyət (intent) üçün açar söz siyahısı + çəki (weight).
 *  3) Ən yüksək bal toplayan niyyətin cavabını qaytar.
 *  4) Bal həddən aşağıdırsa — təklif siyahısı göstər.
 *
 * 30 niyyət var; hər biri üçün bir neçə sinonim açar söz müəyyən edilib.
 */

const STOP = new Set([
  'və', 'və ya', 'ki', 'də', 'da', 'bir', 'bu', 'o', 'mən', 'sən', 'biz', 'siz',
  'necə', 'nə', 'nədir', 'hansı', 'harada', 'nə vaxt', 'üçün', 'ilə', 'amma',
  'isə', 'ola', 'olar', 'edir', 'edim', 'etmək', 'mənim', 'sənin', 'onun'
]);

const AZ_MAP = { 'ə': 'e', 'ı': 'i', 'ö': 'o', 'ü': 'u', 'ç': 'c', 'ş': 's', 'ğ': 'g', 'İ': 'i', 'I': 'i' };

export function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[əıöüçşğİI]/g, (ch) => AZ_MAP[ch] || ch)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Açar söz ifadəsi normallaşdırılır, sözlərə bölünür. */
function tokens(text) {
  return normalize(text).split(' ').filter((w) => w && !STOP.has(w));
}

/* ---------------------------------------------------------------------------
   Niyyətlər (30 sual). keywords: [ifadə, çəki]. Çəki nə qədər böyükdürsə,
   həmin ifadə tapılanda bal o qədər çox artır.
   --------------------------------------------------------------------------- */
const INTENTS = [
  {
    id: 'start',
    keywords: [['basla', 2], ['baslamaq', 2], ['ilk addim', 4], ['haradan baslayim', 4], ['nece baslayim', 4], ['baslangic', 2], ['qeydiyyat', 2]],
    answer:
      'Başlamaq çox sadədir:<ul><li><b>Qeydiyyat</b> — ad, e-poçt və şifrə (ən azı 8 simvol).</li><li><b>Biznes yarat</b> — yan paneldəki biznes adına klik → «Yeni biznes».</li><li><b>İşçi əlavə et</b> — «İşçilər» → «Yeni işçi», sistem avtomatik giriş kodu verir.</li><li><b>Ödəniş qeyd et</b> — «Ödənişlər» → «Yeni ödəniş».</li></ul>'
  },
  {
    id: 'register',
    keywords: [['qeydiyyat', 4], ['hesab yarat', 4], ['hesab acmaq', 3], ['qeydiyyatdan kec', 4], ['yeni hesab', 3], ['signup', 3]],
    answer:
      'Qeydiyyat üçün giriş ekranında <b>«Qeydiyyat»</b> nişanına keçin. Ad-soyad, e-poçt, şifrə (≥8 simvol) və razılıq qeydini doldurun. E-poçt təsdiqi tələb olunursa, poçtunuza link gələcək — linki açandan sonra daxil ola bilərsiniz.'
  },
  {
    id: 'login',
    keywords: [['daxil ol', 4], ['giris', 3], ['login', 3], ['daxil olmaq', 4], ['sifre ile gir', 3], ['hesaba gir', 4]],
    answer:
      'Sahibkar və işçi <b>eyni formadan</b> daxil olur: e-poçt + şifrə. Rol avtomatik təyin edilir — hansı biznesə bağlısınızsa, həmin məlumatlar açılır. Şifrəni unutmusunuzsa «Şifrəmi unutdum» düyməsindən istifadə edin.'
  },
  {
    id: 'forgot_password',
    keywords: [['sifremi unutdum', 5], ['sifre unutdum', 5], ['sifre berpasi', 5], ['sifreni yenile', 4], ['parol unutdum', 5], ['reset password', 4]],
    answer:
      '«Daxil ol» ekranında <b>«Şifrəmi unutdum»</b> düyməsini basın, e-poçtunuzu yazın. Bərpa linki göndəriləcək. Linki açıb yeni şifrə təyin edin. Məktub gəlməzsə spam qovluğunu yoxlayın.'
  },
  {
    id: 'business_create',
    keywords: [['biznes yarat', 5], ['yeni biznes', 5], ['biznes elave', 4], ['ikinci biznes', 4], ['cox biznes', 4], ['biznes acmaq', 4]],
    answer:
      'Yan paneldəki biznes adına klikləyin → <b>«Yeni biznes»</b>. Ad, hüquqi ad, valyuta və maaş gününü seçin. Bir hesabla istənilən sayda biznes idarə edə bilərsiniz — hər biznesin məlumatı tam ayrıdır.'
  },
  {
    id: 'switch_business',
    keywords: [['biznes deyis', 5], ['biznesler arasi kecid', 5], ['biznes sec', 4], ['hansi biznes', 3], ['biznes kecid', 4], ['switch business', 4]],
    answer:
      'Yan panelin yuxarısındaki <b>biznes adına klikləyin</b> — açılan siyahıdan istədiyiniz biznesi seçin. Seçdiyiniz biznes yadda saxlanılır və növbəti açılışda həmin biznes açılır.'
  },
  {
    id: 'add_employee',
    keywords: [['isci elave et', 5], ['yeni isci', 5], ['isci yarat', 5], ['isci qeydiyyat', 4], ['emekdas elave', 4], ['add employee', 4]],
    answer:
      '«İşçilər» bölməsi → <b>«Yeni işçi»</b>. Ad-soyad, vəzifə, aylıq maaş, e-poçt, telefon və işə qəbul tarixini yazın. Sistem <b>8 simvollu giriş kodu</b> avtomatik yaradır. İşçi birbaşa siyahıdan da əlavə edilə bilər.'
  },
  {
    id: 'employee_code',
    keywords: [['giris kodu', 5], ['isci kodu', 5], ['kodu haradan', 4], ['kodu tapsam', 4], ['access code', 4], ['kodu verdim', 3]],
    answer:
      'Hər işçinin <b>öz giriş kodu</b> var. Onu «İşçilər» siyahısında işçi kartında görürsünüz — koda klikləyərək kopyalayın. Kodu işçiyə göndərin; işçi qeydiyyatdan keçib kodu daxil edəndə sizin biznesinizə qoşulur və yalnız öz məlumatını görür.'
  },
  {
    id: 'code_lost',
    keywords: [['kod itdi', 5], ['kodu itirdim', 5], ['kodu unutdum', 5], ['kodu yenile', 4], ['yeni kod', 3], ['kod islemir', 4]],
    answer:
      'İşçinin kartını açın → <b>«Yenilə»</b> düyməsi. Köhnə kod dərhal işləməz olur, yeni kod yaranır. İşçi artıq qoşulubsa, hesabı açıq qalır — yalnız kod dəyişir.'
  },
  {
    id: 'join_code_business',
    keywords: [['biznes kodu', 5], ['umumi kod', 4], ['join code', 4], ['biznes qosulma', 4], ['kodla qosul', 5]],
    answer:
      '«Tənzimləmələr» bölməsində <b>biznesin ümumi qoşulma kodu</b> görünür (kopyala / yenilə). Diqqət: işçi üçün ayrıca kod daha təhlükəsizdir, çünki hansı işçiyə hansı kod verildiyini izləyirsiniz.'
  },
  {
    id: 'join_as_employee',
    keywords: [['isci kimi qosul', 5], ['kodu daxil et', 5], ['kodla qosulmaq', 4], ['isciyem', 4], ['isci hesabi', 3]],
    answer:
      'Qeydiyyatdan keçin → «Kodu daxil et» → sahibkarınızdan aldığınız 8 simvollu kodu yazın. Sistem sizi həmin biznesə bağlayır. Bir işçi bir neçə biznesdə çalışa bilər — hər biznesin kodunu ayrıca daxil edin.'
  },
  {
    id: 'payment_add',
    keywords: [['odenis elave', 5], ['odenis qeyd', 5], ['maas ver', 4], ['avans ver', 4], ['pul verdim', 4], ['odenis yarat', 4], ['add payment', 3]],
    answer:
      '«Ödənişlər» → <b>«Yeni ödəniş»</b> (və ya yuxarıdaki «Əlavə et» düyməsi). Növ seçin — <b>avans, maaş, mükafat və ya tutulma</b>. Məbləğ, tarix və üsul (nağd/kart/bank) yazın. Qalıq dərhal avtomatik yenilənir.'
  },
  {
    id: 'payment_edit',
    keywords: [['odenisi redakte', 5], ['odenis sil', 5], ['sehv odenis', 5], ['odenisi duzelt', 4], ['odenisi geri', 3]],
    answer:
      '«Ödənişlər» siyahısında qeydi açın → <b>«Redaktə et»</b> və ya <b>«Sil»</b>. Silinən ödəniş qalığa geri əlavə olunur. Səhv yazdığınız məbləği düzəltmək üçün redaktə etmək daha təhlükəsizdir.'
  },
  {
    id: 'payment_kinds',
    keywords: [['avans ile maas ferqi', 5], ['tutulma nedir', 5], ['mukafat nedir', 4], ['odenis novleri', 4], ['avans nedir', 4], ['maas nedir', 3]],
    answer:
      '<ul><li><b>Avans</b> — ayın əvvəlində/ortasında verilən pul.</li><li><b>Maaş</b> — ayın sonunda tam hesablaşma.</li><li><b>Mükafat</b> — əlavə həvəsləndirmə, qalıqdan çıxılır.</li><li><b>Tutulma</b> — cərimə və ya çıxılma; qalığı azaldır, amma «ödənilmiş pul» sayılmır.</li></ul>Avans və maaş qalıqdan çıxılır.'
  },
  {
    id: 'balance',
    keywords: [['qaliq necə hesablanir', 5], ['qaliq borc', 5], ['borc hesabla', 5], ['balance', 4], ['ne qeder borcum', 4], ['qaliq dusturu', 4]],
    answer:
      'Qalıq belə hesablanır:<br><b>(aylıq maaş × işlədiyi ay sayı) − (alınan pul) − (tutulmalar)</b><br>Yəni işçi nə qədər işləyib və nə qədər pul alıbsa, sistem fərqi göstərir. «İcmal» və «Əməkhaqqı cədvəli» bölmələrində hər işçi üzrə görünür.'
  },
  {
    id: 'payroll_table',
    keywords: [['emekhaqqi cedveli', 5], ['maas cedveli', 5], ['ayliq hesablasma', 4], ['payroll', 4], ['maas hesabla', 4], ['ayliq cedvel', 4]],
    answer:
      '«Əməkhaqqı cədvəli» bölməsi aylıq hesablaşmanı göstərir: maaş, bu ay ödənilən, qalıq, ümumi borc. Dövr seçicisi ilə keçmiş aylara baxa bilərsiniz. Hər işçinin sətrində <b>«Ödə»</b> düyməsi var — bir kliklə ödəniş qeyd edir.'
  },
  {
    id: 'bulk_pay',
    keywords: [['toplu odeme', 5], ['hamisina maas', 5], ['bir klikle odenis', 4], ['toplu maas', 4], ['bulk pay', 3]],
    answer:
      '«Əməkhaqqı cədvəli» → <b>«Toplu ödəniş»</b>. Sistem bütün qalıqları bir kliklə maaş ödənişi kimi qeyd edir. Əvvəlcədən siyahını yoxlaya bilərsiniz — yalnız qalığı olan işçilər daxil edilir.'
  },
  {
    id: 'payslip',
    keywords: [['hesablasma vereqesi', 6], ['raschetni listok', 5], ['payslip', 4], ['cap vereqesi', 4], ['ayliq vereqe', 4]],
    answer:
      '«Əməkhaqqı cədvəli» bölməsində işçinin sətirindəki <b>fayl ikonuna</b> klikləyin — hesablaşma vərəqəsi açılır. Orada bütün ödənişlər, cəmi, qalıq və ümumi borc var. <b>Çap et</b> və ya <b>Kopyala</b> ilə Excel-ə köçürə bilərsiniz.'
  },
  {
    id: 'worklog',
    keywords: [['davamiyyet', 5], ['is saati', 4], ['saat qeyd', 4], ['overtime', 4], ['elave is saati', 4], ['worklog', 3]],
    answer:
      '«Davamiyyət» bölməsi gündəlik iş saatlarını qeyd edir. Hər gün üçün normal saat + əlavə iş (overtime) yazılır. Eyni gün üçün yenidən yazsanız, köhnə qeyd yenilənir (təkrarlanmır). İşçi də öz saatını yaza bilər.'
  },
  {
    id: 'leave',
    keywords: [['mezuniyyet', 5], ['istirahet', 4], ['leave request', 4], ['xestelik', 3], ['mezuniyyet istayi', 5], ['isden icaze', 4]],
    answer:
      '«Məzuniyyət» bölməsində istək yaradılır: növ (məzuniyyət/xəstəlik/ödənişsiz), başlama və bitmə tarixi, səbəb. Gün sayı avtomatik hesablanır. Sahibkar təsdiqləyəndə və ya rədd edəndə status dəyişir və bildiriş gəlir.'
  },
  {
    id: 'notifications',
    keywords: [['bildiris', 5], ['notification', 4], ['xeberdarliq', 4], ['zeng ikonu', 4], ['bell', 3]],
    answer:
      'Bildirişlər üç yerdə görünür: yuxarı sağdaki <b>zəng ikonu</b>, yan paneldəki <b>«Bildirişlər»</b> bölməsi və sayğac. Diqqət tələb edən hadisələr (cavab gözləyən məzuniyyət, gecikmiş qeyd, ödənilməmiş ay, borc) avtomatik toplanır. «Hamısını oxu» ilə sayğacı sıfırlayın.'
  },
  {
    id: 'reports',
    keywords: [['hesabat', 5], ['report', 3], ['statistika', 4], ['dinamika', 4], ['analiz', 3], ['grafik', 3]],
    answer:
      '«Hesabatlar» bölməsində 3/6/12 aylıq dinamika, orta ödəniş, trend faizi, ödəniş üsulları üzrə paylanma və işçilər üzrə yekun var. CSV ixracı və çap dəstəklənir.'
  },
  {
    id: 'journal',
    keywords: [['jurnal', 5], ['tarixce', 4], ['activity', 3], ['butun emeliyyatlar', 5], ['log', 3]],
    answer:
      '«Jurnal» bölməsi bütün əməliyyatları tək xronologiyada göstərir: ödəniş, davamiyyət, məzuniyyət, qeyd, işçi. Növ filtri və axtarış var. «Daha çox göstər» ilə köhnə hadisələri açırsınız.'
  },
  {
    id: 'notes',
    keywords: [['qeyd', 4], ['tapshiriq', 4], ['xatirlatma', 4], ['note', 3], ['todo', 3], ['son tarix', 3]],
    answer:
      '«Qeydlər» bölməsində tapşırıq / xatırlatma yaradın: başlıq, ətraflı qeyd və son tarix. Vaxtı keçmiş qeydlər qırmızı vurğulanır. Tamamlanmışlar filtri ilə keçmişləri gizlədə bilərsiniz.'
  },
  {
    id: 'tax_calculator',
    keywords: [['vergi hesabla', 6], ['vergi hesablayici', 6], ['gelir vergisi', 5], ['vergi nece', 5], ['tax', 4], ['vergi kalkulyator', 6], ['net brutto', 5]],
    answer:
      '«Vergi hesablayıcısı» bölməsi Azərbaycan qaydaları ilə hesablayır:<ul><li><b>Bruttodan</b> — maaşdan vergiləri çıxıb neti göstərir.</li><li><b>Xalisdan</b> — ələ keçən məbləğdən bruttonu tapır.</li><li>2026/2027/2028 illəri və özəl/dövlət sektoru seçilir.</li></ul>Gəlir vergisi, DSMF, işsizlik və İTS ayrı-ayrı göstərilir.'
  },
  {
    id: 'tax_rates',
    keywords: [['vergi dereceleri', 6], ['gelir vergisi faiz', 6], ['dsmf faiz', 5], ['its faiz', 5], ['sosial sigorta faiz', 5], ['vergi cedveli', 5]],
    answer:
      '2026-cı ildən (özəl sektor):<ul><li>Gəlir vergisi: 200 ₼-dək 0%, 2500 ₼-dək <b>3%</b>, 2500–8000 ₼ <b>10%</b>, 8000 ₼-dən yuxarı <b>14%</b>.</li><li>DSMF işçi: 200 ₼-dək 3%, sonra 10%. İşəgötürən: 200 ₼-dək 22%, sonra 15%, 8000 ₼-dən yuxarı 11%.</li><li>İşsizlik: hər iki tərəf 0.5%.</li><li>İTS: 2500 ₼-dək 2%, yuxarısı 0.5%.</li></ul>2027-də 2500 ₼-dək dərəcə 5%, 2028-də 7% olur.'
  },
  {
    id: 'tax_apply',
    keywords: [['vergi ile maas', 5], ['vergi sutunlari', 5], ['vergi cedvelde', 5], ['payroll vergi', 4], ['vergi ile hesabla', 4]],
    answer:
      '«Vergi hesablayıcısı» səhifəsində <b>«Əməkhaqqı cədvəlində vergi sütunlarını göstər»</b> qeydini işarələyin. Bundan sonra «Əməkhaqqı cədvəli»ndə hər işçi üçün brutto, vergi, net və işəgötürən xərci sütunları görünəcək. Bu yalnız görünüşdür — bazada heç nə dəyişmir.'
  },
  {
    id: 'mobile',
    keywords: [['telefon', 4], ['mobil', 5], ['telefonda isleyir', 5], ['klaviatura', 5], ['ekran', 3], ['mobil tetbiq', 4]],
    answer:
      'Bəli, sistem telefonda tam işləyir. Menyu yuxarı soldaki düymə ilə açılır, cədvəllər mobilde kart görünüşünə keçir. Sahələrə toxunanda klaviatura açılır və modal sahə avtomatik yuxarı sürüşür — daxil etdiyinizi həmişə görürsünüz.'
  },
  {
    id: 'chatbot',
    keywords: [['chatbot', 5], ['komekci', 4], ['ai komek', 4], ['sual ver', 4], ['assistant', 3], ['bot', 3]],
    answer:
      'Bu söhbət köməkçisidir — 30 əsas suala dərhal cavab verir. Məsələn: «qalıq necə hesablanır?», «vergi dərəcələri», «işçi necə əlavə edim?». Cavab tapılmasa, sualı başqa sözlərlə yazın (məsələn «maaş» əvəzinə «əməkhaqqı»).'
  },
  {
    id: 'security',
    keywords: [['tehlukesizlik', 5], ['melumatlar qorunur', 5], ['baska sahibkar gorur', 5], ['privacy', 4], ['gizlilik', 4], ['secure', 3]],
    answer:
      'Hər biznesin məlumatı bazada ayrıca qorunur (Row Level Security). Bir sahibkar digərinin işçisini və ya ödənişini görə bilmir; işçi isə yalnız öz kartını görür. Frontend yalnız publik açar istifadə edir — gizli açar heç vaxt brauzerə düşmür.'
  }
];

/* ------------------------------------------------------------------ engine */

function scoreIntent(intent, norm, words) {
  let score = 0;
  for (const [phrase, weight] of intent.keywords) {
    const p = normalize(phrase);
    if (!p) continue;
    if (p.includes(' ')) {
      if (norm.includes(p)) score += weight * 2;
    } else if (words.includes(p)) {
      score += weight;
    } else if (norm.includes(p)) {
      score += weight * 0.4; // qismən uyğunluq (məs. «describedən» içində «describe»)
    }
  }
  return score;
}

/**
 * @param {string} text İstifadəçi sualı
 * @returns {{answer:string, intent:string, score:number, suggestions:string[]}}
 */
export function respond(text) {
  const norm = normalize(text);
  const words = tokens(text);

  let best = null;
  let bestScore = 0;

  for (const intent of INTENTS) {
    const score = scoreIntent(intent, norm, words);
    if (score > bestScore) {
      bestScore = score;
      best = intent;
    }
  }

  // Bal həddi: qısa suallarda 2, uzunlarda 3
  const threshold = words.length <= 2 ? 2 : 3;

  if (best && bestScore >= threshold) {
    return {
      intent: best.id,
      score: bestScore,
      answer: best.answer,
      suggestions: suggestFor(best.id)
    };
  }

  return {
    intent: 'fallback',
    score: bestScore,
    answer:
      'Bu sualı tam anlaya bilmədəm. Aşağıdaki mövzulardan birini seçin və ya sualı başqa sözlərlə yazın.<br><br><b>Məsələn:</b> «işçi necə əlavə edim», «qalıq necə hesablanır», «vergi dərəcələri».',
    suggestions: ['Necə başlayım?', 'İşçi əlavə et', 'Qalıq necə hesablanır?', 'Vergi dərəcələri', 'Ödəniş qeyd et']
  };
}

const RELATED = {
  start: ['Qeydiyyat', 'Biznes yarat', 'İşçi əlavə et'],
  register: ['Daxil ol', 'Şifrəmi unutdum'],
  login: ['Şifrəmi unutdum', 'Qeydiyyat'],
  forgot_password: ['Daxil ol', 'Qeydiyyat'],
  business_create: ['İşçi əlavə et', 'Biznes kodu'],
  switch_business: ['Yeni biznes', 'Çox biznes'],
  add_employee: ['İşçi kodu', 'Kod itdi'],
  employee_code: ['Kod itdi', 'İşçi kimi qoşul'],
  code_lost: ['İşçi kodu', 'İşçi kimi qoşul'],
  join_code_business: ['Kod itdi', 'İşçi kimi qoşul'],
  join_as_employee: ['İşçi kodu', 'Qeydiyyat'],
  payment_add: ['Ödəniş növləri', 'Əməkhaqqı cədvəli'],
  payment_edit: ['Ödəniş qeyd et', 'Jurnal'],
  payment_kinds: ['Qalıq necə hesablanır', 'Ödəniş qeyd et'],
  balance: ['Əməkhaqqı cədvəli', 'Ödəniş növləri'],
  payroll_table: ['Toplu ödəniş', 'Hesablaşma vərəqəsi'],
  bulk_pay: ['Əməkhaqqı cədvəli', 'Hesablaşma vərəqəsi'],
  payslip: ['Əməkhaqqı cədvəli', 'Toplu ödəniş'],
  worklog: ['Məzuniyyət', 'Hesabatlar'],
  leave: ['Davamiyyət', 'Bildirişlər'],
  notifications: ['Jurnal', 'Məzuniyyət'],
  reports: ['Jurnal', 'Vergi hesablayıcı'],
  journal: ['Bildirişlər', 'Hesabatlar'],
  notes: ['Bildirişlər', 'Davamiyyət'],
  tax_calculator: ['Vergi dərəcələri', 'Vergi ilə maaş'],
  tax_rates: ['Vergi hesablayıcı', 'Vergi ilə maaş'],
  tax_apply: ['Vergi hesablayıcı', 'Əməkhaqqı cədvəli'],
  mobile: ['Necə başlayım', 'Chatbot'],
  chatbot: ['Necə başlayım', 'Vergi hesablayıcı'],
  security: ['Qeydiyyat', 'Chatbot']
};

function suggestFor(id) {
  return RELATED[id] || ['Necə başlayım?', 'Vergi hesablayıcı', 'İşçi əlavə et'];
}

export function allIntents() {
  return INTENTS.map((i) => ({ id: i.id, keywords: i.keywords.map((k) => k[0]) }));
}

export const INTENT_COUNT = INTENTS.length;

/* --------------------------------------------------------------------- UI */

const INTRO = 'Salam! Mən RahatHesab köməkçisiyəm. İşçilər, ödənişlər, qalıq, vergi və digər mövzularda sual verə bilərsiniz.';

let mounted = false;
let logEl = null;
let inputEl = null;
let panelEl = null;
let rootEl = null;

function el(tag, cls, html) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (html !== undefined) node.innerHTML = html;
  return node;
}

function addMessage(role, html) {
  if (!logEl) return null;
  const node = el('div', `chat__msg chat__msg--${role}`, html);
  logEl.appendChild(node);
  logEl.scrollTop = logEl.scrollHeight;
  return node;
}

function showSuggestions(list) {
  const bar = rootEl?.querySelector('.chat__suggest');
  if (!bar) return;
  const items = (list && list.length ? list : ['Necə başlayım?', 'Vergi dərəcələri', 'Qalıq necə hesablanır?']).slice(0, 6);
  bar.innerHTML = '';
  for (const text of items) {
    const b = el('button', '', '');
    b.type = 'button';
    b.textContent = text;
    b.addEventListener('click', () => ask(text));
    bar.appendChild(b);
  }
}

let typingNode = null;

function showTyping() {
  if (typingNode) return;
  typingNode = el('div', 'chat__msg chat__msg--bot', '<span class="chat__typing" aria-label="Yazır…">•••</span>');
  logEl.appendChild(typingNode);
  logEl.scrollTop = logEl.scrollHeight;
}

function hideTyping() {
  if (typingNode) {
    typingNode.remove();
    typingNode = null;
  }
}

function ask(text) {
  const value = String(text || '').trim();
  if (!value) return;

  addMessage('user', escapeForChat(value));
  if (inputEl) inputEl.value = '';

  showTyping();
  const delay = 320 + Math.random() * 260;

  setTimeout(() => {
    hideTyping();
    let res;
    try {
      res = respond(value);
    } catch {
      res = { answer: 'Xəta baş verdi. Sualı yenidən yazın.', suggestions: ['Necə başlayım?'] };
    }
    addMessage('bot', res.answer);
    showSuggestions(res.suggestions);
  }, delay);
}

function escapeForChat(v) {
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function openChat() {
  if (!rootEl) return;
  rootEl.hidden = false;
  document.body.style.overflow = 'hidden';
  syncHeight();
  setTimeout(() => inputEl?.focus({ preventScroll: true }), 120);
}

function closeChat() {
  if (!rootEl) return;
  rootEl.hidden = true;
  document.body.style.overflow = '';
}

function syncHeight() {
  if (!rootEl) return;
  const vv = window.visualViewport;
  if (vv) {
    document.documentElement.style.setProperty('--app-vh', `${Math.round(vv.height)}px`);
  }
}

/**
 * Chatbot vidcetini quraşdırır. Yalnız bir dəfə çağırılır.
 */
export function mountChatbot() {
  if (mounted) return;
  mounted = true;

  // FAB
  const fab = el('button', 'chat-fab', '');
  fab.type = 'button';
  fab.id = 'chat-fab';
  fab.setAttribute('aria-label', 'Köməkçi ilə söhbət');
  fab.setAttribute('title', 'Köməkçi');
  fab.innerHTML = `
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d="M4.4 5.4h15.2c.9 0 1.6.7 1.6 1.6v8.4c0 .9-.7 1.6-1.6 1.6H9.6L5.2 20.2V17H4.4c-.9 0-1.6-.7-1.6-1.6V7c0-.9.7-1.6 1.6-1.6Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
      <circle cx="8.9" cy="11.2" r="1.05" fill="currentColor"/>
      <circle cx="12" cy="11.2" r="1.05" fill="currentColor"/>
      <circle cx="15.1" cy="11.2" r="1.05" fill="currentColor"/>
    </svg>`;
  document.body.appendChild(fab);

  // Panel
  rootEl = el('div', 'chat', '');
  rootEl.id = 'chat-root';
  rootEl.hidden = true;
  rootEl.innerHTML = `
    <div class="chat__panel" role="dialog" aria-modal="true" aria-label="Köməkçi">
      <div class="chat__head">
        <span class="chat__avatar" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="17" height="17"><path d="M12 3.6l1.6 4.3 4.3 1.6-4.3 1.6L12 15.4l-1.6-4.3L6.1 9.5l4.3-1.6L12 3.6Z" fill="currentColor"/></svg>
        </span>
        <div>
          <h2>Köməkçi</h2>
          <p>30 suala dərhal cavab</p>
        </div>
        <button class="chat__close" type="button" id="chat-close" aria-label="Bağla">
          <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
        </button>
      </div>
      <div class="chat__log" id="chat-log" role="log" aria-live="polite"></div>
      <div class="chat__suggest"></div>
      <form class="chat__form" id="chat-form" novalidate>
        <textarea class="chat__input" id="chat-input" rows="1" maxlength="400" placeholder="Sualınızı yazın…" aria-label="Sual"></textarea>
        <button class="chat__send" type="submit" id="chat-send" aria-label="Göndər">
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M4.2 11.4 19.6 4.8l-6.6 15.4-1.9-6.2-6.9-2.6Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>
        </button>
      </form>
    </div>`;
  document.body.appendChild(rootEl);

  logEl = rootEl.querySelector('#chat-log');
  inputEl = rootEl.querySelector('#chat-input');
  panelEl = rootEl.querySelector('.chat__panel');

  addMessage('bot', INTRO);
  showSuggestions(['Necə başlayım?', 'İşçi əlavə et', 'Qalıq necə hesablanır?', 'Vergi dərəcələri']);

  fab.addEventListener('click', () => {
    if (rootEl.hidden) openChat();
    else closeChat();
  });

  rootEl.querySelector('#chat-close').addEventListener('click', closeChat);

  rootEl.addEventListener('mousedown', (e) => {
    if (e.target === rootEl) closeChat();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && rootEl && !rootEl.hidden) closeChat();
  });

  rootEl.querySelector('#chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    ask(inputEl.value);
  });

  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      ask(inputEl.value);
    }
  });

  inputEl.addEventListener('input', () => {
    inputEl.style.height = 'auto';
    inputEl.style.height = `${Math.min(92, inputEl.scrollHeight)}px`;
  });

  const vv = window.visualViewport;
  if (vv) {
    vv.addEventListener('resize', () => {
      syncHeight();
      if (rootEl && !rootEl.hidden) logEl.scrollTop = logEl.scrollHeight;
    });
  }
}

export function openChatbot() {
  mountChatbot();
  openChat();
}
