export type HarfaaChannelStatus = "external" | "pending";

export type HarfaaProgramSlot = {
  at: string;
  title: string;
};

export type HarfaaChannel = {
  id: string;
  name: string;
  summary: string;
  status: HarfaaChannelStatus;
  /** بث خارجي موثّق فقط. القنوات قيد الاعتماد لا تحمل رابطاً. */
  streamUrl?: string;
  sourceName?: string;
  sourceNote: string;
  program: string;
  host: string;
  upcoming: HarfaaProgramSlot[];
};

export const HARFAA_CHANNELS: HarfaaChannel[] = [
  {
    id: "quran",
    name: "القرآن الكريم",
    summary: "تلاوة هادئة من بث خارجي موثّق، من غير إضافة أو تعليق.",
    status: "external",
    streamUrl: "https://backup.qurango.net/radio/tarateel",
    sourceName: "Qurango",
    sourceNote: "بث ترتيل عام من Qurango. ليس تسجيل حرفة، ولم يُولَّد آلياً.",
    program: "ترتيل",
    host: "إذاعة قرآن كريم",
    upcoming: [
      { at: "الآن", title: "ترتيل" },
      { at: "بعد الاعتماد", title: "مصحف مرتل بنسخة تراجعها حرفة" },
    ],
  },
  {
    id: "athkar",
    name: "أذكار الصباح والمساء",
    summary: "أذكار من بث عام موثّق، من غير إضافة أو تعليق.",
    status: "external",
    streamUrl: "https://backup.qurango.net/radio/athkar_sabah",
    sourceName: "Qurango",
    sourceNote: "بث أذكار عام من Qurango. ليس تسجيل حرفة، ولم يُولَّد آلياً.",
    program: "أذكار الصباح",
    host: "إذاعة أذكار",
    upcoming: [{ at: "الآن", title: "أذكار الصباح" }],
  },
  {
    id: "dua",
    name: "دعاء الصباح",
    summary: "دعاء عام مشترك. لا يُبث قبل مراجعة شخص مخول.",
    status: "pending",
    sourceNote: "لا يوجد تسجيل معتمد. المحتوى الديني الآلي ممنوع قبل المراجعة.",
    program: "بانتظار الاعتماد",
    host: "لم يُعيَّن",
    upcoming: [{ at: "بعد الاعتماد", title: "دعاء الصباح" }],
  },
  {
    id: "occasion",
    name: "الأدعية والمناسبات الدينية المشتركة",
    summary: "مناسبات جامعة من غير إساءة طائفية أو تحريض.",
    status: "pending",
    sourceNote: "لا يوجد تسجيل معتمد. التنوع الديني يُحترم ولا تُبث مادة تفريق.",
    program: "بانتظار الاعتماد",
    host: "لم يُعيَّن",
    upcoming: [{ at: "بعد الاعتماد", title: "مناسبة دينية مشتركة" }],
  },
  {
    id: "music",
    name: "الموسيقى والأغاني العراقية والعربية",
    summary: "لا تُبث أغنية قبل توفر تسجيل مملوك أو مرخّص.",
    status: "pending",
    sourceNote: "إذاعات الطرف الثالث في الاستوديو القديم ليست ترخيص بث لحرفة.",
    program: "بانتظار الاعتماد",
    host: "لم يُعيَّن",
    upcoming: [{ at: "بعد الاعتماد", title: "فقرة غناء ثم فاصل تعليمي" }],
  },
  {
    id: "learn",
    name: "حرفة التعليمية",
    summary: "شرح التسجيل والطلب والاتفاق والتقييم بعد اعتماد النص والصوت.",
    status: "pending",
    sourceNote: "النص التعليمي لم يُعتمد بعد، ولا يُبث صوت آلي قبل المراجعة.",
    program: "بانتظار الاعتماد",
    host: "فريق حرفة",
    upcoming: [
      { at: "بعد الاعتماد", title: "كيف تقدّم طلباً" },
      { at: "بعد الاعتماد", title: "كيف يتفق الطرفان على السعر" },
    ],
  },
  {
    id: "maker-rights",
    name: "حقوق الحرفيين",
    summary: "حقوق الكابتن في الأجر والتقييم والحساب، بعد اعتماد قانوني.",
    status: "pending",
    sourceNote: "لا تُبث معلومة قانونية قبل مراجعتها من شخص مخول.",
    program: "بانتظار الاعتماد",
    host: "فريق حرفة",
    upcoming: [{ at: "بعد الاعتماد", title: "حق الحرفي في تقييم واضح" }],
  },
  {
    id: "customer-rights",
    name: "حقوق الزبائن",
    summary: "حقوق الزبون في السعر والإنجاز والتقييم، بعد اعتماد قانوني.",
    status: "pending",
    sourceNote: "لا تُبث معلومة قانونية قبل مراجعتها من شخص مخول.",
    program: "بانتظار الاعتماد",
    host: "فريق حرفة",
    upcoming: [{ at: "بعد الاعتماد", title: "تأكيد الزبون لإنجاز العمل" }],
  },
  {
    id: "health",
    name: "الصحة والسلامة المجتمعية",
    summary: "إرشاد صحي عام فقط بعد اعتماد مختص. لا تشخيص ولا وصفة.",
    status: "pending",
    sourceNote: "المحتوى الصحي الآلي ممنوع قبل المراجعة.",
    program: "بانتظار الاعتماد",
    host: "لم يُعيَّن",
    upcoming: [{ at: "بعد الاعتماد", title: "إرشاد صحي عام" }],
  },
  {
    id: "environment",
    name: "البيئة والكهرباء والمياه والنظافة",
    summary: "ترشيد الكهرباء والماء والنظافة العامة بعد اعتماد النص.",
    status: "pending",
    sourceNote: "لا يوجد تسجيل معتمد بعد.",
    program: "بانتظار الاعتماد",
    host: "فريق حرفة",
    upcoming: [{ at: "بعد الاعتماد", title: "إطفاء الكهرباء عند مغادرة المنزل" }],
  },
  {
    id: "culture",
    name: "الثقافة والسلوك المجتمعي",
    summary: "احترام الجيران والممتلكات العامة والسلامة المرورية بعد الاعتماد.",
    status: "pending",
    sourceNote: "لا يوجد تسجيل معتمد بعد.",
    program: "بانتظار الاعتماد",
    host: "فريق حرفة",
    upcoming: [{ at: "بعد الاعتماد", title: "احترام الجار والطريق" }],
  },
  {
    id: "news",
    name: "أخبار وتحديثات حرفة",
    summary: "ما يعلنه فريق حرفة عن التطبيق فقط، بعد اعتماد البيان.",
    status: "pending",
    sourceNote: "لا تُبث أخبار مولّدة قبل اعتمادها. لا جمع للموقع من أجل الاستماع.",
    program: "بانتظار الاعتماد",
    host: "فريق حرفة",
    upcoming: [{ at: "بعد الاعتماد", title: "تحديثات التطبيق" }],
  },
];

export function channelById(id: string | null | undefined): HarfaaChannel {
  return HARFAA_CHANNELS.find((channel) => channel.id === id) ?? HARFAA_CHANNELS[0];
}

export function isPlayableChannel(channel: HarfaaChannel): boolean {
  return channel.status === "external" && typeof channel.streamUrl === "string" && channel.streamUrl.startsWith("https://");
}

export function parseFavoriteIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const known = new Set(HARFAA_CHANNELS.map((channel) => channel.id));
    return parsed.filter((id): id is string => typeof id === "string" && known.has(id));
  } catch {
    return [];
  }
}

/** محاولات إعادة الربط بعد الانقطاع. null يعني التوقف وإظهار الخطأ. */
export function nextReconnectDelay(attempt: number): number | null {
  if (attempt < 1 || attempt > 3) return null;
  return 2000 * 2 ** (attempt - 1);
}
