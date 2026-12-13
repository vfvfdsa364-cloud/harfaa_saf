/** محطات بث حقيقي (audio/mpeg) وليست روابط زينو الميتة. المتصفح يشغّلها مباشرة. */
export const RADIO_STATIONS = [
  {
    id: "dijlah",
    name: "إذاعة هوا دجلة",
    freq: "مباشر",
    city: "بغداد",
    url: "https://listen.radioking.com/radio/96766/stream/136030",
  },
  {
    id: "rasheed",
    name: "إذاعة الرشيد",
    freq: "مباشر",
    city: "بغداد",
    url: "https://streaming.shoutcast.com/alrasheed-fm",
  },
  {
    id: "babylon",
    name: "بابل إف إم",
    freq: "مباشر",
    city: "العراق",
    url: "https://eu7.fastcast4u.com/proxy/babylonarabia?mp=/1",
  },
  {
    id: "sumer",
    name: "سومر إف إم",
    freq: "مباشر",
    city: "بغداد",
    url: "https://l3.itworkscdn.net/itwaudio/9012/stream",
  },
  {
    id: "montecarlo",
    name: "مونت كارلو الدولية",
    freq: "عربي",
    city: "البث العربي",
    url: "https://montecarlodoualiya128k.ice.infomaniak.ch/mc-doualiya.mp3",
  },
  {
    id: "tarateel",
    name: "ترتيل القرآن الكريم",
    freq: "قرآن",
    city: "قرآن كريم",
    url: "https://backup.qurango.net/radio/tarateel",
  },
  {
    id: "ayyub",
    name: "القارئ محمد أيوب",
    freq: "قرآن",
    city: "قرآن كريم",
    url: "https://backup.qurango.net/radio/mohammed_ayyub",
  },
  {
    id: "seraj",
    name: "إذاعة السراج",
    freq: "إسلامي",
    city: "العراق",
    url: "https://eu4.fastcast4u.com/proxy/aabdul00?mp=/1",
  },
  {
    id: "mustaqbal",
    name: "إف إم المستقبل",
    freq: "مباشر",
    city: "العراق",
    url: "https://edge.mixlr.com/channel/vnvcj",
  },
  {
    id: "ashur",
    name: "راديو أشور",
    freq: "مباشر",
    city: "العراق",
    url: "https://eu7.fastcast4u.com/proxy/radioashur?mp=/1",
  },
  {
    id: "mradio",
    name: "إم راديو",
    freq: "105.5",
    city: "العراق",
    url: "https://usa13.fastcast4u.com/proxy/mradio02?mp=/1",
  },
  {
    id: "darussalam",
    name: "إذاعة دار السلام",
    freq: "91.1",
    city: "بغداد",
    url: "https://streams.radio.co/s0975ec186/listen",
  },
  {
    id: "shafaq",
    name: "راديو شفق",
    freq: "مباشر",
    city: "العراق",
    url: "https://radio.shafaq.com/radio",
  },
  {
    id: "bilad",
    name: "راديو البلاد",
    freq: "مباشر",
    city: "العراق",
    url: "https://streamer.radio.co/sb38bf6e66/listen",
  },
  {
    id: "quran-cairo",
    name: "إذاعة القرآن من القاهرة",
    freq: "قرآن",
    city: "عربي",
    url: "https://radio.xecod.com/station/quran-cairo",
  },
  {
    id: "fip",
    name: "إف آي بي",
    freq: "عالمي",
    city: "فرنسا",
    url: "https://icecast.radiofrance.fr/fip-midfi.mp3",
  },
  {
    id: "rfi",
    name: "إذاعة فرنسا الدولية",
    freq: "عالمي",
    city: "البث العالمي",
    url: "https://rfiafrique64k.ice.infomaniak.ch/rfimonde-64.mp3",
  },
] as const;

export type RadioStation = (typeof RADIO_STATIONS)[number];

export function radioOrigins(): string[] {
  return [...new Set(RADIO_STATIONS.map((station) => new URL(station.url).origin))];
}
