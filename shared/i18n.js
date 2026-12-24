// Interface strings for the server-rendered localized pages (/te/, /hi/).
// English stays on the existing pages; these strings are only used for the localized routes.
// A locale is switched on by setting its review status to 'approved' after a native speaker has
// checked every string. Until then its pages return 404 and are left out of hreflang and the sitemap.
export const LOCALES = ['te', 'hi']

export const UI_REVIEW = {
  te: 'pending-review',
  hi: 'pending-review',
}

export const localeEnabled = (locale) => UI_REVIEW[locale] === 'approved'

const en = {
  lang: 'en',
  home: 'Home',
  services: 'Services',
  included: 'What’s included',
  process: 'How it works',
  options: 'Options',
  faq: 'Frequently asked questions',
  area: 'Service area',
  related: 'Related services',
  estimate: 'Get an estimate for',
  priceOnRequest: 'Price on request',
  from: 'From',
  and: 'and',
  areaSentence: 'Serving Visakhapatnam and the areas around Andhra University.',
  optionsInclude: 'Options include',
  areaBody: '{brand} works on sites across Visakhapatnam, including the neighbourhoods around Andhra University{areas}, and the wider city.',
  areaSuffix: ' such as {areas}',
  homeTitle: 'Ghar One | Construction & Interiors in Visakhapatnam',
  homeDescription: 'Construction, interiors and planning services across Visakhapatnam and the areas around Andhra University.',
  homeHeading: 'Construction and interior services in Visakhapatnam',
  homeIntro: 'Browse the services Ghar One offers for homes and commercial spaces across Visakhapatnam.',
  directoryTitle: 'Services | Ghar One',
  directoryDescription: 'Browse construction, interior and home services from Ghar One across Visakhapatnam.',
  directoryHeading: 'Our services',
  directoryIntro: 'Choose a service to see what is included, how the work is done and the options available.',
  viewService: 'View service',
  notFoundHeading: 'Page not found',
  notFoundBody: 'This page is not available. Browse Ghar One services in Visakhapatnam.',
  switchTo: 'English',
}

const te = {
  lang: 'te',
  home: 'హోమ్',
  services: 'సేవలు',
  included: 'ఏమి చేర్చబడింది',
  process: 'ఇది ఎలా పనిచేస్తుంది',
  options: 'ఎంపికలు',
  faq: 'తరచుగా అడిగే ప్రశ్నలు',
  area: 'సేవా ప్రాంతం',
  related: 'సంబంధిత సేవలు',
  estimate: 'అంచనా కోసం విచారించండి:',
  priceOnRequest: 'ధర అభ్యర్థనపై',
  from: 'ప్రారంభ ధర',
  and: 'మరియు',
  areaSentence: 'విశాఖపట్నం మరియు ఆంధ్ర విశ్వవిద్యాలయం చుట్టుపక్కల ప్రాంతాలకు సేవలు అందిస్తున్నాము.',
  optionsInclude: 'ఎంపికలలో ఇవి ఉన్నాయి',
  areaBody: '{brand} విశాఖపట్నం అంతటా, ముఖ్యంగా ఆంధ్ర విశ్వవిద్యాలయం చుట్టుపక్కల ప్రాంతాలలో{areas}, మరియు నగరంలోని ఇతర ప్రాంతాలలో పనులు చేస్తుంది.',
  areaSuffix: ' ఉదాహరణకు {areas}',
  homeTitle: 'Ghar One | విశాఖపట్నంలో నిర్మాణం & ఇంటీరియర్స్',
  homeDescription: 'విశాఖపట్నం మరియు ఆంధ్ర విశ్వవిద్యాలయం చుట్టుపక్కల ప్రాంతాలకు నిర్మాణం, ఇంటీరియర్ మరియు ప్లానింగ్ సేవలు.',
  homeHeading: 'విశాఖపట్నంలో నిర్మాణ మరియు ఇంటీరియర్ సేవలు',
  homeIntro: 'విశాఖపట్నం అంతటా ఇళ్లు మరియు వాణిజ్య స్థలాల కోసం Ghar One అందించే సేవలను చూడండి.',
  directoryTitle: 'సేవలు | Ghar One',
  directoryDescription: 'విశాఖపట్నంలో Ghar One అందించే నిర్మాణం, ఇంటీరియర్ మరియు గృహ సేవలను చూడండి.',
  directoryHeading: 'మా సేవలు',
  directoryIntro: 'ఏమి చేర్చబడిందో, పని ఎలా జరుగుతుందో, అందుబాటులో ఉన్న ఎంపికలేమిటో తెలుసుకోవడానికి ఒక సేవను ఎంచుకోండి.',
  viewService: 'సేవను చూడండి',
  notFoundHeading: 'పేజీ కనుగొనబడలేదు',
  notFoundBody: 'ఈ పేజీ అందుబాటులో లేదు. విశాఖపట్నంలో Ghar One సేవలను చూడండి.',
  switchTo: 'తెలుగు',
}

const hi = {
  lang: 'hi',
  home: 'होम',
  services: 'सेवाएँ',
  included: 'इसमें क्या शामिल है',
  process: 'यह कैसे काम करता है',
  options: 'विकल्प',
  faq: 'अक्सर पूछे जाने वाले प्रश्न',
  area: 'सेवा क्षेत्र',
  related: 'संबंधित सेवाएँ',
  estimate: 'अनुमान के लिए पूछें:',
  priceOnRequest: 'अनुरोध पर मूल्य',
  from: 'से शुरू',
  and: 'और',
  areaSentence: 'विशाखापत्तनम और आंध्र विश्वविद्यालय के आसपास के क्षेत्रों में सेवा दे रहे हैं।',
  optionsInclude: 'विकल्पों में शामिल हैं',
  areaBody: '{brand} पूरे विशाखापत्तनम में काम करता है, जिसमें आंध्र विश्वविद्यालय के आसपास के इलाके{areas} और शहर के बाकी हिस्से शामिल हैं।',
  areaSuffix: ' जैसे {areas}',
  homeTitle: 'Ghar One | विशाखापत्तनम में निर्माण और इंटीरियर',
  homeDescription: 'विशाखापत्तनम और आंध्र विश्वविद्यालय के आसपास के क्षेत्रों के लिए निर्माण, इंटीरियर और योजना सेवाएँ।',
  homeHeading: 'विशाखापत्तनम में निर्माण और इंटीरियर सेवाएँ',
  homeIntro: 'विशाखापत्तनम में घरों और व्यावसायिक स्थानों के लिए Ghar One की सेवाएँ देखें।',
  directoryTitle: 'सेवाएँ | Ghar One',
  directoryDescription: 'विशाखापत्तनम में Ghar One की निर्माण, इंटीरियर और घरेलू सेवाएँ देखें।',
  directoryHeading: 'हमारी सेवाएँ',
  directoryIntro: 'यह जानने के लिए कोई सेवा चुनें कि इसमें क्या शामिल है, काम कैसे होता है और कौन से विकल्प उपलब्ध हैं।',
  viewService: 'सेवा देखें',
  notFoundHeading: 'पेज नहीं मिला',
  notFoundBody: 'यह पेज उपलब्ध नहीं है। विशाखापत्तनम में Ghar One की सेवाएँ देखें।',
  switchTo: 'हिन्दी',
}

const TABLES = { en, te, hi }

export function strings(locale) {
  return TABLES[locale] ?? en
}

// Fill {placeholders} in a string; values are inserted as text and escaped by the caller.
export function fill(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '')
}
