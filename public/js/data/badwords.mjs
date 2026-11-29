// The words the chat filter hides, in many languages. Shared by the game and the server.
// The checking itself (undoing tricks like f.u.c.k, fuuuck, 4ss, Cyrillic look-alike letters,
// Arabic letter forms) is in data/social.mjs; this file is only the lists.
//
// Each language has up to four lists:
//   inside  strong words caught even inside a longer word (fuck in "fuckface"); only roots that no
//           ordinary word contains (checked against English, French and Spanish dictionaries)
//   whole   strong words caught only as a whole word, with an ending (rape, raped, raping), so that
//           ordinary words holding them stay as they are (grape, therapist)
//   mild    hidden like the rest, but not counted against the player (damn, crap, ass): a word that
//           is rude without being an insult, a slur or sexual, or one that is also an ordinary word
//           in another language
//   accent  strong whole words written with their accents (Vietnamese địt, Spanish coño), matched
//           only with the accents so the plain spelling (dit, cono) stays free
// A strong word hidden in a message counts as a strike: see data/moderation.mjs.
// Words that are ordinary in some language are left out on purpose (Indonesian suka, Spanish con,
// Arabic كلب dog, Hebrew כוס cup, farming hoe), since a strike would punish an innocent player.
// Arabic-script words are written without their short vowels; the check reads أ إ آ as ا, ة as ه,
// ى as ي and the Persian ک ی as ك ي, so one spelling covers them.
// A whole word ending in = takes no endings but a plural s (spic, not spicy).

export const LANGUAGES = {
  en: {
    name: 'English',
    inside: ['fuck', 'motherfuck', 'shit', 'bitch', 'cunt', 'whore', 'bastard', 'asshole', 'arsehole', 'dickhead', 'nigger',
      'faggot', 'wanker', 'dildo', 'blowjob', 'handjob', 'jerkoff', 'cocksuck', 'masturbat', 'cumshot', 'wetback', 'paedophil',
      'pedophil', 'killyourself', 'killurself', 'killyoself'],
    whole: ['slut', 'nigga', 'niggas', 'niggaz', 'fag', 'retarded', 'bollocks', 'pussy', 'pussies', 'penis', 'porn', 'porno',
      'tranny', 'twat', 'jizz', 'cuck', 'skank', 'dyke', 'paki=', 'gook=', 'beaner=', 'kike=', 'spic=', 'paedo', 'molested', 'molesting', 'molestation', 'rape', 'raped',
      'rapes', 'raping', 'rapist', 'rapists', 'hentai', 'milf', 'clit', 'fk', 'fck', 'fuk', 'fuq', 'fcuk', 'phuck', 'btch', 'biatch', 'kys'],
    mild: ['damn', 'crap', 'stfu', 'piss', 'pissed', 'wtf', 'ass', 'arse', 'dick', 'cock', 'prick', 'boob', 'boobs', 'tits', 'titty', 'sex',
      'sexy', 'horny', 'nude', 'nudes', 'anal', 'vagina', 'orgasm', 'boner', 'cum', 'spastic', 'chink', 'coon', 'nazi', 'sht', 'retard', 'retards', 'pedo', 'pedos'],
  },
  ar: {
    name: 'Arabic (also Gulf and Emirati)',
    inside: ['شرموط', 'شراميط', 'منيوك', 'متناك', 'معرص', 'ديوث', 'مخنث', 'كسمك', 'كسامك', 'كسختك', 'نياك', 'قحبه', 'قحاب',
      'ابنالكلب', 'اقتلنفسك', 'كسخت'],
    whole: ['كس', 'زب', 'طيز', 'نيك', 'نيج', 'انيك', 'ينيك', 'انيج', 'ينيج', 'منيك', 'خول', 'عرص', 'لوطي', 'عاهر', 'عاهره',
      'بزاز', 'سكس', 'خنيث', 'كساس'],
    mild: ['زق', 'خرا', 'خره', 'طز', 'تبا', 'يلعن', 'زفت', 'تفو'],
  },
  arabizi: {
    name: 'Arabic in Latin letters (Arabizi)',
    inside: ['kosomak', 'kosomk', 'kosommak', 'kosomok', 'kossomak', 'kusomak', 'kusummak', 'ksomak', 'ksomk', 'kosokhtak', 'sharmoot',
      'sharmout', 'sharmut', 'sharmota', 'a7ba', 'qahba', 'gahba', 'manyok', 'manyook', 'manyouk', 'metnak', 'mitnak', 'aneek',
      'anikak', 'nikomak', 'ibnelkalb', 'ebnelkalb', 'ibnkalb', 'ibnelsharmoota'],
    whole: ['kos', 'kus', 'koss', 'teez', 'tiiz', 'zib', 'zebi', 'zby', 'neek', 'khawal', 'khawwal', '3ars', 'm3ars', 'm3aras',
      '3ahra', '3ahira', 'ga7ba', 'q7ba'],
    mild: ['khara', '5ara', 'tozz', 'yel3an', 'yil3an', 'zag'],
  },
  fr: {
    name: 'French',
    inside: ['putain', 'connard', 'encule', 'enculer', 'niquetamere', 'niquetamer', 'filsdepute', 'pouffiasse',
      'branleur', 'tuetoi'],
    whole: ['pute', 'putes', 'salope', 'salopes', 'connasse', 'connasses', 'nique', 'niquer', 'niquez', 'ntm', 'fdp', 'batard', 'batarde', 'batards', 'pede', 'pedes', 'enfoire',
      'enfoiree', 'salaud', 'salauds', 'couille', 'couilles'],
    mild: ['merde', 'bordel', 'tapette', 'chatte', 'tagueule', 'fermetagueule', 'zut', 'connerie'],
  },
  es: {
    name: 'Spanish',
    inside: ['hijueputa', 'hijodeputa', 'hijoputa', 'gilipollas', 'malparido', 'conchatumadre', 'conchadetumadre', 'chingada', 'chingado'],
    whole: ['puta', 'putas', 'puto', 'putos', 'hdp', 'joder', 'jodete', 'cabron', 'cabrona', 'cabrones', 'pendejo', 'pendeja', 'pendejos',
      'maricon', 'maricones', 'marica', 'verga', 'chingar', 'chinga', 'chingate', 'culero', 'culera', 'suicidate', 'muerete'],
    mild: ['mierda', 'culo', 'polla', 'zorra', 'pinche', 'ojete', 'follar', 'jodido', 'carajo'],
    accent: ['coño'],
  },
  pt: {
    name: 'Portuguese',
    inside: ['caralho', 'arrombado', 'punheta', 'filhodaputa', 'fodase'],
    whole: ['foda', 'foder', 'fodido', 'fodida', 'buceta', 'boceta', 'viado', 'viados', 'piroca', 'xoxota', 'vsf', 'vtnc', 'tnc'],
    mild: ['porra', 'cacete', 'merda', 'bosta'],
  },
  it: {
    name: 'Italian',
    inside: ['cazzo', 'cazzi', 'vaffanculo', 'fanculo', 'puttana', 'coglion', 'porcodio', 'porcamadonna', 'mignotta'],
    whole: ['stronzo', 'stronza', 'stronzi', 'minchia', 'frocio', 'froci'],
    mild: ['figa', 'troia', 'zoccola', 'cavolo'],
  },
  de: {
    name: 'German',
    inside: ['scheiss', 'arschloch', 'wichser', 'wixer', 'hurensohn', 'schwuchtel', 'missgeburt', 'verpiss', 'drecksau', 'fotze'],
    whole: ['huren', 'schlampe', 'schlampen', 'fick', 'ficken', 'fickt', 'ficker', 'nutte', 'nutten'],
    mild: ['hure', 'arsch', 'spast', 'mistkerl', 'kacke', 'verdammt'],
  },
  nl: {
    name: 'Dutch',
    inside: ['klootzak', 'teringlijer', 'kankerlijer', 'kutwijf'],
    whole: ['hoeren', 'mongool', 'flikker'],
    mild: ['hoer', 'kut', 'lul', 'godverdomme', 'verdomme'],
  },
  tr: {
    name: 'Turkish',
    inside: ['aminakoyim', 'aminakoyayim', 'aminakodum', 'aminakoydum', 'orospu', 'siktir', 'sikerim', 'sikeyim', 'pezevenk', 'amcik',
      'gotveren', 'yarrak'],
    whole: ['amk', 'sik=', 'yarak', 'ibne', 'kahpe', 'yavsak'],
    accent: ['piç'],
    mild: ['gavat'],
  },
  ru: {
    name: 'Russian',
    inside: ['хуй', 'хуе', 'хуя', 'пизд', 'бляд', 'блят', 'долбоеб', 'уебан', 'уебок', 'уебищ', 'заебал', 'заебись', 'наебал', 'выебан',
      'мудак', 'мудил', 'пидор', 'пидар', 'пидр', 'залуп', 'гандон', 'шлюх', 'сучар', 'pizd', 'blyat', 'blyad'],
    whole: ['бля', 'сука', 'суки', 'суку', 'сучка', 'ебать', 'ебал', 'ебала', 'ебали', 'ебаный', 'ебанный', 'ебанутый', 'ебло', 'ебу',
      'ебет', 'ебись', 'ебаться', 'манда', 'blya', 'nahui', 'nahuy', 'khuy', 'ebat', 'mudak', 'pidor', 'pidoras', 'gandon', 'cyka'],
    mild: ['хер', 'жопа', 'жопу', 'жопы', 'говно', 'дерьмо'],
  },
  pl: {
    name: 'Polish',
    inside: ['kurwa', 'kurwy', 'pierdol', 'pierdal', 'skurwysyn'],
    whole: ['chuj', 'chuja', 'chuju', 'jebac', 'jebany', 'jebana', 'jebane', 'jebie', 'cipa'],
    mild: ['dupa'],
  },
  hi: {
    name: 'Hindi and Urdu',
    inside: ['madarchod', 'maderchod', 'madharchod', 'behenchod', 'bhenchod', 'benchod', 'bahenchod', 'bhanchod', 'chutiya', 'chutia',
      'chootiya', 'bhosdi', 'bhosad', 'मादरचोद', 'बहनचोद', 'भेनचोद', 'चूतिया', 'चुतिया', 'भोसड', 'مادرچود', 'بهنچود', 'چوتيا'],
    whole: ['gandu', 'gaand', 'bsdk', 'lawda', 'गांडू', 'गांड', 'रंडी', 'लौड़ा', 'लोडा', 'گانڈو', 'رنڈي'],
    mild: ['randi', 'lund', 'lauda', 'harami', 'tatti', 'हरामी'],
  },
  fa: {
    name: 'Persian',
    inside: ['كسكش', 'كصكش', 'مادرجنده', 'حرومزاده', 'حرامزاده', 'koskesh', 'madarjende'],
    whole: ['كير', 'كص', 'جنده', 'jende'],
    mild: ['گوه', 'kir'],
  },
  id: {
    name: 'Indonesian and Malay',
    inside: ['kontol', 'pukimak', 'pukima', 'ngentot'],
    whole: ['bangsat', 'memek', 'entot', 'ngewe', 'puki', 'lancau', 'jancok', 'jancuk', 'dancok', 'pepek', 'jembut', 'perek', 'lonte'],
    mild: ['tolol', 'goblok', 'sial', 'bajingan'],
  },
  tl: {
    name: 'Filipino (Tagalog)',
    inside: ['putangina', 'tangina', 'putanginamo'],
    whole: ['kantot', 'pakyu', 'kupal', 'pokpok'],
    mild: ['tite', 'puke', 'tarantado', 'ulol', 'gago', 'bobo'],
  },
  zh: {
    name: 'Chinese',
    inside: ['操你妈', '操你媽', '草泥马', '肏', '傻逼', '傻b', '煞笔', '婊子', '鸡巴', '雞巴', '王八蛋', '你妈逼', '去死', '贱人', '賤人'],
    whole: [],
    mild: ['他妈的', '妈的', '屌'],
  },
  ja: {
    name: 'Japanese',
    inside: ['死ね', 'ちんこ', 'ちんぽ', 'まんこ', 'チンコ', 'マンコ', 'ビッチ', 'ファック', 'きちがい', 'キチガイ'],
    whole: [],
    mild: ['くそ', 'クソ'],
  },
  ko: {
    name: 'Korean',
    inside: ['씨발', '시발', '씨팔', '개새끼', '개새기', '병신', '좆', '니미', '엿먹어', '썅'],
    whole: ['ㅅㅂ', 'ㅂㅅ'],
    mild: ['존나', '지랄', '꺼져'],
  },
  he: {
    name: 'Hebrew',
    inside: ['שרמוטה', 'בןזונה'],
    whole: ['זונה', 'מניאק'],
    mild: [],
  },
  el: {
    name: 'Greek',
    inside: ['γαμησου', 'γαμιεσαι'],
    whole: ['μαλακα', 'μαλακας', 'πουτανα', 'poutana'],
    mild: ['malaka', 'malakas'],
  },
  vi: {
    name: 'Vietnamese',
    inside: [],
    whole: ['dmm', 'dcm', 'vcl'],
    accent: ['địt', 'đụ', 'lồn', 'đéo', 'cặc', 'đĩ'],
    mild: [],
  },
  th: {
    name: 'Thai',
    inside: ['ไอ้เหี้ย', 'เย็ดแม่'],
    whole: [],
    mild: [],
  },
  sw: {
    name: 'Swahili',
    inside: [],
    whole: ['msenge'],
    mild: ['malaya'],
  },
};

// Languages written without accents: their whole words don't count in a word that has accents
// (French râpe and ébats are not English rape or Russian ebat).
export const PLAIN_ONLY = ['en', 'arabizi', 'ru', 'hi', 'fa', 'id', 'tl', 'sw'];

// Ordinary words that hold a bad word, which are never hidden: exact words, and words beginning
// with these (snigger, shiitake, salopette, Scunthorpe). Written in plain letters.
export const ALLOW = ['mishit', 'mishits', 'mishitting', 'pedes', 'pukier', 'siker', 'sikes', 'ziber', 'zibes', 'boshita', 'boshito', 'kosher'];
export const ALLOW_START = ['snigger', 'shiitake', 'shitake', 'shittim', 'shittah', 'shitzu', 'salopette', 'scunthorpe', 'cucking', 'swank', 'repanching', 'bastardill', 'penistone'];
