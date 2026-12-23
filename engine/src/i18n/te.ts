// DRAFT: must be checked by a native speaker on the team before the demo (BUILD.md, Report).
//
// Telugu for every sentence the engine and the server can show. Each key is the exact English sentence.
// Everyday Telugu, the way a family member would say it. Keep OTP, PIN, CVV, AI and 1600 as they are.
// Never use a word that means real, genuine or authentic for media or callers, and never "spam".
// Words used throughout: sign = ఆనవాలు, manipulation = మార్పులు చేసిన, swapped face = మార్చిన ముఖం,
// scammer = మోసగాడు, check with the person another way = ఆ వ్యక్తిని వేరే విధంగా అడిగి తెలుసుకోండి.
// If an English sentence changes in words.ts or server/app/main.py, translate.test.ts fails until this
// table and hi.ts are updated.

export const te: Readonly<Record<string, string>> = {
  // words.ts: whyText, for every kind of check (photo, voice note, video, call)
  "First check that the photo is clear enough to test.": "ముందుగా, టెస్ట్ చేయడానికి ఫోటో సరిపడా స్పష్టంగా ఉందో లేదో చూస్తాం.",
  "First check that the voice note is clear enough to test.": "ముందుగా, టెస్ట్ చేయడానికి వాయిస్ నోట్ సరిపడా స్పష్టంగా ఉందో లేదో చూస్తాం.",
  "First check that the video is clear enough to test.": "ముందుగా, టెస్ట్ చేయడానికి వీడియో సరిపడా స్పష్టంగా ఉందో లేదో చూస్తాం.",
  "First check that the call is clear enough to test.": "ముందుగా, టెస్ట్ చేయడానికి కాల్ సరిపడా స్పష్టంగా ఉందో లేదో చూస్తాం.",
  "The photo test is the most useful test now, and it runs on this phone.":
    "ఇప్పుడు ఫోటో టెస్ట్ అన్నిటికంటే బాగా ఉపయోగపడుతుంది, ఇది ఈ ఫోన్‌లోనే జరుగుతుంది.",
  "Check that a small change to the photo does not flip the answer.":
    "ఫోటోలో చిన్న మార్పు చేస్తే జవాబు మారిపోతుందో లేదో చూస్తాం.",
  "Look for a label that says where the photo came from.": "ఫోటో ఎక్కడి నుంచి వచ్చిందో చెప్పే లేబుల్ ఏమైనా ఉందేమో చూస్తాం.",
  "Look for a label that says where the voice note came from.": "వాయిస్ నోట్ ఎక్కడి నుంచి వచ్చిందో చెప్పే లేబుల్ ఏమైనా ఉందేమో చూస్తాం.",
  "Look for a label that says where the video came from.": "వీడియో ఎక్కడి నుంచి వచ్చిందో చెప్పే లేబుల్ ఏమైనా ఉందేమో చూస్తాం.",
  "Look for a label that says where the call came from.": "కాల్ ఎక్కడి నుంచి వచ్చిందో చెప్పే లేబుల్ ఏమైనా ఉందేమో చూస్తాం.",
  "Learn how this person's face looks when they face the camera.":
    "ఈ వ్యక్తి కెమెరా వైపు చూస్తున్నప్పుడు వారి ముఖం ఎలా ఉంటుందో తెలుసుకుంటాం.",
  "Ask for a head turn. A swapped face often breaks when the head turns.":
    "తల తిప్పమని అడుగుతాం. తల తిప్పినప్పుడు మార్చిన ముఖం తరచుగా చెదిరిపోతుంది.",
  "Ask for a hand across the face. A swapped face is often drawn over the fingers.":
    "ముఖం ముందు నుంచి చేయి కదపమని అడుగుతాం. మార్చిన ముఖం తరచుగా వేళ్ల పైన కూడా కనిపిస్తుంది.",
  "There is a face in the photo, so a face-swap test helps.": "ఫోటోలో ఒక ముఖం ఉంది, అందుకే ఫేస్-స్వాప్ టెస్ట్ ఉపయోగపడుతుంది.",
  "There is a face in the voice note, so a face-swap test helps.": "వాయిస్ నోట్‌లో ఒక ముఖం ఉంది, అందుకే ఫేస్-స్వాప్ టెస్ట్ ఉపయోగపడుతుంది.",
  "There is a face in the video, so a face-swap test helps.": "వీడియోలో ఒక ముఖం ఉంది, అందుకే ఫేస్-స్వాప్ టెస్ట్ ఉపయోగపడుతుంది.",
  "There is a face in the call, so a face-swap test helps.": "కాల్‌లో ఒక ముఖం ఉంది, అందుకే ఫేస్-స్వాప్ టెస్ట్ ఉపయోగపడుతుంది.",
  "Check the voice for signs that it was made by AI.": "గొంతు AI తో చేసినట్టు ఆనవాళ్లు ఏమైనా ఉన్నాయేమో చూస్తాం.",

  // words.ts: consentWhy and consentFinding, for every kind of check
  "This test would help, but it sends the photo to our server, and you did not allow that.":
    "ఈ టెస్ట్ ఉపయోగపడేది, కానీ ఇది ఫోటోను మా సర్వర్‌కు పంపుతుంది. మీరు దానికి ఒప్పుకోలేదు.",
  "This test would help, but it sends the voice note to our server, and you did not allow that.":
    "ఈ టెస్ట్ ఉపయోగపడేది, కానీ ఇది వాయిస్ నోట్‌ను మా సర్వర్‌కు పంపుతుంది. మీరు దానికి ఒప్పుకోలేదు.",
  "This test would help, but it sends the video to our server, and you did not allow that.":
    "ఈ టెస్ట్ ఉపయోగపడేది, కానీ ఇది వీడియోను మా సర్వర్‌కు పంపుతుంది. మీరు దానికి ఒప్పుకోలేదు.",
  "This test would help, but it sends the call to our server, and you did not allow that.":
    "ఈ టెస్ట్ ఉపయోగపడేది, కానీ ఇది కాల్‌ను మా సర్వర్‌కు పంపుతుంది. మీరు దానికి ఒప్పుకోలేదు.",
  "Skipped. This test sends the photo to our server, and you did not allow that.":
    "వదిలేశాం. ఈ టెస్ట్ ఫోటోను మా సర్వర్‌కు పంపుతుంది, మీరు దానికి ఒప్పుకోలేదు.",
  "Skipped. This test sends the voice note to our server, and you did not allow that.":
    "వదిలేశాం. ఈ టెస్ట్ వాయిస్ నోట్‌ను మా సర్వర్‌కు పంపుతుంది, మీరు దానికి ఒప్పుకోలేదు.",
  "Skipped. This test sends the video to our server, and you did not allow that.":
    "వదిలేశాం. ఈ టెస్ట్ వీడియోను మా సర్వర్‌కు పంపుతుంది, మీరు దానికి ఒప్పుకోలేదు.",
  "Skipped. This test sends the call to our server, and you did not allow that.":
    "వదిలేశాం. ఈ టెస్ట్ కాల్‌ను మా సర్వర్‌కు పంపుతుంది, మీరు దానికి ఒప్పుకోలేదు.",

  // words.ts: tests that did not finish
  "This test could not finish.": "ఈ టెస్ట్ పూర్తి కాలేదు.",
  "This test gave a result we cannot use.": "ఈ టెస్ట్ ఇచ్చిన ఫలితాన్ని మేం వాడలేం.",
  "This test took too long and was stopped.": "ఈ టెస్ట్ చాలా సేపు పట్టింది, అందుకే ఆపేశాం.",

  // words.ts: reasonText, for every cause, kind of check and kind of manipulation
  "Strong signs that this image was made by AI, and a second test agreed.":
    "ఈ చిత్రం AI తో చేసినట్టు బలమైన ఆనవాళ్లు ఉన్నాయి, రెండో టెస్ట్ కూడా అదే చెప్పింది.",
  "Strong signs of a swapped face, and a second test agreed.":
    "ముఖం మార్చినట్టు బలమైన ఆనవాళ్లు ఉన్నాయి, రెండో టెస్ట్ కూడా అదే చెప్పింది.",
  "Strong signs that this voice was made by AI, and a second test agreed.":
    "ఈ గొంతు AI తో చేసినట్టు బలమైన ఆనవాళ్లు ఉన్నాయి, రెండో టెస్ట్ కూడా అదే చెప్పింది.",
  "Strong signs of manipulation, and a second test agreed.":
    "మార్పులు చేసినట్టు బలమైన ఆనవాళ్లు ఉన్నాయి, రెండో టెస్ట్ కూడా అదే చెప్పింది.",
  "Every test that applies found no sign of manipulation. No test can prove that nothing was changed.":
    "ఇక్కడ పనికొచ్చే ప్రతి టెస్ట్‌లోనూ మార్పులు చేసిన ఆనవాళ్లు ఏవీ కనిపించలేదు. ఏమీ మార్చలేదని రుజువు చేయడం ఏ టెస్ట్‌కీ సాధ్యం కాదు.",
  "The photo is too small or too blurred to test well.": "ఫోటో మరీ చిన్నగా లేదా మసకగా ఉంది, సరిగ్గా టెస్ట్ చేయలేం.",
  "The voice note is too small or too blurred to test well.": "వాయిస్ నోట్ మరీ చిన్నగా లేదా మసకగా ఉంది, సరిగ్గా టెస్ట్ చేయలేం.",
  "The video is too small or too blurred to test well.": "వీడియో మరీ చిన్నగా లేదా మసకగా ఉంది, సరిగ్గా టెస్ట్ చేయలేం.",
  "The call is too small or too blurred to test well.": "కాల్ మరీ చిన్నగా లేదా మసకగా ఉంది, సరిగ్గా టెస్ట్ చేయలేం.",
  "The other person left the call before the check finished. That is a warning, not proof.":
    "చెక్ పూర్తికాక ముందే అవతలి వ్యక్తి కాల్ నుంచి వెళ్ళిపోయారు. ఇది ఒక హెచ్చరిక మాత్రమే, రుజువు కాదు.",
  "The person did not follow the instructions. That is a warning, not proof.":
    "అవతలి వ్యక్తి చెప్పినట్టు చేయలేదు. ఇది ఒక హెచ్చరిక మాత్రమే, రుజువు కాదు.",
  "A test that could help needs your permission to send the photo to our server.":
    "ఉపయోగపడే ఒక టెస్ట్ కోసం ఫోటోను మా సర్వర్‌కు పంపాలి. దానికి మీ అనుమతి కావాలి.",
  "A test that could help needs your permission to send the voice note to our server.":
    "ఉపయోగపడే ఒక టెస్ట్ కోసం వాయిస్ నోట్‌ను మా సర్వర్‌కు పంపాలి. దానికి మీ అనుమతి కావాలి.",
  "A test that could help needs your permission to send the video to our server.":
    "ఉపయోగపడే ఒక టెస్ట్ కోసం వీడియోను మా సర్వర్‌కు పంపాలి. దానికి మీ అనుమతి కావాలి.",
  "A test that could help needs your permission to send the call to our server.":
    "ఉపయోగపడే ఒక టెస్ట్ కోసం కాల్‌ను మా సర్వర్‌కు పంపాలి. దానికి మీ అనుమతి కావాలి.",
  "The voice test found strong signs that this voice was made by AI. No second test could confirm it.":
    "వాయిస్ టెస్ట్‌లో ఈ గొంతు AI తో చేసినట్టు బలమైన ఆనవాళ్లు కనిపించాయి. రెండో టెస్ట్ ఏదీ దాన్ని ఖాయం చేయలేకపోయింది.",
  "This file carries a signed label from its maker saying it was made with AI.":
    "ఈ ఫైల్‌లో దాన్ని తయారుచేసినవారు సంతకం చేసిన లేబుల్ ఉంది. దీన్ని AI తో చేశారని ఆ లేబుల్ చెబుతోంది.",
  "One test found strong signs of manipulation, but no second test could confirm it.":
    "ఒక టెస్ట్‌లో మార్పులు చేసినట్టు బలమైన ఆనవాళ్లు కనిపించాయి, కానీ రెండో టెస్ట్ ఏదీ దాన్ని ఖాయం చేయలేకపోయింది.",
  "Some tests could not finish, so there is not enough to go on.":
    "కొన్ని టెస్ట్‌లు పూర్తి కాలేదు, అందుకే ఏమైనా చెప్పడానికి సరిపడా సమాచారం లేదు.",
  "The check ran out of time before it found a clear answer.": "స్పష్టమైన జవాబు దొరికేలోపే సమయం అయిపోయింది.",
  "No test could run on this photo.": "ఈ ఫోటోకి ఏ టెస్ట్ కూడా చేయలేకపోయాం.",
  "No test could run on this voice note.": "ఈ వాయిస్ నోట్‌కి ఏ టెస్ట్ కూడా చేయలేకపోయాం.",
  "No test could run on this video.": "ఈ వీడియోకి ఏ టెస్ట్ కూడా చేయలేకపోయాం.",
  "No test could run on this call.": "ఈ కాల్‌కి ఏ టెస్ట్ కూడా చేయలేకపోయాం.",
  "The tests found no clear sign either way.": "టెస్ట్‌లు ఏ వైపూ స్పష్టంగా చెప్పలేదు.",

  // words.ts: nextStepText, for every cause and kind of check
  "End the call. Do not send money or share anything. Contact the person on a number you already know.":
    "కాల్ కట్ చేయండి. డబ్బులు పంపకండి, ఏదీ షేర్ చేయకండి. మీకు ముందే తెలిసిన నంబర్‌లో ఆ వ్యక్తితో మాట్లాడండి.",
  "Do not forward it or act on it. Ask the sender where it came from.":
    "దీన్ని ఫార్వర్డ్ చేయకండి, దీన్ని నమ్మి ఏమీ చేయకండి. ఇది ఎక్కడి నుంచి వచ్చిందని పంపినవారిని అడగండి.",
  "If it asks you to send money or act fast, still check with the person another way first.":
    "ఇది డబ్బులు పంపమని లేదా తొందరగా ఏదైనా చేయమని అడిగితే, అయినా సరే ముందుగా ఆ వ్యక్తిని వేరే విధంగా అడిగి తెలుసుకోండి.",
  "Ask the sender for the original file, then check again.": "పంపినవారిని ఒరిజినల్ ఫైల్ అడిగి, మళ్ళీ చెక్ చేయండి.",
  "Do not act on anything from this call until you can check with the person another way.":
    "ఆ వ్యక్తిని వేరే విధంగా అడిగి తెలుసుకునే వరకు, ఈ కాల్‌లో చెప్పిన దేని మీదా ఏమీ చేయకండి.",
  "Allow the server test, or ask the person to join a live check.":
    "సర్వర్ టెస్ట్‌కు అనుమతి ఇవ్వండి, లేదా ఆ వ్యక్తిని లైవ్ చెక్‌లో చేరమని అడగండి.",
  "Allow the voice test and run the check again, or check with the person another way.":
    "వాయిస్ టెస్ట్‌కు అనుమతి ఇచ్చి చెక్ మళ్ళీ చేయండి, లేదా ఆ వ్యక్తిని వేరే విధంగా అడిగి తెలుసుకోండి.",
  "Run the live check again, or contact the person on a number you already know.":
    "లైవ్ చెక్ మళ్ళీ చేయండి, లేదా మీకు ముందే తెలిసిన నంబర్‌లో ఆ వ్యక్తితో మాట్లాడండి.",
  "Ask where it came from, or ask the person to join a live check.":
    "ఇది ఎక్కడి నుంచి వచ్చిందో అడగండి, లేదా ఆ వ్యక్తిని లైవ్ చెక్‌లో చేరమని అడగండి.",
  "Check your connection and try again.": "మీ నెట్ కనెక్షన్ చూసుకుని, మళ్ళీ ప్రయత్నించండి.",
  "Try again. If it keeps happening, check with the person another way.":
    "మళ్ళీ ప్రయత్నించండి. ఇలాగే జరుగుతుంటే, ఆ వ్యక్తిని వేరే విధంగా అడిగి తెలుసుకోండి.",
  "Try a different file, or check with the person another way.":
    "వేరే ఫైల్‌తో ప్రయత్నించండి, లేదా ఆ వ్యక్తిని వేరే విధంగా అడిగి తెలుసుకోండి.",
  "Check with the person another way, such as calling a number you already know.":
    "ఆ వ్యక్తిని వేరే విధంగా అడిగి తెలుసుకోండి, ఉదాహరణకు మీకు ముందే తెలిసిన నంబర్‌కు కాల్ చేసి.",

  // words.ts: callerWords. Never says a caller is who they claim to be.
  "They asked for an OTP. Your bank will never ask for one on a call.":
    "వాళ్ళు OTP అడిగారు. మీ బ్యాంక్ కాల్‌లో ఎప్పుడూ OTP అడగదు.",
  "They asked for your CVV or PIN. Your bank will never ask for these.":
    "వాళ్ళు మీ CVV లేదా PIN అడిగారు. మీ బ్యాంక్ వీటిని ఎప్పుడూ అడగదు.",
  "They asked for your card number. Your bank will never ask for it on a call.":
    "వాళ్ళు మీ కార్డ్ నంబర్ అడిగారు. మీ బ్యాంక్ కాల్‌లో దాన్ని ఎప్పుడూ అడగదు.",
  "They asked you to install an app. Scammers use apps to take control of your phone.":
    "వాళ్ళు మిమ్మల్ని ఒక యాప్ ఇన్‌స్టాల్ చేయమన్నారు. మీ ఫోన్‌ను తమ చేతిలోకి తీసుకోవడానికి మోసగాళ్లు యాప్‌లు వాడతారు.",
  "Their details do not match your bank app.": "వాళ్ళు చెప్పిన వివరాలు మీ బ్యాంక్ యాప్‌లో ఉన్నవాటితో సరిపోలడం లేదు.",
  "They say they are your bank, but the number does not start with 1600. Banks in India must make service calls from 1600 numbers.":
    "వాళ్ళు మీ బ్యాంక్ నుంచి అని చెబుతున్నారు, కానీ నంబర్ 1600 తో మొదలవడం లేదు. ఇండియాలో బ్యాంకులు సర్వీస్ కాల్స్ 1600 నంబర్ల నుంచే చేయాలి.",
  "They asked you to send money. Do not send any until you have checked.":
    "వాళ్ళు మిమ్మల్ని డబ్బులు పంపమన్నారు. సరిచూసుకునే వరకు ఒక్క రూపాయి కూడా పంపకండి.",
  "They asked you to open a link. Do not open it.": "వాళ్ళు మిమ్మల్ని ఒక లింక్ ఓపెన్ చేయమన్నారు. దాన్ని ఓపెన్ చేయకండి.",
  "They asked you to stay on the call. Scammers do this so you cannot check. You can hang up.":
    "వాళ్ళు మిమ్మల్ని కాల్ కట్ చేయొద్దన్నారు. మీరు సరిచూసుకోకుండా ఉండటానికి మోసగాళ్లు ఇలా చేస్తారు. మీరు కాల్ కట్ చేయొచ్చు.",
  "Police and government officers do not arrest anyone or ask for money over a phone or video call.":
    "పోలీసులు గానీ, ప్రభుత్వ అధికారులు గానీ ఫోన్ లేదా వీడియో కాల్‌లో ఎవరినీ అరెస్ట్ చేయరు, డబ్బులు అడగరు.",
  "Their details match your bank app, but some scammers know these details too, so this proves nothing.":
    "వాళ్ళు చెప్పిన వివరాలు మీ బ్యాంక్ యాప్‌తో సరిపోతున్నాయి, కానీ కొందరు మోసగాళ్లకు కూడా ఈ వివరాలు తెలుసు. కాబట్టి దీనితో ఏమీ రుజువు కాదు.",
  "Nothing they said proves who they are.": "వాళ్ళు చెప్పిన ఏ మాటా వాళ్ళు ఎవరో రుజువు చేయదు.",
  "Hang up and call the number printed on your card.": "కాల్ కట్ చేసి, మీ కార్డ్ మీద ఉన్న నంబర్‌కు కాల్ చేయండి.",

  // words.ts: photoWords
  "The photo is large and clear enough to check.": "ఫోటో చెక్ చేయడానికి సరిపడా పెద్దగా, స్పష్టంగా ఉంది.",
  // contract/src/samples.ts still uses the older wording
  "The photo is sharp and large enough to check.": "ఫోటో చెక్ చేయడానికి సరిపడా స్పష్టంగా, పెద్దగా ఉంది.",
  // photo/quality.ts: added after the quality finding when the JPEG blocks are very strong
  "The photo has been compressed a lot, which makes checks less sure.":
    "ఈ ఫోటోను చాలా కంప్రెస్ చేశారు, అందుకే చెక్‌లు అంత ఖచ్చితంగా ఉండవు.",
  "The photo is too small to check well.": "ఫోటో మరీ చిన్నగా ఉంది, సరిగ్గా చెక్ చేయలేం.",
  "The photo is too blurred to check well.": "ఫోటో మరీ మసకగా ఉంది, సరిగ్గా చెక్ చేయలేం.",
  "The photo test found strong signs that this image was made by AI.":
    "ఫోటో టెస్ట్‌లో ఈ చిత్రం AI తో చేసినట్టు బలమైన ఆనవాళ్లు కనిపించాయి.",
  "The photo test found some signs that this image was made by AI.":
    "ఫోటో టెస్ట్‌లో ఈ చిత్రం AI తో చేసినట్టు కొన్ని ఆనవాళ్లు కనిపించాయి.",
  "The photo test found no clear sign either way.": "ఫోటో టెస్ట్ ఏ వైపూ స్పష్టంగా చెప్పలేదు.",
  "The photo test found no sign that this image was made by AI.":
    "ఫోటో టెస్ట్‌లో ఈ చిత్రం AI తో చేసినట్టు ఏ ఆనవాళ్లూ కనిపించలేదు.",
  "The sign held after a small change to the photo.": "ఫోటోలో చిన్న మార్పు చేసినా ఆ ఆనవాలు అలాగే ఉంది.",
  "The sign went away after a small change to the photo, so we do not trust it.":
    "ఫోటోలో చిన్న మార్పు చేయగానే ఆ ఆనవాలు పోయింది, అందుకే దాన్ని నమ్మడం లేదు.",

  // words.ts: originWords, the origin label test. {1} is the signer's organisation, copied as it is.
  "This file carries no origin label. Most files do not.":
    "ఈ ఫైల్‌కి ఇది ఎక్కడి నుంచి వచ్చిందో చెప్పే లేబుల్ లేదు. చాలా ఫైల్స్‌కి ఇలాంటి లేబుల్ ఉండదు.",
  "This file has an origin label that we could not read.":
    "ఈ ఫైల్‌కి ఇది ఎక్కడి నుంచి వచ్చిందో చెప్పే లేబుల్ ఉంది, కానీ దాన్ని మేము చదవలేకపోయాం.",
  "The file's own label, signed by {1}, says it was made with AI.":
    "{1} సంతకం చేసిన ఈ ఫైల్ సొంత లేబుల్, దీన్ని AI తో చేశారని చెబుతోంది.",
  "The file's own signed label says it was made with AI.": "సంతకం ఉన్న ఈ ఫైల్ సొంత లేబుల్, దీన్ని AI తో చేశారని చెబుతోంది.",
  "The file's own label says it was made with AI, but the file was changed after it was signed.":
    "ఈ ఫైల్ సొంత లేబుల్ దీన్ని AI తో చేశారని చెబుతోంది, కానీ సంతకం చేసిన తర్వాత ఫైల్ మారింది.",
  "The file's own label says it was made with AI, but we could not confirm who signed it.":
    "ఈ ఫైల్ సొంత లేబుల్ దీన్ని AI తో చేశారని చెబుతోంది, కానీ దానిపై సంతకం చేసింది ఎవరో మేము ఖాయం చేయలేకపోయాం.",
  "The file's own label, signed by {1}, says it came from a camera.":
    "{1} సంతకం చేసిన ఈ ఫైల్ సొంత లేబుల్, ఇది కెమెరా నుంచి వచ్చిందని చెబుతోంది.",
  "The file's own label, signed by {1}, does not say it was made with AI.":
    "{1} సంతకం చేసిన ఈ ఫైల్ సొంత లేబుల్, దీన్ని AI తో చేశారని చెప్పడం లేదు.",
  "The file's own signed label does not say it was made with AI.":
    "సంతకం ఉన్న ఈ ఫైల్ సొంత లేబుల్, దీన్ని AI తో చేశారని చెప్పడం లేదు.",
  "The file has an origin label, but we could not confirm who signed it or that the file is unchanged.":
    "ఈ ఫైల్‌కి ఇది ఎక్కడి నుంచి వచ్చిందో చెప్పే లేబుల్ ఉంది, కానీ దానిపై సంతకం చేసింది ఎవరో, ఫైల్ మారలేదో లేదో మేము ఖాయం చేయలేకపోయాం.",

  // words.ts: liveWords. The first five are read by the other person on the call.
  "Please look straight at the camera.": "దయచేసి కెమెరా వైపు నేరుగా చూడండి.",
  "Please turn your head slowly to one side, then back.": "దయచేసి మీ తలని నెమ్మదిగా ఒక పక్కకు తిప్పి, మళ్ళీ ముందుకు తిప్పండి.",
  "Please pass your hand slowly across your face.": "దయచేసి మీ చేతిని ముఖం ముందు నుంచి నెమ్మదిగా అడ్డంగా కదపండి.",
  "Sorry, we did not see that. Please try once more.": "క్షమించండి, మాకు అది కనిపించలేదు. దయచేసి ఇంకోసారి చేయండి.",
  "Please count from one to ten out loud.": "దయచేసి ఒకటి నుంచి పది వరకు గట్టిగా లెక్కపెట్టండి.",
  "No sound came from the other person to test.": "టెస్ట్ చేయడానికి అవతలి వ్యక్తి నుంచి ఏ శబ్దమూ రాలేదు.",
  "We learned how this face looks when facing the camera.": "కెమెరా వైపు చూస్తున్నప్పుడు ఈ ముఖం ఎలా ఉంటుందో తెలుసుకున్నాం.",
  "No face was seen on the call.": "కాల్‌లో ఏ ముఖమూ కనిపించలేదు.",
  "The person did not turn their head far enough.": "అవతలి వ్యక్తి తలని సరిపడా తిప్పలేదు.",
  "We did not see a hand pass across the face.": "ముఖం ముందు నుంచి చేయి వెళ్ళడం మాకు కనిపించలేదు.",
  "The face stayed steady during the move.": "కదిలేటప్పుడు ముఖం చెదరకుండా అలాగే ఉంది.",
  "The face flickered or jumped a little during the move.": "కదిలేటప్పుడు ముఖం కొంచెం మిణుకుమంది లేదా గెంతింది.",
  "The face broke up or jumped during the move, which swapped faces often do.":
    "కదిలేటప్పుడు ముఖం చెదిరిపోయింది లేదా గెంతింది. మార్చిన ముఖాలు తరచుగా ఇలాగే చేస్తాయి.",

  // Engine errors a page may show (photo/model.ts, photo/prepare.ts, photo/worker.ts, photo/fetch-model.ts)
  "This photo could not be opened in this browser.": "ఈ ఫోటోను ఈ బ్రౌజర్‌లో తెరవలేకపోయాం.",
  "The photo model could not start.": "ఫోటో మోడల్ మొదలవలేదు.",
  "This browser cannot draw images.": "ఈ బ్రౌజర్‌లో ఫోటోను తెరవడం కుదరడం లేదు.",
  "Could not load the photo model ({1}).": "ఫోటో మోడల్‌ను లోడ్ చేయలేకపోయాం ({1}).",
  "The photo model is not loaded.": "ఫోటో మోడల్ ఇంకా లోడ్ కాలేదు.",

  // server/app/main.py: VOICE_WORDS and FACE_WORDS
  "The voice test found strong signs that this voice was made by AI.":
    "వాయిస్ టెస్ట్‌లో ఈ గొంతు AI తో చేసినట్టు బలమైన ఆనవాళ్లు కనిపించాయి.",
  "The voice test found some signs that this voice was made by AI.":
    "వాయిస్ టెస్ట్‌లో ఈ గొంతు AI తో చేసినట్టు కొన్ని ఆనవాళ్లు కనిపించాయి.",
  "The voice test found no sign that this voice was made by AI.":
    "వాయిస్ టెస్ట్‌లో ఈ గొంతు AI తో చేసినట్టు ఏ ఆనవాళ్లూ కనిపించలేదు.",
  "The face-swap test found some signs of a swapped face. This test is still being tuned.":
    "ఫేస్-స్వాప్ టెస్ట్‌లో ముఖం మార్చినట్టు కొన్ని ఆనవాళ్లు కనిపించాయి. ఈ టెస్ట్‌ను ఇంకా సరిచేస్తున్నాం.",
  "The face-swap test found no sign of a swapped face.": "ఫేస్-స్వాప్ టెస్ట్‌లో ముఖం మార్చినట్టు ఏ ఆనవాళ్లూ కనిపించలేదు.",

  // server/app/main.py: other findings and errors
  "Media is sent to our server only after you agree. Nothing was checked.":
    "మీరు ఒప్పుకున్న తర్వాతే మీ ఫైల్‌ను మా సర్వర్‌కు పంపుతాం. ఏమీ చెక్ చేయలేదు.",
  "No face was found in this photo.": "ఈ ఫోటోలో ఏ ముఖమూ కనిపించలేదు.",
  "No face was found in this video.": "ఈ వీడియోలో ఏ ముఖమూ కనిపించలేదు.",
  "This video has no sound to check.": "ఈ వీడియోలో చెక్ చేయడానికి సౌండ్ లేదు.",
  "The file is larger than 25 MB.": "ఫైల్ 25 MB కంటే పెద్దగా ఉంది.",
  "The file is empty.": "ఫైల్ ఖాళీగా ఉంది.",
  "This photo is too large. Please send a smaller copy.": "ఈ ఫోటో మరీ పెద్దగా ఉంది. దయచేసి చిన్న కాపీ పంపండి.",
  "Could not read this image.": "ఈ చిత్రాన్ని తెరవలేకపోయాం.",
  "Could not read this video.": "ఈ వీడియోను తెరవలేకపోయాం.",
  "This video is {1} seconds long. Please send one of {2} seconds or less.":
    "ఈ వీడియో {1} సెకన్లు ఉంది. దయచేసి {2} సెకన్లు లేదా అంతకంటే తక్కువ ఉన్న వీడియో పంపండి.",
  "The voice test is not ready yet ({1}). Try again in a minute.":
    "వాయిస్ టెస్ట్ ఇంకా సిద్ధంగా లేదు ({1}). ఒక నిమిషం తర్వాత మళ్ళీ ప్రయత్నించండి.",
  "The face test is not ready yet ({1}). Try again in a minute.":
    "ఫేస్ టెస్ట్ ఇంకా సిద్ధంగా లేదు ({1}). ఒక నిమిషం తర్వాత మళ్ళీ ప్రయత్నించండి.",

  // remote/client.ts: remoteWords, when the model server cannot be used. {1} is the error number.
  "Media is sent to our server only after you agree. Nothing was sent.":
    "మీరు ఒప్పుకున్న తర్వాతే మీ ఫైల్‌ను మా సర్వర్‌కు పంపుతాం. ఏమీ పంపలేదు.",
  "No server address is set.": "సర్వర్ అడ్రస్ ఏదీ ఇవ్వలేదు.",
  "Could not reach the model server. Check the connection and the server address.":
    "మోడల్ సర్వర్‌ను చేరుకోలేకపోయాం. మీ నెట్ కనెక్షన్, సర్వర్ అడ్రస్ చూసుకోండి.",
  "The model server took too long to answer.": "మోడల్ సర్వర్ జవాబు ఇవ్వడానికి చాలా సేపు పట్టింది.",
  "The model server sent an answer we could not read.": "మోడల్ సర్వర్ పంపిన జవాబును మేం చదవలేకపోయాం.",
  "The model server could not check this file (error {1}).": "మోడల్ సర్వర్ ఈ ఫైల్‌ను చెక్ చేయలేకపోయింది (ఎర్రర్ {1}).",

  // Voice clip errors from the voice model code (server/vendor/voice/src/inference.py), passed on by the server
  "This clip is {1} s long. Please upload a clip between {2} and {3} seconds.":
    "ఈ క్లిప్ {1} సెకన్లు ఉంది. దయచేసి {2} నుంచి {3} సెకన్ల మధ్య ఉన్న క్లిప్ పంపండి.",
  "Could not read the audio file ({1}).": "ఆడియో ఫైల్‌ను తెరవలేకపోయాం ({1}).",
  "Less than {1} s of speech is left after trimming silence.": "నిశ్శబ్దం తీసేశాక {1} సెకన్ల కంటే తక్కువ మాటలే మిగిలాయి.",

  // Sample results (contract/src/samples.ts), shown with the word "Sample" until real tests are connected
  "The photo test found strong signs of an AI-made image, and the sign held after a small change.":
    "ఫోటో టెస్ట్‌లో ఇది AI తో చేసిన చిత్రం అని బలమైన ఆనవాళ్లు కనిపించాయి, చిన్న మార్పు చేసినా ఆ ఆనవాలు అలాగే ఉంది.",
  "Do not forward this photo or act on it. Ask the sender where it came from.":
    "ఈ ఫోటోను ఫార్వర్డ్ చేయకండి, దీన్ని నమ్మి ఏమీ చేయకండి. ఇది ఎక్కడి నుంచి వచ్చిందని పంపినవారిని అడగండి.",
  "The photo test is the most useful test for a photo, and it runs on this phone.":
    "ఫోటోకి ఫోటో టెస్ట్ అన్నిటికంటే బాగా ఉపయోగపడుతుంది, ఇది ఈ ఫోన్‌లోనే జరుగుతుంది.",
  "Every test that applies to this photo found no sign of manipulation. No test can prove a photo is untouched.":
    "ఈ ఫోటోకి పనికొచ్చే ప్రతి టెస్ట్‌లోనూ మార్పులు చేసిన ఆనవాళ్లు ఏవీ కనిపించలేదు. ఫోటోలో ఏమీ మార్చలేదని రుజువు చేయడం ఏ టెస్ట్‌కీ సాధ్యం కాదు.",
  "If this photo asks you to send money or act fast, check with the person another way first.":
    "ఈ ఫోటో మిమ్మల్ని డబ్బులు పంపమని లేదా తొందరగా ఏదైనా చేయమని అడిగితే, ముందుగా ఆ వ్యక్తిని వేరే విధంగా అడిగి తెలుసుకోండి.",
  "This photo has no label saying where it came from. That is common and means nothing on its own.":
    "ఈ ఫోటో ఎక్కడి నుంచి వచ్చిందో చెప్పే లేబుల్ లేదు. ఇది మామూలే, దీని ఒక్కదానితో ఏమీ తెలియదు.",
  "This photo has a face, and the face-swap test did not run because it needs your permission to send the photo to our server.":
    "ఈ ఫోటోలో ఒక ముఖం ఉంది. ఫోటోను మా సర్వర్‌కు పంపడానికి మీ అనుమతి కావాలి, అందుకే ఫేస్-స్వాప్ టెస్ట్ చేయలేదు.",
  "Allow the face-swap test, or ask the person to join a live check.":
    "ఫేస్-స్వాప్ టెస్ట్‌కు అనుమతి ఇవ్వండి, లేదా ఆ వ్యక్తిని లైవ్ చెక్‌లో చేరమని అడగండి.",
  "The photo has a face, so a face-swap test would help.": "ఫోటోలో ముఖం ఉంది, కాబట్టి ఫేస్-స్వాప్ టెస్ట్ ఉపయోగపడొచ్చు.",
  "They say they are your bank, but the number does not start with 1600.":
    "వాళ్ళు మీ బ్యాంక్ నుంచి అని చెబుతున్నారు, కానీ నంబర్ 1600 తో మొదలవడం లేదు.",
  "They did not ask for an OTP, PIN or card number.": "వాళ్ళు OTP, PIN లేదా కార్డ్ నంబర్ అడగలేదు.",

  // Labels from CLAUDE.md section 3 (rules 1 and 3), for the pages
  "Likely manipulated": "మార్పులు చేసినట్టు అనిపిస్తోంది",
  "No sign of manipulation found": "మార్పులు చేసిన ఆనవాళ్లు కనిపించలేదు",
  "Inconclusive": "ఖచ్చితంగా చెప్పలేం",
  "Sample": "శాంపిల్",

  // call/room.ts callWords: thrown as PlainError when a call cannot start or ends
  "This call link is not valid. Ask for a new link.": "ఈ కాల్ లింక్ సరైనది కాదు. కొత్త లింక్ అడగండి.",
  "Could not reach the call room. Check the connection and try again.": "కాల్ రూమ్‌కు కనెక్ట్ కాలేకపోయాం. కనెక్షన్ చూసి మళ్ళీ ప్రయత్నించండి.",
  "This call already has two people. Ask for a new link.": "ఈ కాల్‌లో ఇప్పటికే ఇద్దరు ఉన్నారు. కొత్త లింక్ అడగండి.",
  "The other person left the call.": "అవతలి వ్యక్తి కాల్ నుంచి వెళ్ళిపోయారు.",
  "The call could not connect. Try again, or use another network.": "కాల్ కనెక్ట్ కాలేదు. మళ్ళీ ప్రయత్నించండి, లేదా వేరే నెట్‌వర్క్ వాడండి.",
  "The call was cut off. Try again.": "కాల్ మధ్యలో కట్ అయింది. మళ్ళీ ప్రయత్నించండి.",
  "The call has ended.": "కాల్ ముగిసింది.",

  // face/finder.ts: thrown when the face finder cannot load
  "The face finder could not start.": "ముఖం వెతికే భాగం మొదలవలేదు.",
};
