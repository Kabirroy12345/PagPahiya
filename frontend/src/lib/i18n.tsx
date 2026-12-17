import React, { createContext, useContext, useEffect, useState } from "react";

export type Lang = "en" | "hi";

const STORAGE_KEY = "pagpahiya_lang";

const DICT: Record<Lang, Record<string, string>> = {
  en: {
    "brand.tagline": "Proof of Safety",
    "nav.home": "Home",
    "nav.report": "Report",
    "nav.map": "Map",
    "nav.ride": "Ride",
    "nav.schools": "Schools",
    "nav.walk": "Walk",
    "nav.scorecard": "Scorecard",
    "nav.track": "Track",
    "nav.about": "About",
    "nav.staff": "Staff",
    "nav.admin": "Admin",
    "hero.badge": "Civic Road Safety Command · Two-Wheelers & Pedestrians",
    "hero.proofBadge": "Proof of Safety Enforced",
    "hero.titlePrefix": "A danger spot closes only when the",
    "hero.titleAccent": "danger goes down",
    "hero.subtitle":
      "PagPahiya connects two-wheeler riders, pedestrians, and parents directly to the responsible road agency—tracking every hazard from street pin to verified risk reduction.",
    "hero.ctaReport": "Report a danger",
    "hero.ctaMap": "View live map",
    "hero.ctaRide": "Ride Mode",
    "hero.ctaTrack": "Track code",
    "ward.heading": "Live Ward Status",
    "ward.subheading": "Real-time counts from active cases in the database",
    "ward.total": "Total Cases",
    "ward.open": "Open Hazards",
    "ward.high": "High Priority",
    "ward.overdue": "Overdue SLA",
    "ward.closed": "Verified Closed",
    "ride.title": "Ride Mode HUD",
    "ride.subtitle":
      "Spoken warnings ~150 m ahead of open hazards and roadworks. Zero location history stored.",
    "ride.helmetTitle": "Helmet Safety Checklist",
    "ride.startLive": "Start Live Ride",
    "ride.simulate": "Simulate Route",
    "ride.stop": "Stop Ride",
    "map.title": "Live Danger Map",
    "map.searchPlaceholder": "Search case ID, road, or landmark...",
    "scorecard.title": "Public Agency Scorecard",
  },
  hi: {
    "brand.tagline": "सुरक्षा का प्रमाण",
    "nav.home": "होम",
    "nav.report": "रिपोर्ट",
    "nav.map": "मैप",
    "nav.ride": "राइड",
    "nav.schools": "स्कूल",
    "nav.walk": "वॉक",
    "nav.scorecard": "स्कोरकार्ड",
    "nav.track": "ट्रैक",
    "nav.about": "परिचय",
    "nav.staff": "स्टाफ",
    "nav.admin": "एडमिन",
    "hero.badge": "नागरिक सड़क सुरक्षा मंच · दोपहिया और पैदल यात्री",
    "hero.proofBadge": "प्रूफ़ ऑफ़ सेफ्टी लागू",
    "hero.titlePrefix": "खतरनाक जगह तभी बंद होती है जब",
    "hero.titleAccent": "खतरा सच में कम हो",
    "hero.subtitle":
      "पगपहिया दोपहिया सवारों, पैदल यात्रियों और अभिभावकों को सीधे ज़िम्मेदार सड़क विभाग से जोड़ता है—रिपोर्ट से लेकर सत्यापित मरम्मत तक।",
    "hero.ctaReport": "खतरा रिपोर्ट करें",
    "hero.ctaMap": "लाइव मैप देखें",
    "hero.ctaRide": "राइड मोड",
    "hero.ctaTrack": "कोड ट्रैक करें",
    "ward.heading": "लाइव वार्ड स्थिति",
    "ward.subheading": "डेटाबेस में सक्रिय मामलों की ताज़ा संख्या",
    "ward.total": "कुल मामले",
    "ward.open": "सक्रिय खतरे",
    "ward.high": "उच्च प्राथमिकता",
    "ward.overdue": "समयसीमा पार",
    "ward.closed": "सत्यापित बंद",
    "ride.title": "राइड मोड (वॉइस रडार)",
    "ride.subtitle":
      "आगे ~150 मीटर के खतरों और सड़क कार्यों की आवाज़ चेतावनी। कोई लोकेशन इतिहास सेव नहीं होता।",
    "ride.helmetTitle": "हेलमेट सुरक्षा चेकलिस्ट",
    "ride.startLive": "लाइव राइड शुरू करें",
    "ride.simulate": "डेमो रूट चलाएं",
    "ride.stop": "राइड बंद करें",
    "map.title": "लाइव खतरा मैप",
    "map.searchPlaceholder": "केस आईडी, सड़क या जगह खोजें...",
    "scorecard.title": "सार्वजनिक विभाग स्कोरकार्ड",
  },
};

const HI_CATEGORY: Record<string, string> = {
  unsafe_junction: "खतरनाक चौराहा",
  missing_crossing: "ज़ेब्रा क्रॉसिंग नहीं है",
  obstruction_into_traffic: "सड़क पर बाधा",
  blocked_footpath: "बंद फुटपाथ",
  poor_lighting: "अंधेरा क्षेत्र",
  faded_crossing: "धुंधली क्रॉसिंग",
  pothole: "गहरा गड्ढा",
  damaged_footpath: "टूटा फुटपाथ",
  other: "सड़क खतरा",
};

interface I18nValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string) => string;
  formatRiderAlert: (params: {
    category: string;
    categoryLabel: string;
    distanceM: number;
    title: string;
    isDarkBoost: boolean;
    isRoadwork?: boolean;
  }) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      return saved === "hi" ? "hi" : "en";
    } catch {
      return "en";
    }
  });

  const setLang = (next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    document.documentElement.lang = lang === "hi" ? "hi" : "en";
  }, [lang]);

  const t = (key: string) => DICT[lang][key] ?? DICT.en[key] ?? key;

  const formatRiderAlert: I18nValue["formatRiderAlert"] = ({
    category,
    categoryLabel,
    distanceM,
    title,
    isDarkBoost,
    isRoadwork,
  }) => {
    const rounded = Math.round(distanceM);
    if (lang === "hi") {
      if (isRoadwork) {
        return `सावधान! आगे ${rounded} मीटर पर सड़क कार्य है: ${title}`;
      }
      const hiCat = isDarkBoost ? "अंधेरा क्षेत्र" : HI_CATEGORY[category] || categoryLabel;
      return `सावधान! आगे ${rounded} मीटर पर ${hiCat}: ${title}`;
    }
    if (isRoadwork) {
      return `Roadwork ahead, ${rounded} meters: ${title}`;
    }
    const prefix = isDarkBoost ? "Dark spot ahead" : `${categoryLabel} ahead`;
    return `${prefix}, ${rounded} meters: ${title}`;
  };

  return (
    <I18nContext.Provider value={{ lang, setLang, t, formatRiderAlert }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within I18nProvider");
  }
  return ctx;
}
