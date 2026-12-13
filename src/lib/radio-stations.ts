/** محطات بث حقيقي (audio/mpeg) وليس روابط زينو الميتة. المتصفح يشغّلها مباشرة. */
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
] as const;

export type RadioStation = (typeof RADIO_STATIONS)[number];

export function radioOrigins(): string[] {
  return [...new Set(RADIO_STATIONS.map((station) => new URL(station.url).origin))];
}
