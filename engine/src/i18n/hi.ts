// DRAFT: must be checked by a native speaker on the team before the demo (BUILD.md, Report).
//
// Hindi for every sentence the engine and the server can show. Each key is the exact English sentence.
// Everyday Hindi, the way a family member would say it. Keep OTP, PIN, CVV, AI and 1600 as they are.
// Never use a word that means real, genuine or authentic for media or callers (no असली, सच्चा, वास्तविक),
// and never "spam". Words used throughout: sign = निशान, manipulation = छेड़छाड़, swapped face = बदला हुआ चेहरा,
// scammer = ठग, check with the person another way = उस इंसान से किसी और तरीके से पूछ लें.
// If an English sentence changes in words.ts or server/app/main.py, translate.test.ts fails until this
// table and te.ts are updated.

export const hi: Readonly<Record<string, string>> = {
  // words.ts: whyText, for every kind of check (photo, voice note, video, call)
  "First check that the photo is clear enough to test.": "पहले यह देखते हैं कि फ़ोटो टेस्ट करने लायक साफ़ है या नहीं।",
  "First check that the voice note is clear enough to test.": "पहले यह देखते हैं कि वॉइस नोट टेस्ट करने लायक साफ़ है या नहीं।",
  "First check that the video is clear enough to test.": "पहले यह देखते हैं कि वीडियो टेस्ट करने लायक साफ़ है या नहीं।",
  "First check that the call is clear enough to test.": "पहले यह देखते हैं कि कॉल टेस्ट करने लायक साफ़ है या नहीं।",
  "The photo test is the most useful test now, and it runs on this phone.":
    "अभी फ़ोटो टेस्ट सबसे काम का है, और यह इसी फ़ोन पर चलता है।",
  "Check that a small change to the photo does not flip the answer.":
    "देखते हैं कि फ़ोटो में छोटा सा बदलाव करने पर जवाब पलट तो नहीं जाता।",
  "Look for a label that says where the photo came from.":
    "देखते हैं कि फ़ोटो में कोई ऐसा लेबल है या नहीं, जो बताए कि यह कहाँ से आई है।",
  "Look for a label that says where the voice note came from.":
    "देखते हैं कि वॉइस नोट में कोई ऐसा लेबल है या नहीं, जो बताए कि यह कहाँ से आया है।",
  "Look for a label that says where the video came from.":
    "देखते हैं कि वीडियो में कोई ऐसा लेबल है या नहीं, जो बताए कि यह कहाँ से आया है।",
  "Look for a label that says where the call came from.":
    "देखते हैं कि कॉल में कोई ऐसा लेबल है या नहीं, जो बताए कि यह कहाँ से आई है।",
  "Learn how this person's face looks when they face the camera.":
    "यह समझ लेते हैं कि कैमरे की तरफ़ देखते समय इस इंसान का चेहरा कैसा दिखता है।",
  "Ask for a head turn. A swapped face often breaks when the head turns.":
    "सिर घुमाने को कहेंगे। सिर घूमने पर बदला हुआ चेहरा अक्सर बिगड़ जाता है।",
  "Ask for a hand across the face. A swapped face is often drawn over the fingers.":
    "चेहरे के आगे से हाथ फेरने को कहेंगे। बदला हुआ चेहरा अक्सर उंगलियों के ऊपर भी दिखने लगता है।",
  "There is a face in the photo, so a face-swap test helps.": "फ़ोटो में एक चेहरा है, इसलिए फ़ेस-स्वैप टेस्ट काम आएगा।",
  "There is a face in the voice note, so a face-swap test helps.": "वॉइस नोट में एक चेहरा है, इसलिए फ़ेस-स्वैप टेस्ट काम आएगा।",
  "There is a face in the video, so a face-swap test helps.": "वीडियो में एक चेहरा है, इसलिए फ़ेस-स्वैप टेस्ट काम आएगा।",
  "There is a face in the call, so a face-swap test helps.": "कॉल में एक चेहरा है, इसलिए फ़ेस-स्वैप टेस्ट काम आएगा।",
  "Check the voice for signs that it was made by AI.": "देखते हैं कि आवाज़ में AI से बनी होने के निशान हैं या नहीं।",

  // words.ts: consentWhy and consentFinding, for every kind of check
  "This test would help, but it sends the photo to our server, and you did not allow that.":
    "यह टेस्ट काम आता, लेकिन यह फ़ोटो को हमारे सर्वर पर भेजता है, और आपने इसकी इजाज़त नहीं दी।",
  "This test would help, but it sends the voice note to our server, and you did not allow that.":
    "यह टेस्ट काम आता, लेकिन यह वॉइस नोट को हमारे सर्वर पर भेजता है, और आपने इसकी इजाज़त नहीं दी।",
  "This test would help, but it sends the video to our server, and you did not allow that.":
    "यह टेस्ट काम आता, लेकिन यह वीडियो को हमारे सर्वर पर भेजता है, और आपने इसकी इजाज़त नहीं दी।",
  "This test would help, but it sends the call to our server, and you did not allow that.":
    "यह टेस्ट काम आता, लेकिन यह कॉल को हमारे सर्वर पर भेजता है, और आपने इसकी इजाज़त नहीं दी।",
  "Skipped. This test sends the photo to our server, and you did not allow that.":
    "छोड़ दिया। यह टेस्ट फ़ोटो को हमारे सर्वर पर भेजता है, और आपने इसकी इजाज़त नहीं दी।",
  "Skipped. This test sends the voice note to our server, and you did not allow that.":
    "छोड़ दिया। यह टेस्ट वॉइस नोट को हमारे सर्वर पर भेजता है, और आपने इसकी इजाज़त नहीं दी।",
  "Skipped. This test sends the video to our server, and you did not allow that.":
    "छोड़ दिया। यह टेस्ट वीडियो को हमारे सर्वर पर भेजता है, और आपने इसकी इजाज़त नहीं दी।",
  "Skipped. This test sends the call to our server, and you did not allow that.":
    "छोड़ दिया। यह टेस्ट कॉल को हमारे सर्वर पर भेजता है, और आपने इसकी इजाज़त नहीं दी।",

  // words.ts: tests that did not finish
  "This test could not finish.": "यह टेस्ट पूरा नहीं हो पाया।",
  "This test gave a result we cannot use.": "इस टेस्ट का नतीजा हमारे काम का नहीं निकला।",
  "This test took too long and was stopped.": "यह टेस्ट बहुत देर ले रहा था, इसलिए रोक दिया।",

  // words.ts: reasonText, for every cause, kind of check and kind of manipulation
  "Strong signs that this image was made by AI, and a second test agreed.":
    "इस तस्वीर के AI से बने होने के मज़बूत निशान हैं, और दूसरे टेस्ट ने भी यही कहा।",
  "Strong signs of a swapped face, and a second test agreed.":
    "चेहरा बदले जाने के मज़बूत निशान हैं, और दूसरे टेस्ट ने भी यही कहा।",
  "Strong signs that this voice was made by AI, and a second test agreed.":
    "इस आवाज़ के AI से बने होने के मज़बूत निशान हैं, और दूसरे टेस्ट ने भी यही कहा।",
  "Strong signs of manipulation, and a second test agreed.": "छेड़छाड़ के मज़बूत निशान हैं, और दूसरे टेस्ट ने भी यही कहा।",
  "Every test that applies found no sign of manipulation. No test can prove that nothing was changed.":
    "जो भी टेस्ट यहाँ काम के थे, किसी में भी छेड़छाड़ का निशान नहीं मिला। कोई भी टेस्ट यह साबित नहीं कर सकता कि कुछ नहीं बदला गया।",
  "The photo is too small or too blurred to test well.": "फ़ोटो बहुत छोटी या धुंधली है, ठीक से टेस्ट नहीं हो सकता।",
  "The voice note is too small or too blurred to test well.": "वॉइस नोट बहुत छोटा या धुंधला है, ठीक से टेस्ट नहीं हो सकता।",
  "The video is too small or too blurred to test well.": "वीडियो बहुत छोटा या धुंधला है, ठीक से टेस्ट नहीं हो सकता।",
  "The call is too small or too blurred to test well.": "कॉल बहुत छोटी या धुंधली है, ठीक से टेस्ट नहीं हो सकता।",
  "The other person left the call before the check finished. That is a warning, not proof.":
    "जांच पूरी होने से पहले ही दूसरे व्यक्ति ने कॉल छोड़ दी। यह एक चेतावनी है, सबूत नहीं।",
  "The person did not follow the instructions. That is a warning, not proof.":
    "सामने वाले ने वैसा नहीं किया जैसा कहा गया था। यह एक चेतावनी है, सबूत नहीं।",
  "A test that could help needs your permission to send the photo to our server.":
    "जो टेस्ट काम आ सकता है, उसके लिए फ़ोटो को हमारे सर्वर पर भेजने की आपकी इजाज़त चाहिए।",
  "A test that could help needs your permission to send the voice note to our server.":
    "जो टेस्ट काम आ सकता है, उसके लिए वॉइस नोट को हमारे सर्वर पर भेजने की आपकी इजाज़त चाहिए।",
  "A test that could help needs your permission to send the video to our server.":
    "जो टेस्ट काम आ सकता है, उसके लिए वीडियो को हमारे सर्वर पर भेजने की आपकी इजाज़त चाहिए।",
  "A test that could help needs your permission to send the call to our server.":
    "जो टेस्ट काम आ सकता है, उसके लिए कॉल को हमारे सर्वर पर भेजने की आपकी इजाज़त चाहिए।",
  "The voice test found strong signs that this voice was made by AI. No second test could confirm it.":
    "आवाज़ के टेस्ट में इस आवाज़ के AI से बने होने के मज़बूत निशान मिले। किसी दूसरे टेस्ट से यह पक्का नहीं हो पाया।",
  "This file carries a signed label from its maker saying it was made with AI.":
    "इस फ़ाइल पर इसे बनाने वाले का साइन किया हुआ लेबल है, जो कहता है कि इसे AI से बनाया गया है।",
  "One test found strong signs of manipulation, but no second test could confirm it.":
    "एक टेस्ट में छेड़छाड़ के मज़बूत निशान मिले, लेकिन किसी दूसरे टेस्ट से यह पक्का नहीं हो पाया।",
  "Some tests could not finish, so there is not enough to go on.":
    "कुछ टेस्ट पूरे नहीं हो पाए, इसलिए कुछ कहने के लिए काफ़ी जानकारी नहीं है।",
  "The check ran out of time before it found a clear answer.": "साफ़ जवाब मिलने से पहले ही समय ख़त्म हो गया।",
  "No test could run on this photo.": "इस फ़ोटो पर कोई भी टेस्ट नहीं चल पाया।",
  "No test could run on this voice note.": "इस वॉइस नोट पर कोई भी टेस्ट नहीं चल पाया।",
  "No test could run on this video.": "इस वीडियो पर कोई भी टेस्ट नहीं चल पाया।",
  "No test could run on this call.": "इस कॉल पर कोई भी टेस्ट नहीं चल पाया।",
  "The tests found no clear sign either way.": "टेस्ट से किसी भी तरफ़ का साफ़ इशारा नहीं मिला।",

  // words.ts: nextStepText, for every cause and kind of check
  "End the call. Do not send money or share anything. Contact the person on a number you already know.":
    "कॉल काट दें। पैसे न भेजें और कुछ भी शेयर न करें। उनसे ऐसे नंबर पर बात करें जो आपके पास पहले से है।",
  "Do not forward it or act on it. Ask the sender where it came from.":
    "इसे आगे फ़ॉरवर्ड न करें और इसके भरोसे कुछ न करें। भेजने वाले से पूछें कि यह कहाँ से आया।",
  "If it asks you to send money or act fast, still check with the person another way first.":
    "अगर इसमें पैसे भेजने या जल्दी कुछ करने को कहा जाए, तो भी पहले उस इंसान से किसी और तरीके से पूछ लें।",
  "Ask the sender for the original file, then check again.": "भेजने वाले से ओरिजिनल फ़ाइल माँगें, फिर दोबारा जाँचें।",
  "Do not act on anything from this call until you can check with the person another way.":
    "जब तक उस इंसान से किसी और तरीके से पूछ न लें, तब तक इस कॉल में कही गई किसी बात पर कुछ न करें।",
  "Allow the server test, or ask the person to join a live check.":
    "सर्वर टेस्ट की इजाज़त दें, या उस इंसान से लाइव चेक में आने को कहें।",
  "Allow the voice test and run the check again, or check with the person another way.":
    "वॉइस टेस्ट की इजाज़त देकर चेक फिर से करें, या उस इंसान से किसी और तरीके से पूछ लें।",
  "Run the live check again, or contact the person on a number you already know.":
    "लाइव चेक फिर से करें, या उनसे ऐसे नंबर पर बात करें जो आपके पास पहले से है।",
  "Ask where it came from, or ask the person to join a live check.":
    "पूछें कि यह कहाँ से आया, या उस इंसान से लाइव चेक में आने को कहें।",
  "Check your connection and try again.": "अपना इंटरनेट कनेक्शन देखें और फिर से कोशिश करें।",
  "Try again. If it keeps happening, check with the person another way.":
    "फिर से कोशिश करें। अगर बार-बार ऐसा हो, तो उस इंसान से किसी और तरीके से पूछ लें।",
  "Try a different file, or check with the person another way.":
    "कोई दूसरी फ़ाइल आज़माएँ, या उस इंसान से किसी और तरीके से पूछ लें।",
  "Check with the person another way, such as calling a number you already know.":
    "उस इंसान से किसी और तरीके से पूछ लें, जैसे किसी ऐसे नंबर पर कॉल करके जो आपके पास पहले से है।",

  // words.ts: callerWords. Never says a caller is who they claim to be.
  "They asked for an OTP. Your bank will never ask for one on a call.": "उन्होंने OTP माँगा। आपका बैंक कॉल पर कभी OTP नहीं माँगता।",
  "They asked for your CVV or PIN. Your bank will never ask for these.":
    "उन्होंने आपका CVV या PIN माँगा। आपका बैंक ये कभी नहीं माँगता।",
  "They asked for your card number. Your bank will never ask for it on a call.":
    "उन्होंने आपका कार्ड नंबर माँगा। आपका बैंक कॉल पर इसे कभी नहीं माँगता।",
  "They asked you to install an app. Scammers use apps to take control of your phone.":
    "उन्होंने आपसे एक ऐप इंस्टॉल करने को कहा। ठग आपका फ़ोन अपने कंट्रोल में लेने के लिए ऐप का इस्तेमाल करते हैं।",
  "Their details do not match your bank app.": "उनकी बताई जानकारी आपके बैंक ऐप से मेल नहीं खाती।",
  "They say they are your bank, but the number does not start with 1600. Banks in India must make service calls from 1600 numbers.":
    "वो कह रहे हैं कि वो आपके बैंक से हैं, लेकिन नंबर 1600 से शुरू नहीं होता। भारत में बैंकों को सर्विस कॉल 1600 वाले नंबरों से ही करनी होती हैं।",
  "They asked you to send money. Do not send any until you have checked.":
    "उन्होंने आपसे पैसे भेजने को कहा। जब तक आप पक्का न कर लें, एक रुपया भी न भेजें।",
  "They asked you to open a link. Do not open it.": "उन्होंने आपसे एक लिंक खोलने को कहा। उसे न खोलें।",
  "They asked you to stay on the call. Scammers do this so you cannot check. You can hang up.":
    "उन्होंने आपसे कॉल पर बने रहने को कहा। ठग ऐसा इसलिए करते हैं ताकि आप जाँच न कर सकें। आप कॉल काट सकते हैं।",
  "Police and government officers do not arrest anyone or ask for money over a phone or video call.":
    "पुलिस और सरकारी अफ़सर फ़ोन या वीडियो कॉल पर न किसी को अरेस्ट करते हैं, न पैसे माँगते हैं।",
  "Their details match your bank app, but some scammers know these details too, so this proves nothing.":
    "उनकी बताई जानकारी आपके बैंक ऐप से मेल खाती है, लेकिन कुछ ठगों को भी ये जानकारी पता होती है, इसलिए इससे कुछ साबित नहीं होता।",
  "Nothing they said proves who they are.": "उनकी किसी भी बात से यह साबित नहीं होता कि वो कौन हैं।",
  "Hang up and call the number printed on your card.": "कॉल काटें और अपने कार्ड पर छपे नंबर पर कॉल करें।",

  // words.ts: photoWords
  "The photo is large and clear enough to check.": "फ़ोटो जाँचने के लिए काफ़ी बड़ी और साफ़ है।",
  // contract/src/samples.ts still uses the older wording
  "The photo is sharp and large enough to check.": "फ़ोटो जाँचने के लिए काफ़ी साफ़ और बड़ी है।",
  // photo/quality.ts: added after the quality finding when the JPEG blocks are very strong
  "The photo has been compressed a lot, which makes checks less sure.":
    "इस फ़ोटो को बहुत ज़्यादा कंप्रेस किया गया है, इसलिए जाँच उतनी पक्की नहीं है।",
  "The photo is too small to check well.": "फ़ोटो बहुत छोटी है, ठीक से जाँच नहीं हो सकती।",
  "The photo is too blurred to check well.": "फ़ोटो बहुत धुंधली है, ठीक से जाँच नहीं हो सकती।",
  "The photo test found strong signs that this image was made by AI.":
    "फ़ोटो टेस्ट में इस तस्वीर के AI से बने होने के मज़बूत निशान मिले।",
  "The photo test found some signs that this image was made by AI.":
    "फ़ोटो टेस्ट में इस तस्वीर के AI से बने होने के कुछ निशान मिले।",
  "The photo test found no clear sign either way.": "फ़ोटो टेस्ट से किसी भी तरफ़ का साफ़ इशारा नहीं मिला।",
  "The photo test found no sign that this image was made by AI.":
    "फ़ोटो टेस्ट में इस तस्वीर के AI से बने होने का कोई निशान नहीं मिला।",
  "The sign held after a small change to the photo.": "फ़ोटो में छोटा सा बदलाव करने के बाद भी निशान बना रहा।",
  "The sign went away after a small change to the photo, so we do not trust it.":
    "फ़ोटो में छोटा सा बदलाव करते ही निशान गायब हो गया, इसलिए हम उस पर भरोसा नहीं कर रहे।",

  // words.ts: originWords, the origin label test. {1} is the signer's organisation, copied as it is.
  "This file carries no origin label. Most files do not.":
    "इस फ़ाइल पर यह बताने वाला कोई लेबल नहीं है कि यह कहाँ से आई। ज़्यादातर फ़ाइलों पर ऐसा लेबल नहीं होता।",
  "This file has an origin label that we could not read.":
    "इस फ़ाइल पर यह बताने वाला लेबल है कि यह कहाँ से आई, लेकिन हम उसे पढ़ नहीं पाए।",
  "The file's own label, signed by {1}, says it was made with AI.":
    "{1} के साइन किए हुए इस फ़ाइल के अपने लेबल के मुताबिक़, इसे AI से बनाया गया है।",
  "The file's own signed label says it was made with AI.":
    "इस फ़ाइल के अपने साइन किए हुए लेबल के मुताबिक़, इसे AI से बनाया गया है।",
  "The file's own label says it was made with AI, but the file was changed after it was signed.":
    "इस फ़ाइल के अपने लेबल के मुताबिक़ इसे AI से बनाया गया है, लेकिन साइन होने के बाद फ़ाइल बदली गई।",
  "The file's own label says it was made with AI, but we could not confirm who signed it.":
    "इस फ़ाइल के अपने लेबल के मुताबिक़ इसे AI से बनाया गया है, लेकिन हम पक्का नहीं कर पाए कि इस पर साइन किसने किया।",
  "The file's own label, signed by {1}, says it came from a camera.":
    "{1} के साइन किए हुए इस फ़ाइल के अपने लेबल के मुताबिक़, यह कैमरे से आई है।",
  "The file's own label, signed by {1}, does not say it was made with AI.":
    "{1} के साइन किए हुए इस फ़ाइल के अपने लेबल में यह नहीं लिखा कि इसे AI से बनाया गया है।",
  "The file's own signed label does not say it was made with AI.":
    "इस फ़ाइल के अपने साइन किए हुए लेबल में यह नहीं लिखा कि इसे AI से बनाया गया है।",
  "The file has an origin label, but we could not confirm who signed it or that the file is unchanged.":
    "इस फ़ाइल पर यह बताने वाला लेबल है कि यह कहाँ से आई, लेकिन हम पक्का नहीं कर पाए कि इस पर साइन किसने किया या फ़ाइल बदली नहीं गई।",

  // words.ts: liveWords. The first five are read by the other person on the call.
  "Please look straight at the camera.": "ज़रा सीधे कैमरे की तरफ़ देखिए।",
  "Please turn your head slowly to one side, then back.": "ज़रा अपना सिर धीरे-धीरे एक तरफ़ घुमाइए, फिर वापस सामने लाइए।",
  "Please pass your hand slowly across your face.": "ज़रा अपना हाथ धीरे-धीरे अपने चेहरे के आगे से गुज़ारिए।",
  "Sorry, we did not see that. Please try once more.": "माफ़ कीजिए, हमें वो दिखा नहीं। ज़रा एक बार और कीजिए।",
  "Please count from one to ten out loud.": "ज़रा एक से दस तक ज़ोर से गिनिए।",
  "No sound came from the other person to test.": "टेस्ट करने के लिए सामने वाले की तरफ़ से कोई आवाज़ नहीं आई।",
  "We learned how this face looks when facing the camera.": "कैमरे की तरफ़ देखते समय यह चेहरा कैसा दिखता है, यह हमने समझ लिया।",
  "No face was seen on the call.": "कॉल पर कोई चेहरा नहीं दिखा।",
  "The person did not turn their head far enough.": "सामने वाले ने सिर पूरा नहीं घुमाया।",
  "We did not see a hand pass across the face.": "हमें चेहरे के आगे से हाथ गुज़रता नहीं दिखा।",
  "The face stayed steady during the move.": "हिलते समय चेहरा बिना बिगड़े टिका रहा।",
  "The face flickered or jumped a little during the move.": "हिलते समय चेहरा थोड़ा झिलमिलाया या उछला।",
  "The face broke up or jumped during the move, which swapped faces often do.":
    "हिलते समय चेहरा बिखर गया या उछला। बदले हुए चेहरों में अक्सर ऐसा होता है।",

  // Engine errors a page may show (photo/model.ts, photo/prepare.ts, photo/worker.ts, photo/fetch-model.ts)
  "This photo could not be opened in this browser.": "यह फ़ोटो इस ब्राउज़र में नहीं खुल पाई।",
  "The photo model could not start.": "फ़ोटो मॉडल शुरू नहीं हो पाया।",
  "This browser cannot draw images.": "इस ब्राउज़र में फ़ोटो नहीं खुल पा रही।",
  "Could not load the photo model ({1}).": "फ़ोटो मॉडल लोड नहीं हो पाया ({1})।",
  "The photo model is not loaded.": "फ़ोटो मॉडल अभी लोड नहीं हुआ है।",

  // server/app/main.py: VOICE_WORDS and FACE_WORDS
  "The voice test found strong signs that this voice was made by AI.":
    "वॉइस टेस्ट में इस आवाज़ के AI से बने होने के मज़बूत निशान मिले।",
  "The voice test found some signs that this voice was made by AI.":
    "वॉइस टेस्ट में इस आवाज़ के AI से बने होने के कुछ निशान मिले।",
  "The voice test found no sign that this voice was made by AI.":
    "वॉइस टेस्ट में इस आवाज़ के AI से बने होने का कोई निशान नहीं मिला।",
  "The face-swap test found some signs of a swapped face. This test is still being tuned.":
    "फ़ेस-स्वैप टेस्ट में चेहरा बदले जाने के कुछ निशान मिले। इस टेस्ट को अभी सुधारा जा रहा है।",
  "The face-swap test found no sign of a swapped face.": "फ़ेस-स्वैप टेस्ट में चेहरा बदले जाने का कोई निशान नहीं मिला।",

  // server/app/main.py: other findings and errors
  "Media is sent to our server only after you agree. Nothing was checked.":
    "आपके हाँ कहने के बाद ही फ़ाइल हमारे सर्वर पर भेजी जाती है। कुछ भी जाँचा नहीं गया।",
  "No face was found in this photo.": "इस फ़ोटो में कोई चेहरा नहीं मिला।",
  "No face was found in this video.": "इस वीडियो में कोई चेहरा नहीं मिला।",
  "This video has no sound to check.": "इस वीडियो में जाँचने के लिए आवाज़ नहीं है।",
  "The file is larger than 25 MB.": "फ़ाइल 25 MB से बड़ी है।",
  "The file is empty.": "फ़ाइल खाली है।",
  "This photo is too large. Please send a smaller copy.": "यह फ़ोटो बहुत बड़ी है। इसकी छोटी कॉपी भेजें।",
  "Could not read this image.": "यह तस्वीर खुल नहीं पाई।",
  "Could not read this video.": "यह वीडियो खुल नहीं पाया।",
  "This video is {1} seconds long. Please send one of {2} seconds or less.":
    "यह वीडियो {1} सेकंड का है। {2} सेकंड या उससे छोटा वीडियो भेजें।",
  "The voice test is not ready yet ({1}). Try again in a minute.":
    "वॉइस टेस्ट अभी तैयार नहीं है ({1})। एक मिनट बाद फिर से कोशिश करें।",
  "The face test is not ready yet ({1}). Try again in a minute.":
    "फ़ेस टेस्ट अभी तैयार नहीं है ({1})। एक मिनट बाद फिर से कोशिश करें।",

  // remote/client.ts: remoteWords, when the model server cannot be used. {1} is the error number.
  "Media is sent to our server only after you agree. Nothing was sent.":
    "आपके हाँ कहने के बाद ही फ़ाइल हमारे सर्वर पर भेजी जाती है। कुछ भी नहीं भेजा गया।",
  "No server address is set.": "सर्वर का पता नहीं दिया गया है।",
  "Could not reach the model server. Check the connection and the server address.":
    "मॉडल सर्वर तक नहीं पहुँच पाए। अपना इंटरनेट कनेक्शन और सर्वर का पता देखें।",
  "The model server took too long to answer.": "मॉडल सर्वर ने जवाब देने में बहुत देर लगाई।",
  "The model server sent an answer we could not read.": "मॉडल सर्वर ने ऐसा जवाब भेजा जिसे हम पढ़ नहीं पाए।",
  "The model server could not check this file (error {1}).": "मॉडल सर्वर इस फ़ाइल को जाँच नहीं पाया (एरर {1})।",

  // Voice clip errors from the voice model code (server/vendor/voice/src/inference.py), passed on by the server
  "This clip is {1} s long. Please upload a clip between {2} and {3} seconds.":
    "यह क्लिप {1} सेकंड की है। {2} से {3} सेकंड के बीच की क्लिप भेजें।",
  "Could not read the audio file ({1}).": "ऑडियो फ़ाइल खुल नहीं पाई ({1})।",
  "Less than {1} s of speech is left after trimming silence.":
    "चुप्पी वाला हिस्सा हटाने के बाद {1} सेकंड से भी कम बातचीत बची।",

  // Sample results (contract/src/samples.ts), shown with the word "Sample" until real tests are connected
  "The photo test found strong signs of an AI-made image, and the sign held after a small change.":
    "फ़ोटो टेस्ट में AI से बनी तस्वीर के मज़बूत निशान मिले, और छोटा सा बदलाव करने के बाद भी निशान बना रहा।",
  "Do not forward this photo or act on it. Ask the sender where it came from.":
    "इस फ़ोटो को आगे फ़ॉरवर्ड न करें और इसके भरोसे कुछ न करें। भेजने वाले से पूछें कि यह कहाँ से आई।",
  "The photo test is the most useful test for a photo, and it runs on this phone.":
    "फ़ोटो के लिए फ़ोटो टेस्ट सबसे काम का है, और यह इसी फ़ोन पर चलता है।",
  "Every test that applies to this photo found no sign of manipulation. No test can prove a photo is untouched.":
    "इस फ़ोटो पर जो भी टेस्ट काम के थे, किसी में भी छेड़छाड़ का निशान नहीं मिला। कोई भी टेस्ट यह साबित नहीं कर सकता कि फ़ोटो से कोई छेड़छाड़ नहीं हुई।",
  "If this photo asks you to send money or act fast, check with the person another way first.":
    "अगर इस फ़ोटो में पैसे भेजने या जल्दी कुछ करने को कहा जाए, तो पहले उस इंसान से किसी और तरीके से पूछ लें।",
  "This photo has no label saying where it came from. That is common and means nothing on its own.":
    "इस फ़ोटो में ऐसा कोई लेबल नहीं है जो बताए कि यह कहाँ से आई है। ऐसा अक्सर होता है, और सिर्फ़ इससे कुछ पता नहीं चलता।",
  "This photo has a face, and the face-swap test did not run because it needs your permission to send the photo to our server.":
    "इस फ़ोटो में एक चेहरा है, और फ़ेस-स्वैप टेस्ट नहीं चला, क्योंकि उसके लिए फ़ोटो को हमारे सर्वर पर भेजने की आपकी इजाज़त चाहिए।",
  "Allow the face-swap test, or ask the person to join a live check.":
    "फ़ेस-स्वैप टेस्ट की इजाज़त दें, या उस इंसान से लाइव चेक में आने को कहें।",
  "The photo has a face, so a face-swap test would help.": "फ़ोटो में चेहरा है, इसलिए फ़ेस-स्वैप टेस्ट काम आ सकता है।",
  "They say they are your bank, but the number does not start with 1600.":
    "वो कह रहे हैं कि वो आपके बैंक से हैं, लेकिन नंबर 1600 से शुरू नहीं होता।",
  "They did not ask for an OTP, PIN or card number.": "उन्होंने OTP, PIN या कार्ड नंबर नहीं माँगा।",

  // Labels from CLAUDE.md section 3 (rules 1 and 3), for the pages
  "Likely manipulated": "लगता है छेड़छाड़ हुई है",
  "No sign of manipulation found": "छेड़छाड़ का कोई निशान नहीं मिला",
  "Inconclusive": "पक्का नहीं कह सकते",
  "Sample": "सैंपल",

  // call/room.ts callWords: thrown as PlainError when a call cannot start or ends
  "This call link is not valid. Ask for a new link.": "यह कॉल लिंक सही नहीं है। नया लिंक माँगें।",
  "Could not reach the call room. Check the connection and try again.": "कॉल रूम से जुड़ नहीं पाए। कनेक्शन देखें और फिर से कोशिश करें।",
  "This call already has two people. Ask for a new link.": "इस कॉल में पहले से दो लोग हैं। नया लिंक माँगें।",
  "The other person left the call.": "दूसरे व्यक्ति ने कॉल छोड़ दी।",
  "The call could not connect. Try again, or use another network.": "कॉल नहीं जुड़ पाई। फिर से कोशिश करें, या कोई दूसरा नेटवर्क इस्तेमाल करें।",
  "The call was cut off. Try again.": "कॉल बीच में कट गई। फिर से कोशिश करें।",
  "The call has ended.": "कॉल ख़त्म हो गई।",

  // face/finder.ts: thrown when the face finder cannot load
  "The face finder could not start.": "चेहरा ढूँढने वाला हिस्सा शुरू नहीं हो पाया।",
};
