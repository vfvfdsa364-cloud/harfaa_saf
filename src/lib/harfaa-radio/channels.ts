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
    summary: "شرح اختيار الحرفة وإرسال الطلب والاتفاق على السعر.",
    status: "external",
    streamUrl: "/library/learn-long.mp3",
    sourceName: "حرفة",
    sourceNote: "تسجيل صوتي من حرفة يشرح استخدام التطبيق. ليس استشارة.",
    program: "كيف تقدّم طلباً",
    host: "مكتبة حرفة",
    upcoming: [{ at: "الآن", title: "كيف تقدّم طلباً" }],
  },
  {
    id: "maker-rights",
    name: "حقوق الحرفيين",
    summary: "كيف يصل الطلب للحرفي، ومتى يُغلق بعد تأكيد الزبون.",
    status: "external",
    streamUrl: "/library/maker-long.mp3",
    sourceName: "حرفة",
    sourceNote: "شرح لطريقة التطبيق، وليس فتوى قانونية.",
    program: "طلب الحرفي",
    host: "مكتبة حرفة",
    upcoming: [{ at: "الآن", title: "طلب الحرفي" }],
  },
  {
    id: "customer-rights",
    name: "حقوق الزبائن",
    summary: "كيف يرسل الزبون الطلب، ويتفق على السعر، ثم يؤكد الإنجاز.",
    status: "external",
    streamUrl: "/library/customer-long.mp3",
    sourceName: "حرفة",
    sourceNote: "شرح لطريقة التطبيق، وليس فتوى قانونية.",
    program: "طلب الزبون",
    host: "مكتبة حرفة",
    upcoming: [{ at: "الآن", title: "طلب الزبون" }],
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
    summary: "ترشيد الكهرباء والماء ووضع النفايات في مكانها.",
    status: "external",
    streamUrl: "/library/environment-long.mp3",
    sourceName: "حرفة",
    sourceNote: "ترشيد يومي بصوت حرفة. ليس استشارة فنية.",
    program: "ترشيد يومي",
    host: "مكتبة حرفة",
    upcoming: [{ at: "الآن", title: "ترشيد يومي" }],
  },
  {
    id: "culture",
    name: "فوائد الصلاة للمراهق",
    summary: "وقفة قصيرة وسط اليوم: ترك الهاتف، وهدوء النفس، ثم العودة إلى الدرس.",
    status: "external",
    streamUrl: "/library/teens-mind.mp3",
    sourceName: "حرفة",
    sourceNote: "توجيه قصير. ليست علاجاً نفسياً ولا تلاوة.",
    program: "فوائد الصلاة النفسية للمراهق",
    host: "مكتبة حرفة",
    upcoming: [{ at: "الآن", title: "فوائد الصلاة النفسية للمراهق" }],
  },
  {
    id: "news",
    name: "أخبار وتحديثات حرفة",
    summary: "ما هو موجود فعلاً في التطبيق الآن.",
    status: "external",
    streamUrl: "/library/news-long.mp3",
    sourceName: "حرفة",
    sourceNote: "بيان قصير عن حالة التطبيق. ليس خبراً خارجياً.",
    program: "تحديث حرفة",
    host: "مكتبة حرفة",
    upcoming: [{ at: "الآن", title: "تحديث حرفة" }],
  },
];

export function channelById(id: string | null | undefined): HarfaaChannel {
  return HARFAA_CHANNELS.find((channel) => channel.id === id) ?? HARFAA_CHANNELS[0];
}

export function isPlayableChannel(channel: HarfaaChannel): boolean {
  if (channel.status !== "external" || typeof channel.streamUrl !== "string") return false;
  return channel.streamUrl.startsWith("https://") || channel.streamUrl.startsWith("/library/");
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
