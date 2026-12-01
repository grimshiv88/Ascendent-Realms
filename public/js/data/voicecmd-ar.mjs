// Voice commands in Arabic, as spoken in the Emirates (see voicecmd.mjs for how they are read).
// Everything is written the way people say it at home: "انطر" and "تريّا" for wait, "صوبي" for
// towards me, "رد" for come back, "ضو" for fire, "طقه" for hit him, "خلك هني" for stay here.
// Speech recognition writes the same word in more than one way (with or without "ال", hamza, ة or
// the Emirati ج said as ي), so every word here is first put in one plain form by arWord().

// ---------- one plain spelling for an Arabic word ----------
const MARKS = /[\u064B-\u065F\u0670\u0640]/g; // (short vowels, shadda, sukun, tatweel)
const LETTERS = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي', 'ء': '', 'گ': 'ك', 'ڤ': 'ف', 'پ': 'ب', 'چ': 'ك', 'ی': 'ي', 'ک': 'ك' };
const IS_AR = /[\u0621-\u064A]/;
export const isArabic = (w) => IS_AR.test(w);

// the letters only, in one form: marks dropped, alef/ya/ta marbuta/hamza made plain
export function arLetters(text) {
  return String(text ?? '').replace(MARKS, '').replace(/[أإآٱىةؤئءگڤپچیک]/g, (c) => LETTERS[c]);
}
// one word, without the "ال" in front ("الذيب" and "ذيب" are the same word to us)
export function arWord(w) {
  if (!isArabic(w)) return w;
  if (w.length >= 5 && /^(وال|بال|فال|كال)/.test(w)) return w.slice(3);
  if (w.length >= 5 && w.startsWith('لل')) return w.slice(2);
  if (w.length >= 4 && w.startsWith('ال')) return w.slice(2);
  return w;
}

// ---------- the orders a pet knows ----------
// Plain Gulf words, Emirati ones first; the same order also answers to the standard Arabic word.
export const ORDERS_AR = {
  attack: ['اهجم', 'هاجم', 'هجوم', 'هجم', 'اهجم عليه', 'عليه', 'عليهم', 'عليها', 'يالله عليه', 'يلا عليه', 'شد عليه', 'روح له', 'سير له', 'خذه',
    'اضرب', 'ضرب', 'طق', 'طقه', 'دق', 'عض', 'عضه', 'اقتل', 'اذبح', 'دمر', 'قاتل', 'حارب', 'افترس', 'اكله'],
  breathe: ['ضو', 'نار', 'ولع', 'ولع فيه', 'احرق', 'حرق', 'شب', 'اشعل', 'طلع نار', 'ارم نار', 'نفث', 'انفخ', 'ثلج', 'جمد', 'برق', 'صاعقه', 'كهرب'],
  back: ['تعال', 'تعالي', 'تعال هني', 'تعال هنيه', 'هني', 'هنيه', 'رد', 'ارجع', 'رجع', 'صوبي', 'تعال صوبي', 'عندي', 'وقف', 'اوقف', 'قف', 'بس', 'خلاص', 'خله', 'خلها', 'اتركه', 'هده', 'انسحب', 'يكفي', 'كفايه'],
  stay: ['انطر', 'نطر', 'تريا', 'اتريا', 'استنى', 'اصبر', 'اقعد', 'قعد', 'اجلس', 'خلك', 'خلك هني', 'خلك مكانك', 'مكانك', 'اوقف هني', 'اثبت', 'احرس', 'لا تتحرك'],
  follow: ['لحقني', 'الحقني', 'اتبعني', 'تبعني', 'يالله', 'يلا', 'يله', 'يالله نمشي', 'خلنا نمشي', 'نمشي', 'معاي', 'تعال معاي', 'امش', 'امشي', 'سير', 'سير معاي', 'وراي', 'ورايه'],
};
// words people start a sentence with ("يالله اهجم", "بس انطر"): they count as an order only when
// no other order was said
export const WEAK_AR = ['يالله', 'يلا', 'يله', 'بس', 'هني', 'هنيه'];

// "use" / "cast": in a party a skill or spell name counts only alone or after one of these
export const LEAD_AR = ['استخدم', 'استعمل', 'اطلق', 'سو', 'شغل', 'فعل', 'ارم'];

// words that carry no meaning for an order ("هذاك الذيب" -> "ذيب")
export const FILLER_AR = ['يا', 'هذا', 'هذي', 'هاذا', 'هاذي', 'هذاك', 'هذيك', 'ذاك', 'ذيك', 'ذا', 'هناك', 'الحين', 'زين', 'عاد', 'على', 'في', 'من', 'و', 'ها', 'لو', 'سمحت', 'الله', 'يخليك', 'بليز', 'حبيبي', 'شوي', 'الي', 'اللي', 'هيه', 'اوكي', 'يعني', 'لي', 'له'];

// the word for each kind of pet (it also works as its name)
export const KIND_NAME_AR = { dragon: 'تنين', wyvern: 'وايفرن', drake: 'تنين', galemane: 'حصان', packling: 'حمار', dunestrider: 'جمل', hatchling: 'فرخ' };
export const KIND_AR = ['تنين', 'دراغون', 'دراجون', 'وايفرن', 'حصان', 'خيل', 'فرس', 'حمار', 'جمل', 'يمل', 'بعير', 'ناقه', 'ذلول', 'فرخ', 'حيواني'];

// the help shown in the Voice commands panel when Arabic is chosen
export const HELP_AR = [
  ['اهجم، طقه، عليه', 'يهجم على اللي قدامك، أو اللي تسميه: "تنين، اهجم الذيب"'],
  ['ضو، ولّع، احرقه', 'ينفث نار أو ثلج أو برق على اللي قدامك'],
  ['تعال، رد، صوبي، خلاص', 'يخلي القتال ويرد صوبك (والحصان يجيك)'],
  ['انطر، تريّا، خلك هني', 'ينطر مكانه لين تقول "لحقني"'],
  ['لحقني، يالله، معاي', 'يمشي وياك مرة ثانية'],
];

// what to attack, said in Arabic, as the English words the game's creatures are named with. The
// creatures of the wilds have names of their own; the old English words for what they once were
// (wolf, bear, deer...) are still heard for them, as are the Arabic words.
export const FOES_AR = {
  ashfang: 'ذيب ذئب ذياب wolf wolves', stonehide: 'دب دبه bear', crag: 'وشق lynx', goblin: 'غوبلن جوبلن قوبلن عفريت', slime: 'سلايم هلام', dragon: 'تنين دراغون', wyvern: 'وايفرن', drake: 'دريك',
  lizard: 'سحليه ضب', serpent: 'ثعبان حيه افعى', sunflicker: 'غزال ظبي gazelle', cragram: 'وعل ibex', emberbrush: 'ثعلب حصني fox', glimmerhop: 'ارنب rabbit', duneskip: 'hare',
  ogre: 'غول اوغر', fanplume: 'حبش turkey', reedglider: 'بط بطه duck', fogwing: 'وز وزه goose', dustbobbin: 'حجل قطا partridge', bramblehorn: 'ايل deer', frostcrown: 'رنه reindeer', moonveil: 'stag', mossmantle: 'الكه elk',
  bloomhorn: 'بقر بقره cow', boulderback: 'ثور بيسون bison', coilfleece: 'غنم خروف sheep', springhorn: 'ماعز عنز تيس goat', sparkplume: 'دياي دجاج دجاجه chicken', sandshade: 'ابن اوى jackal', galemane: 'حصان خيل horse',
  packling: 'حمار donkey', dunestrider: 'جمل بعير ناقه camel', razorfin: 'shark', glimmerfin: 'dolphin', isleback: 'turtle', lanternbell: 'jellyfish', king: 'ملك', guard: 'حارس', gladiator: 'مصارع', chieftain: 'زعيم', boss: 'زعيم بوس', wisp: 'شبح', player: 'لاعب لاعبين',
};

// ---------- skill and spell names in Arabic ----------
// Each English word of a name, and the Arabic words that mean it. A name is heard when every one
// of its words is (in any order: "كرة نار" and "نار كرة" are both Fireball). "a+b" means both
// words must be said; stop words ("of", "the") need nothing.
export const STOP_EN = new Set(['a', 'the', 'of', 'by', 'on', 'in', 'your', 's', 'to']);
export const WORDS_AR = {
  rise: 'نهوض|قيام', arch: 'كبير|اعظم', elementalist: 'عنصري|متحكم+عناصر',
  radiant: 'مشع|مشعه|متوهج', sky: 'سما|سماء', uplift: 'انعاش|رفعه', corrode: 'تاكل|صدا', sunstrike: 'ضربه+شمس', siphon: 'سحب|شفط', overdrive: 'دفع+اقصى|تعزيز',
  skyfall: 'سقوط+سما|سقوط+سماء', starlit: 'نجمي|نجوم', paragon: 'قدوه|مثال', core: 'لب|نواه', gift: 'هديه|عطيه', sunlit: 'مشمس', gloom: 'عتمه', force: 'دفع|قوه+دفع',
  absolute: 'مطلق|مطلقه', abyss: 'هاويه|عدم', abyssal: 'هاويه|سحيق', acid: 'حمض|اسيد', adrenaline: 'ادرينالين|ادرنالين', aegis: 'ترس|حصانه',
  aid: 'اسعاف|اسعافات|مساعده', air: 'هوا|هواء', anvil: 'سندان', armour: 'درع|دروع',
  arrow: 'سهم', ascension: 'صعود|ارتقاء|ارتقا', assassinate: 'اغتيال|اغتال', avatar: 'تجسيد|تجسد|افاتار', backstab: 'طعنه+ظهر|غدر',
  balm: 'بلسم|مرهم', bandage: 'ضماد|ضماده|لفاف', bark: 'لحاء|لحا', barrage: 'وابل', bash: 'صدمه|خبطه', bastion: 'حصن|معقل', battle: 'معركه',
  berserk: 'هيجان|جنون|سعار', bind: 'قيد|ربط', binding: 'قيد|قيود|ربط', bite: 'عضه', blade: 'نصل|سيف', blades: 'نصال|سيوف|نصل|سيف',
  blinding: 'عمى|مبهر|يعمي', blizzard: 'زمهرير|عاصفه+ثلج|عاصفه+ثلجيه', blood: 'دم|دماء', bloom: 'ازهار|زهر|تفتح',
  blow: 'ضربه', bolt: 'صاعقه|سهم|قذيفه', boulder: 'جلمود|صخره+كبيره', bounty: 'مكافاه|جايزه', box: 'حصار|صندوق|حبس', brace: 'ثبات|تحمل|استعداد',
  bramble: 'عليق|شوك', bread: 'خبز', breath: 'نفس', bribe: 'رشوه', bull: 'ثور', bullet: 'رصاصه|طلقه', bulwark: 'سور|متراس', burst: 'انفجار|تفجير|دفقه',
  cage: 'قفص', call: 'نداء|ندا|صيحه', cataclysm: 'كارثه|طوفان', catch: 'خذ|التقط|استرد', chain: 'سلسله', chains: 'سلاسل|سلسله|اغلال',
  charge: 'اقتحام|هجمه', chilling: 'قارس|مجمد', chisel: 'ازميل', cleave: 'شق|فلق', cloak: 'عباءه|رداء|بشت', cloud: 'سحابه|غيمه',
  coin: 'عمله|قرش|درهم|بيزه', collapse: 'انهيار', collector: 'جابي|محصل', comet: 'مذنب', commander: 'قائد|قايد', continental: 'قاري|قاره',
  crack: 'كسر|شرخ', crash: 'انهيار|تحطم', crimson: 'قرمزي|احمر', crush: 'سحق', crushing: 'ساحقه|سحق', cry: 'صرخه|صيحه', 
  cushion: 'وساده|مخده', cut: 'قطع|جرح', cutter: 'قاطع|قطاع', cyclone: 'اعصار', dagger: 'خنجر', dance: 'رقصه', dark: 'ظلام|مظلم|اسود',
  dart: 'نبله|سهم', dash: 'اندفاعه|ركضه', days: 'ايام|قيامه', death: 'موت', dive: 'غوص|غطس|انقضاض', 
  dome: 'قبه', double: 'مزدوج|ثنائي|دبل', downdraft: 'ريح+هابطه|تيار+هابط', dragon: 'تنين', drop: 'سقوط|اسقاط|نزول', drum: 'طبل|طبول',
  dust: 'غبار|عجاج', earth: 'ارض|تراب', earthen: 'ترابي|ارضي|ارض', earthquake: 'زلزال|زلزله', eclipse: 'كسوف|خسوف', edge: 'حد|حافه',
  elixir: 'اكسير', ember: 'جمر|جمره', end: 'نهايه', entangle: 'تشابك|تكبيل', eternal: 'ابدي|خالد', eternity: 'ابد|خلود',
  evasive: 'مراوغه|تفادي', executioner: 'جلاد|سياف', eye: 'عين', eyes: 'عيون|عين', fall: 'سقوط|سقطه', falling: 'ساقط|ساقطه',
  fang: 'ناب', fangs: 'انياب|ناب', favour: 'فضل|نعمه', feast: 'وليمه|عزيمه|مايده', field: 'حقل|ساحه', fire: 'نار|ضو|ناري|لهب',
  fireball: 'كره+نار|كوره+نار|كره+ناريه', firestorm: 'عاصفه+نار|عاصفه+ناريه', first: 'اول|اوليه', fist: 'قبضه|بوكس',
  flame: 'لهب|شعله|نار', flare: 'وهج|شعله', flash: 'وميض|ومضه|فلاش', flashbang: 'قنبله+ضوئيه|قنبله+صوتيه|فلاش+قنبله',
  flask: 'قاروره|زجاجه|قنينه', focus: 'تركيز', forge: 'كور|حداده|مصهر', fortress: 'قلعه|حصن', fortune: 'حظ|ثروه',
  frost: 'صقيع|ثلج|جليد', frozen: 'متجمد|مجمد|متجمده', gale: 'هبوب|عاصفه', geyser: 'نافوره|فوران', gilded: 'مذهب|ذهبي',
  glacial: 'جليدي', glacier: 'جليد|نهر+جليدي', glide: 'انزلاق|تزلج', gold: 'ذهب', golden: 'ذهبي|ذهبيه', grace: 'لطف|رحمه',
  grasp: 'قبضه|مسكه', gravity: 'جاذبيه', greater: 'اكبر|عظمى|كبرى|كبير', ground: 'ارض', guard: 'حمايه|دفاع',
  guillotine: 'مقصله', gut: 'بطن|كرش', hammer: 'مطرقه|شاكوش', hamstring: 'عرقوب', hand: 'يد|ايد|كف', hands: 'ايادي|يدين|ايدين|يد|ايد',
  hard: 'جاد|صعب|شاق', harpoon: 'حربه|خطاف', harvest: 'حصاد', healing: 'شفاء|شفا|علاج', heart: 'قلب', heartseeker: 'صياد+قلوب|قناص+قلب|صايد+قلوب',
  heartwood: 'قلب+خشب|قلب+شجره', hearty: 'دسمه|مشبعه|شهيه', heavy: 'ثقيل|ثقيله', herbal: 'اعشاب|عشبي',
  hide: 'جلد', hobble: 'عرج|تعريج', honey: 'عسل', hot: 'حار|حامي', hour: 'ساعه', hunter: 'صياد|قناص|صايد',
  ice: 'ثلج|جليد', inferno: 'جحيم', insight: 'بصيره|فطنه', insurance: 'تامين', intimidate: 'تخويف|ترهيب|تهديد', investment: 'استثمار',
  iron: 'حديد', jab: 'لكمه|نغزه', javelin: 'رمح', jet: 'نفاث|دفق|رشاش', kindle: 'اشعال|ايقاد',
  knife: 'سكين|سجين', knuckle: 'مفاصل|براجم|بوكس', lance: 'رمح|حربه', landslide: 'انهيار+ارضي|انزلاق+ارضي|انهيار+صخري',
  lash: 'جلده|سوط', lay: 'وضع|لمس', leap: 'قفزه|نطه', ledger: 'دفتر|حساب', leech: 'علقه|امتصاص', life: 'حياه|روح',
  light: 'نور|ضوء', lightbringer: 'حامل+نور|جالب+نور', lightning: 'برق', living: 'حي|حيه', low: 'منخفض|واطي', lunge: 'وثبه|طعنه',
  maelstrom: 'دوامه', magma: 'حمم|ماغما', mana: 'مانا|طاقه', mantle: 'عباءه|رداء', mark: 'علامه|وسم', market: 'سوق', meal: 'وجبه|اكله',
  meditate: 'تامل', mend: 'ترميم|اصلاح|تصليح', meteor: 'نيزك|شهاب', mist: 'ضباب|رذاذ', mountain: 'جبل|يبل', mud: 'طين|وحل',
  needle: 'ابره|مسله', net: 'شبكه|شباك|ليخ', night: 'ليل', nightmare: 'كابوس', nova: 'نوفا|نجم+متفجر', oblivion: 'نسيان|فناء|عدم',
  odds: 'احتمالات|فرص', oil: 'زيت|نفط', paralysing: 'شلل|مشل', parry: 'صد', pebble: 'حصى|حصاه|حصو',
  petrify: 'تحجير|تحجر', phantom: 'شبح', phoenix: 'عنقاء|فينيكس', piercing: 'خارقه|ثاقبه|نافذه', pitchfork: 'مذراه|شوكه+زراعيه',
  plasma: 'بلازما', poison: 'سم|سموم', pommel: 'مقبض', power: 'قوه|قوي', predator: 'مفترس|ضاري',
  primordial: 'بدائي|ازلي', prison: 'سجن|حبس', puff: 'نفخه|نفثه', punch: 'لكمه|بوكس', quake: 'هزه|زلزال', quick: 'سريع|سريعه',
  radiance: 'اشراق|بريق|توهج', rage: 'غضب|سعار', ram: 'نطح|كبش', ray: 'شعاع', reaping: 'حصاد|حاصده', 
  regrowth: 'نمو|تجدد', rejuvenate: 'تجديد|انتعاش', remedy: 'دواء|دوا|علاج', rest: 'راحه|استراحه', ring: 'حلقه|دايره|دائره',
  rising: 'صاعده|صاعد', rivet: 'مسمار|برشام', roar: 'زئير|هدير', rock: 'حجر|صخره', roll: 'دحرجه|تدحرج',
  root: 'جذر|جذور|عروق', roots: 'جذور|عروق|جذر', rush: 'اندفاع|ركض', sanctuary: 'ملاذ|ملجا',
  sand: 'رمل|رمال', sap: 'نسغ|عصاره', scaffold: 'سقاله', scales: 'حراشف|قشور', scythe: 'منجل', second: 'ثاني|ثانيه', serpent: 'افعى|ثعبان|حيه',
  settle: 'سدد|تسديد|صفي', sharpen: 'سن|شحذ', shadow: 'ظل|ظلال', shard: 'شظيه', shattering: 'محطم|مدوي|مزلزل', shield: 'درع|ترس', shock: 'صدمه|صعقه',
  shockwave: 'موجه+صدمه|موجه+صادمه|موجه+انفجار', shot: 'طلقه|رميه', shoulder: 'كتف|جتف', shove: 'دفعه|دزه|دز', shower: 'مطر|زخه|وابل',
  shroud: 'كفن|غطاء|ستار', sidestep: 'تنحي|خطوه+جانبيه', skin: 'جلد', helm: 'خوذه', cracker: 'كاسر|كسار', slam: 'خبطه|سحقه', slash: 'شقه|شق|قطع',
  sling: 'نبله|مقلاع', smash: 'تحطيم|سحق', smite: 'عقاب|ضربه', sniper: 'قناص', soothing: 'مهدي|مريح', spark: 'شراره|شرار',
  spear: 'رمح|حربه', spears: 'رماح|رمح', spike: 'سنان|شوكه|مسمار', spit: 'بصق|تفل', splash: 'رشه|طرطشه|رشاش', splint: 'جبيره',
  splinter: 'شظايا|شظيه', split: 'شق|انشقاق', splitter: 'شاق|فالق', spore: 'ابواغ|بوغ', spring: 'ربيع|نبع|عين', stance: 'وقفه|وضعيه',
  star: 'نجم|نجمه', starfall: 'شهب|سقوط+نجوم|مطر+نجوم', static: 'ساكن|ساكنه|كهربا', steel: 'فولاذ|ستيل', step: 'خطوه', steps: 'خطوات|خطوه',
  stillness: 'سكون|هدوء', stomp: 'دعسه|دوسه|دعس', stone: 'حجر|صخر', storm: 'عاصفه|عاصوف', strike: 'ضربه|طقه', sun: 'شمس',
  sunburst: 'اشراقه|انفجار+شمس|شمس+متفجره', surge: 'تدفق|طفره', sweep: 'اكتساح|مسحه|كنس', swing: 'تلويح|ميله|ضربه', tackle: 'ارتطام|اعتراض|صدمه',
  tailwind: 'ريح+خلفيه|ريح+مواتيه', tangleweed: 'عشب+متشابك|حشيش+متشابك', tax: 'ضريبه', tears: 'دموع|دمع', tempered: 'مسقي|مقسى|مطروق',
  tempest: 'زوبعه|عاصفه+هوجاء', thick: 'سميك|غليظ|ثخين', thorn: 'شوك|شوكه', thousand: 'الف', throw: 'رميه|رمي|قذف|حذف', throwing: 'رمي|قذف|حذف',
  thrust: 'طعنه|دفعه', thunder: 'رعد', thunderbolt: 'صاعقه|رعد+برق', thunderclap: 'رعده|قصف+رعد|دوي+رعد', tidal: 'مد|مدي|موج',
  tidebreaker: 'كاسر+موج|كاسر+امواج|محطم+موج', titan: 'عملاق|جبار', tomb: 'ضريح|قبر|مقبره', tornado: 'اعصار|زوبعه', toss: 'رميه|قذفه',
  touch: 'لمسه', trap: 'فخ|مصيده|شرك', tree: 'شجره|شيره', trip: 'عرقله|تعثير', troll: 'غول|ترول', twin: 'توام|مزدوج',
  unbreakable: 'صامد|منيع|لا+ينكسر', vacuum: 'فراغ|خواء', veil: 'ستار|غطاء', venom: 'سم|سموم', vigour: 'نشاط|حيويه', vine: 'كرمه|عريش|لبلاب',
  void: 'فراغ|عدم|خواء', volley: 'وابل|رشقه', walk: 'مشي|مشيه', wall: 'جدار|سور|حايط|طوفه', war: 'حرب', ward: 'حمايه|حرز',
  warlord: 'امير+حرب|سيد+حرب', warm: 'دافي|حار', warmth: 'دفء|دفا', water: 'ماء|ماي|مي', wave: 'موجه|موج', well: 'بير|بئر',
  whip: 'سوط|كرباج|خيزران', whirlpool: 'دوامه', whirlwind: 'زوبعه|اعصار', wide: 'واسعه|عريضه|واسع', wild: 'بري|بريه|وحشي',
  wind: 'ريح|رياح|هوا|هبوب', work: 'شغل|عمل', world: 'عالم|دنيا', worldbreaker: 'محطم+عالم|كاسر+عالم|مدمر+عالم', wrath: 'غضب|سخط',
  zap: 'صعقه|كهربه', zero: 'صفر',
};

// ---------- an English name said with an Arabic tongue ("فاير بول" for Fireball) ----------
// Both are brought down to their consonants, the way the two alphabets share them.
const AR_SKEL = { 'ب': 'b', 'ت': 't', 'ث': 't', 'ج': 'g', 'خ': 'k', 'د': 'd', 'ذ': 'd', 'ر': 'r', 'ز': 's', 'س': 's', 'ش': 's', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 's', 'غ': 'g', 'ف': 'f', 'ق': 'k', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n' };
export function arSkeleton(w) {
  let s = '';
  for (const c of arLetters(w)) s += AR_SKEL[c] || '';
  return s.replace(/(.)\1+/g, '$1');
}
export function enSkeleton(name) {
  return String(name ?? '').toLowerCase().replace(/[^a-z]/g, '')
    .replace(/igh/g, 'i').replace(/ph/g, 'f').replace(/th/g, 't').replace(/sh|ch/g, 's').replace(/ck/g, 'k')
    .replace(/c(?=[eiy])/g, 's').replace(/[cq]/g, 'k').replace(/x/g, 'ks').replace(/v/g, 'f').replace(/p/g, 'b').replace(/j/g, 'g').replace(/z/g, 's')
    .replace(/[aeiouwyh]/g, '').replace(/(.)\1+/g, '$1');
}
