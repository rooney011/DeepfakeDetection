import type { TestId } from "@deepfake/contract";
import type { AnswerDecision } from "./evidence";
import type { Language } from "./thresholds";

export interface CallerCopy {
  askedReasons: Record<"otp" | "cvv_or_pin" | "card_number" | "install_app", string>;
  detailsMismatch: string;
  non1600BankWarning: string;
  detailsMatchWarning: string;
  cannotConfirmDefault: string;
  nextStep: string;
}

export interface ReportCopy {
  why: Record<TestId, string>;
  reasons: Record<AnswerDecision["reasonKey"], string>;
  nextSteps: Record<AnswerDecision["reasonKey"], string>;
}

const CALLER_COPY: Record<Language, CallerCopy> = {
  en: {
    askedReasons: {
      otp: "Caller asked for an OTP. A real bank never asks for an OTP.",
      cvv_or_pin: "Caller asked for a CVV or PIN. Never share these on a call.",
      card_number: "Caller asked for your card number.",
      install_app: "Caller asked you to install an app, which can let them control your phone.",
    },
    detailsMismatch: "The details they gave did not match your own bank app.",
    non1600BankWarning:
      "Warning: Caller claims to be a bank from a number that does not start with 1600. Indian banks must make service calls from 1600 numbers.",
    detailsMatchWarning:
      "Correct details do not prove who is calling, because some scammers already know them.",
    cannotConfirmDefault: "There is not enough proof to confirm who is calling.",
    nextStep: "Hang up and call the number printed on your card.",
  },
  te: {
    askedReasons: {
      otp: "కాలర్ OTP అడిగారు. అసలైన బ్యాంకు ఎప్పుడూ OTP అడగదు.",
      cvv_or_pin: "కాలర్ CVV లేదా PIN అడిగారు. కాల్‌లో వీటిని ఎప్పుడూ చెప్పకండి.",
      card_number: "కాలర్ మీ కార్డు నంబర్ అడిగారు.",
      install_app: "కాలర్ ఒక యాప్ ఇన్‌స్టాల్ చేయమని అడిగారు. దీనివల్ల వారు మీ ఫోన్‌ను నియంత్రించవచ్చు.",
    },
    detailsMismatch: "వారు చెప్పిన వివరాలు మీ బ్యాంకు యాప్‌తో సరిపోలలేదు.",
    non1600BankWarning:
      "హెచ్చరిక: బ్యాంకు అని చెబుతున్న ఈ నంబర్ 1600 తో ప్రారంభం కాలేదు. భారతీయ బ్యాంకులు సేవా కాల్స్ 1600 నంబర్ల నుంచే చేయాలి.",
    detailsMatchWarning:
      "వివరాలు సరిపోలినంత మాత్రాన కాలర్ నిజమైనవారని కాదు. మోసగాళ్లకు కూడా కొన్ని వివరాలు తెలిసి ఉండవచ్చు.",
    cannotConfirmDefault: "కాల్ చేస్తున్నది ఎవరో నిర్ధారించడానికి తగిన ఆధారం లేదు.",
    nextStep: "కాల్ కట్ చేసి, మీ కార్డుపై ఉన్న నంబర్‌కు ఫోన్ చేయండి.",
  },
  hi: {
    askedReasons: {
      otp: "कॉलर ने OTP मांगा। असली बैंक कभी OTP नहीं मांगता।",
      cvv_or_pin: "कॉलर ने CVV या PIN मांगा। कॉल पर इन्हें कभी न बताएं।",
      card_number: "कॉलर ने आपका कार्ड नंबर मांगा।",
      install_app: "कॉलर ने ऐप इंस्टॉल करने को कहा, जिससे वे आपके फोन को नियंत्रित कर सकते हैं।",
    },
    detailsMismatch: "उन्होंने जो जानकारी दी वह आपके अपने बैंक ऐप से मेल नहीं खाती।",
    non1600BankWarning:
      "चेतावनी: बैंक होने का दावा करने वाला यह नंबर 1600 से शुरू नहीं होता। भारतीय बैंकों को सेवा कॉल 1600 नंबर से ही करने होते हैं।",
    detailsMatchWarning:
      "सही जानकारी बताने से पहचान साबित नहीं होती, क्योंकि कुछ ठगों को ये विवरण पहले से पता होते हैं।",
    cannotConfirmDefault: "कॉल करने वाले की पहचान की पुष्टि करने के लिए पर्याप्त प्रमाण नहीं हैं।",
    nextStep: "कॉल काटें और अपने कार्ड पर लिखे नंबर पर कॉल करें।",
  },
};

const REPORT_COPY: Record<Language, ReportCopy> = {
  en: {
    why: {
      quality: "Check if the file is clear and large enough to test.",
      photo: "Scan the photo for patterns left by AI image generators.",
      stability: "Re-test after a small crop and re-save to see if the sign holds.",
      origin: "Check file details for an AI origin tag.",
      live_look: "Record a baseline of the face looking at the camera.",
      live_turn: "Ask for a head turn and check if the face tracking breaks.",
      live_hand: "Ask for a hand across the face and check how the face behaves.",
      face_swap: "Check faces on the server for face-swap artifacts (with consent).",
      voice: "Check audio on the server for AI voice patterns (with consent).",
    },
    reasons: {
      likely_manipulated_photo:
        "Strong signs of an AI-made image were found, and a second check agreed.",
      likely_manipulated_face_swap:
        "Strong signs of a face swap were found across two checks.",
      likely_manipulated_voice:
        "Strong signs of an AI-generated voice were found across two checks.",
      likely_manipulated_general:
        "Two checks agreed on strong signs of manipulation.",
      no_sign_found:
        "All applicable checks ran and found no sign of manipulation.",
      inconclusive_quality:
        "The photo is too small or blurry to give a reliable result.",
      inconclusive_stability_failed:
        "The first sign disappeared after a small change, so it is not reliable.",
      inconclusive_face_server_refused:
        "A face was found in the photo, and the server face-swap check was not run.",
      inconclusive_live_refused:
        "The live movement check was not completed, so the result cannot be settled.",
      inconclusive_mixed:
        "The checks did not give enough agreement for a clear answer.",
    },
    nextSteps: {
      likely_manipulated_photo:
        "Do not trust this image on its own. Confirm it through an independent source before acting.",
      likely_manipulated_face_swap:
        "Do not rely on this video or call. Verify the person through another channel you trust.",
      likely_manipulated_voice:
        "Do not act on this voice note alone. Call the person back on a known number.",
      likely_manipulated_general:
        "Do not act on this media alone. Verify through a separate trusted channel.",
      no_sign_found:
        "No sign of manipulation was found, though no check can prove a file was not edited. Verify the source if it matters.",
      inconclusive_quality:
        "Ask for the original file directly instead of a forwarded or cropped copy, and check again.",
      inconclusive_stability_failed:
        "Ask for the original file and run the check again.",
      inconclusive_face_server_refused:
        "Run the server face-swap check with consent, or verify the person directly.",
      inconclusive_live_refused:
        "Ask the person to repeat the check or verify their identity on a separate trusted channel.",
      inconclusive_mixed:
        "Verify through a separate trusted channel before making any decision.",
    },
  },
  te: {
    why: {
      quality: "ఫైల్ స్పష్టంగా మరియు పరీక్షకు తగినంత పెద్దదిగా ఉందో లేదో చూడండి.",
      photo: "AI చిత్రాల నమూనాల కోసం ఫోటోను స్కాన్ చేయండి.",
      stability: "చిన్న మార్పు తర్వాత సంకేతం నిలబడుతుందో లేదో మళ్లీ పరీక్షించండి.",
      origin: "AI మూల ట్యాగ్ కోసం ఫైల్ వివరాలను తనిఖీ చేయండి.",
      live_look: "కెమెరా వైపు చూస్తున్న ముఖం యొక్క బేస్‌లైన్ తీసుకోండి.",
      live_turn: "తల తిప్పమని అడిగి ముఖం ట్రాకింగ్ మారుతుందో చూడండి.",
      live_hand: "ముఖానికి అడ్డంగా చెయ్యి పెట్టమని అడిగి ముఖం ఎలా మారుతుందో చూడండి.",
      face_swap: "సమ్మతితో సర్వర్‌లో ఫేస్-స్వాప్ గుర్తుల కోసం తనిఖీ చేయండి.",
      voice: "సమ్మతితో సర్వర్‌లో AI వాయిస్ నమూనాల కోసం తనిఖీ చేయండి.",
    },
    reasons: {
      likely_manipulated_photo:
        "AIతో తయారు చేసిన చిత్రం అని బలమైన సంకేతాలు కనిపించాయి, రెండో పరీక్ష కూడా అదే చెప్పింది.",
      likely_manipulated_face_swap:
        "రెండు పరీక్షల్లో ఫేస్-స్వాప్ సంకేతాలు బలంగా కనిపించాయి.",
      likely_manipulated_voice:
        "రెండు పరీక్షల్లో AI వాయిస్ సంకేతాలు బలంగా కనిపించాయి.",
      likely_manipulated_general:
        "మార్పు జరిగినట్లు రెండు పరీక్షల్లో బలమైన సంకేతాలు కనిపించాయి.",
      no_sign_found:
        "అన్ని పరీక్షలు జరిగాయి, మార్పు జరిగినట్లు ఎలాంటి సంకేతం కనిపించలేదు.",
      inconclusive_quality:
        "ఫోటో చాలా చిన్నదిగా లేదా అస్పష్టంగా ఉంది, కాబట్టి నమ్మదగిన ఫలితం ఇవ్వలేము.",
      inconclusive_stability_failed:
        "చిన్న మార్పు తర్వాత మొదటి సంకేతం పోయింది, కాబట్టి ఇది నమ్మదగినది కాదు.",
      inconclusive_face_server_refused:
        "ఫోటోలో ముఖం ఉంది, కానీ సర్వర్ ఫేస్-స్వాప్ పరీక్ష జరగలేదు.",
      inconclusive_live_refused:
        "లైవ్ కదలిక పరీక్ష పూర్తి కాలేదు, కాబట్టి స్పష్టమైన నిర్ణయం ఇవ్వలేము.",
      inconclusive_mixed:
        "స్పష్టమైన సమాధానం ఇవ్వడానికి పరీక్షలలో తగినంత ఏకాభిప్రాయం లేదు.",
    },
    nextSteps: {
      likely_manipulated_photo:
        "ఈ ఫోటోను మాత్రమే నమ్మకండి. నిర్ణయం తీసుకునే ముందు వేరే విశ్వసనీయ మార్గంలో నిర్ధారించుకోండి.",
      likely_manipulated_face_swap:
        "ఈ వీడియో లేదా కాల్‌ను నమ్మకండి. మీకు తెలిసిన మరో మార్గంలో వ్యక్తిని నిర్ధారించుకోండి.",
      likely_manipulated_voice:
        "ఈ వాయిస్ నోట్‌పై మాత్రమే ఆధారపడకండి. తెలిసిన నంబర్‌కు తిరిగి కాల్ చేయండి.",
      likely_manipulated_general:
        "ఈ ఫైల్‌ను మాత్రమే నమ్మకండి. వేరే విశ్వసనీయ మార్గంలో నిర్ధారించుకోండి.",
      no_sign_found:
        "మార్పు సంకేతం కనిపించలేదు, కానీ ఏ పరీక్షా నిజమైనదని పూర్తిగా నిరూపించలేదు. అవసరమైతే మూలాన్ని తనిఖీ చేయండి.",
      inconclusive_quality:
        "ఫార్వర్డ్ చేసిన కాపీ బదులు అసలు ఫైల్‌ను అడిగి మళ్లీ పరీక్షించండి.",
      inconclusive_stability_failed:
        "అసలు ఫైల్‌ను అడిగి మళ్లీ పరీక్షించండి.",
      inconclusive_face_server_refused:
        "సమ్మతితో సర్వర్ ఫేస్-స్వాప్ పరీక్ష చేయండి లేదా వ్యక్తిని నేరుగా నిర్ధారించుకోండి.",
      inconclusive_live_refused:
        "పరీక్షను మళ్లీ చేయమని అడగండి లేదా వేరే విశ్వసనీయ మార్గంలో నిర్ధారించుకోండి.",
      inconclusive_mixed:
        "నిర్ణయం తీసుకునే ముందు వేరే విశ్వసనీయ మార్గంలో నిర్ధారించుకోండి.",
    },
  },
  hi: {
    why: {
      quality: "जांचें कि फाइल साफ और जांच के लिए पर्याप्त बड़ी है या नहीं।",
      photo: "AI छवियों के पैटर्न के लिए फोटो को स्कैन करें।",
      stability: "छोटे बदलाव के बाद फिर जांचें कि संकेत टिकता है या नहीं।",
      origin: "AI मूल टैग के लिए फाइल का विवरण जांचें।",
      live_look: "कैमरे की ओर देखते हुए चेहरे का बेसलाइन रिकॉर्ड करें।",
      live_turn: "सिर घुमाने को कहें और देखें कि फेस ट्रैकिंग टूटती है या नहीं।",
      live_hand: "चेहरे के सामने हाथ ले जाने को कहें और चेहरे का व्यवहार जांचें।",
      face_swap: "सहमति के साथ सर्वर पर फेस-स्वैप के संकेतों की जांच करें।",
      voice: "सहमति के साथ सर्वर पर AI आवाज़ के पैटर्न की जांच करें।",
    },
    reasons: {
      likely_manipulated_photo:
        "AI से बनी छवि के मजबूत संकेत मिले और दूसरी जांच ने भी इसकी पुष्टि की।",
      likely_manipulated_face_swap:
        "दो जांचों में फेस-स्वैप के मजबूत संकेत मिले।",
      likely_manipulated_voice:
        "दो जांचों में AI आवाज़ के मजबूत संकेत मिले।",
      likely_manipulated_general:
        "दो जांचों में छेड़छाड़ के मजबूत संकेत मिले।",
      no_sign_found:
        "सभी लागू जांचें पूरी हुईं और छेड़छाड़ का कोई संकेत नहीं मिला।",
      inconclusive_quality:
        "फोटो बहुत छोटी या धुंधली है, इसलिए भरोसेमंद परिणाम नहीं मिल सका।",
      inconclusive_stability_failed:
        "छोटे बदलाव के बाद पहला संकेत गायब हो गया, इसलिए यह भरोसेमंद नहीं है।",
      inconclusive_face_server_refused:
        "फोटो में चेहरा है, लेकिन सर्वर फेस-स्वैप जांच नहीं की गई।",
      inconclusive_live_refused:
        "लाइव हलचल जांच पूरी नहीं हुई, इसलिए स्पष्ट उत्तर नहीं दिया जा सकता।",
      inconclusive_mixed:
        "स्पष्ट उत्तर देने के लिए जांचों में पर्याप्त सहमति नहीं मिली।",
    },
    nextSteps: {
      likely_manipulated_photo:
        "केवल इस छवि पर भरोसा न करें। आगे बढ़ने से पहले किसी स्वतंत्र स्रोत से पुष्टि करें।",
      likely_manipulated_face_swap:
        "इस वीडियो या कॉल पर भरोसा न करें। किसी दूसरे भरोसेमंद माध्यम से व्यक्ति की पुष्टि करें।",
      likely_manipulated_voice:
        "केवल इस वॉइस नोट पर कार्रवाई न करें। व्यक्ति को ज्ञात नंबर पर वापस कॉल करें।",
      likely_manipulated_general:
        "केवल इस फाइल पर भरोसा न करें। किसी अन्य भरोसेमंद माध्यम से पुष्टि करें।",
      no_sign_found:
        "छेड़छाड़ का कोई संकेत नहीं मिला, हालांकि कोई भी जांच यह साबित नहीं कर सकती कि फाइल बदली नहीं गई। ज़रूरत हो तो स्रोत जांचें।",
      inconclusive_quality:
        "फॉरवर्ड की गई कॉपी के बजाय मूल फाइल मांगें और फिर से जांच करें।",
      inconclusive_stability_failed:
        "मूल फाइल मांगें और फिर से जांच करें।",
      inconclusive_face_server_refused:
        "सहमति के साथ सर्वर फेस-स्वैप जांच चलाएं या व्यक्ति की सीधे पुष्टि करें।",
      inconclusive_live_refused:
        "जांच दोहराने को कहें या किसी अन्य भरोसेमंद माध्यम से पहचान की पुष्टि करें।",
      inconclusive_mixed:
        "कोई भी निर्णय लेने से पहले किसी अलग भरोसेमंद माध्यम से पुष्टि करें।",
    },
  },
};

export function getCallerText(lang: Language = "en"): CallerCopy {
  return CALLER_COPY[lang] ?? CALLER_COPY.en;
}

export function getReportText(lang: Language = "en"): ReportCopy {
  return REPORT_COPY[lang] ?? REPORT_COPY.en;
}
