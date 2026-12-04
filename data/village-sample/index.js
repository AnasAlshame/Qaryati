// 15 villages x 8 sections, collected from public web pages (mostly Wikipedia AR/EN) plus a few search-result
// summaries. NOT verified: every record carries a source URL / "unverified" note.
// Second-pass corrections (name origins, elevations, Ein Karem coordinates, extra crops) are applied below.
const villages = [...require('./part1'), ...require('./part2')];

const origin = {
  "Bil'in": 'لا يوجد تفسير محسوم. تذكر ويكيبيديا أن «بلعين» (Belain) اسم شخص، وتذكر نسخة أخرى أن أصله كنعاني/عبري «بعلين» (جمع بعل). (مصدر ويب غير موثّق — ملخص بحث)',
  Aboud: 'لا يوجد تفسير محسوم. تذكر ويكيبيديا أنه اسم شخص من الجذر «عبد» (العبادة)، وتنسبه البطريركية اللاتينية في القدس إلى أصل سرياني بمعنى «آمين/الخالق» (كما نقل موقع هميخلول). (مصدر ويب غير موثّق — ملخص بحث)',
  Zababdeh: 'تذكر ويكيبيديا أن الاسم قد يعود إلى «الزبد» (الرغوة) أو «الزباد» (حيوان الزباد)، وهو احتمال غير مؤكد؛ وسُجّل في 1838 بصيغة «Zabedet». (مصدر ويب غير موثّق — ملخص بحث)',
};
const elevation = {
  Sebastia: [450, 'ICOMOS Palestine'], Taybeh: [850, 'Wikipedia (نص المقال؛ الصندوق يذكر 900)'], "Bil'in": [337, 'Wikidata'],
  Artas: [732, 'ARIJ village profile'], Zababdeh: [330, 'Wikidata'], 'Ein Karem': [650, 'Wikiwand'], Birzeit: [788, 'Wikipedia (EN)'],
  Aboud: [450, 'HCEF/POICA'], Sinjil: [795, 'Wikipedia (EN)'], Beita: [750, 'مدخل فرنسي، تقريبي'],
};
const extraAgri = {
  "Bil'in": [
    ['أشجار الزيتون', 'Olive trees', 'ورد أن شركة أُخرجت أكثر من 80 شجرة زيتون عام 2005 و190 شجرة عام 2004 من أراضي القرية خلف الجدار (تقارير ويب، غير موثّقة).'],
    ['مزروعات مروية وبساتين', 'Plantations and irrigable land', 'مسح 1945: نحو 1,450 دونماً (ويكيبيديا)؛ ونحو 2,300 دونم عزلها الجدار عام 2006 (تقارير ويب).'],
  ],
  Zababdeh: [
    ['قمح وذرة', 'Wheat and corn', 'مزارع في الزبابدة يزرع قمحاً وذرة على أرض مستأجرة (مقال Cairo Review، حالة فردية).'],
    ['بطيخ وفاصولياء', 'Watermelon and beans', 'من المقال نفسه (حالة فردية، غير موثّق).'],
  ],
};

for (const v of villages) {
  if (origin[v.en]) v.origin = origin[v.en];
  if (elevation[v.en]) {
    v.geo.elevationMeters = elevation[v.en][0];
    v.geo.locationDescription += ` الارتفاع ${elevation[v.en][0]} م (المصدر: ${elevation[v.en][1]}؛ غير موثّق).`;
  }
  if (extraAgri[v.en]) v.agri.push(...extraAgri[v.en]);
  if (v.en === 'Ein Karem') {
    v.geo.latitude = 31.7676;
    v.geo.longitude = 35.1639;
    v.geo.locationDescription = 'قرية فلسطينية سابقة جنوب غرب القدس وهي اليوم حي في ضواحي المدينة، تضم مركز هداسا الطبي. الإحداثيات من نقطة OpenStreetMap عبر Pleiades (31.7676, 35.1639)؛ مصادر أخرى تختلف حتى نحو 2 كم. المساحة 15,029 دونماً في 1945. الارتفاع 650 م (المصدر: Wikiwand؛ غير موثّق). (مصدر ويب غير موثّق)';
  }
  if (v.en === 'Burqin') {
    v.geo.elevationMeters = 372;
    v.geo.locationDescription += ' الارتفاع 372 م تقريبي جداً: الرقم مأخوذ من ويكيبيديا لقرية «بروقين» في سلفيت (قرية مختلفة) لعدم وجود رقم لبرقين جنين؛ غير موثّق ويجب استبداله.';
  }
}
module.exports = villages;
