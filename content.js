// All teaching content lives here. To change a phrase, edit its line.
// Each phrase: [id, Gujarati script, pronunciation, English, optional tip]
// Keep ids unchanged once in use: recordings and progress are stored against them.

const unit = (id, title, blurb, rows) => ({
  id, title, blurb,
  phrases: rows.map(([pid, gu, ro, en, tip]) => ({ id: pid, gu, ro, en, tip, unit: id })),
});

export const UNITS = [
  unit('hello', 'Saying hello', 'Greet people and introduce yourself', [
    ['kem-chho', 'કેમ છો?', 'Kem chho?', 'How are you?', 'This is the polite form, for adults. With friends your own age, say “Kem chhe?”'],
    ['majama', 'હું મજામાં છું', 'Hu majaama chhu', 'I’m doing well', 'Just “Majaama!” is fine too.'],
    ['ane-tame', 'અને તમે?', 'Ane tame?', 'And you?'],
    ['namaste', 'નમસ્તે', 'Namaste', 'Hello (respectful)'],
    ['name-q', 'તમારું નામ શું છે?', 'Tamaaru naam shu chhe?', 'What’s your name?'],
    ['name-a', 'મારું નામ … છે', 'Maaru naam … chhe', 'My name is …', 'Put your own name in the gap when you say it.'],
    ['little-guj', 'હું થોડું ગુજરાતી બોલું છું', 'Hu thodu Gujarati bolu chhu', 'I speak a little Gujarati'],
    ['aabhaar', 'આભાર', 'Aabhaar', 'Thank you', 'Quite formal. Close family often just say “thank you”.'],
    ['aavjo', 'આવજો', 'Aavjo', 'Goodbye', 'It literally means “come again”.'],
    ['fari', 'ફરી મળીશું', 'Fari malishu', 'We’ll meet again'],
  ]),
  unit('food', 'At the table', 'Ask for food, praise it, survive third helpings', [
    ['hungry', 'મને ભૂખ લાગી છે', 'Mane bhukh laagi chhe', 'I’m hungry'],
    ['thirsty', 'મને તરસ લાગી છે', 'Mane taras laagi chhe', 'I’m thirsty'],
    ['whats-food', 'આજે જમવામાં શું છે?', 'Aaje jamvaama shu chhe?', 'What are we eating today?'],
    ['water', 'મને પાણી આપશો?', 'Mane paani aapsho?', 'Could you give me some water?'],
    ['rotli', 'મને રોટલી જોઈએ છે', 'Mane rotli joie chhe', 'I want a rotli', 'Swap “rotli” for anything else you want.'],
    ['more', 'થોડું વધારે', 'Thodu vadhaare', 'A little more'],
    ['tasty', 'બહુ સરસ છે!', 'Bahu saras chhe!', 'It’s very good!'],
    ['spicy', 'બહુ તીખું છે', 'Bahu tikhu chhe', 'It’s very spicy'],
    ['full', 'બસ, પેટ ભરાઈ ગયું', 'Bas, pet bharaai gayu', 'That’s enough, I’m full', '“Bas” means “enough”. You may need to say it twice.'],
  ]),
  unit('family', 'Family', 'The right word for everyone in the room', [
    ['ba', 'બા', 'Baa', 'Grandma (dad’s mum)', 'Families differ: some say “Daadi”.'],
    ['dada', 'દાદા', 'Daadaa', 'Grandpa (dad’s dad)'],
    ['nani', 'નાની', 'Naani', 'Grandma (mum’s mum)'],
    ['nana', 'નાના', 'Naanaa', 'Grandpa (mum’s dad)'],
    ['kaka', 'કાકા', 'Kaakaa', 'Uncle (dad’s brother)'],
    ['foi', 'ફોઈ', 'Foi', 'Aunt (dad’s sister)'],
    ['mama', 'મામા', 'Maamaa', 'Uncle (mum’s brother)'],
    ['masi', 'માસી', 'Maasi', 'Aunt (mum’s sister)'],
    ['my-brother', 'આ મારો ભાઈ છે', 'Aa maaro bhai chhe', 'This is my brother', '“Maaro” for a brother, “maari” for a sister: “my” changes to match.'],
    ['my-sister', 'આ મારી બહેન છે', 'Aa maari bahen chhe', 'This is my sister', '“Bahen” usually sounds like “ben”.'],
    ['where-ba', 'બા ક્યાં છે?', 'Baa kyaa chhe?', 'Where is Grandma?'],
  ]),
  unit('stuck', 'When you’re stuck', 'Keep going without switching to English', [
    ['yes', 'હા', 'Haa', 'Yes'],
    ['no', 'ના', 'Naa', 'No'],
    ['dont-know', 'મને ખબર નથી', 'Mane khabar nathi', 'I don’t know'],
    ['not-understood', 'મને સમજાયું નહીં', 'Mane samjaayu nahi', 'I didn’t understand'],
    ['again', 'ફરીથી બોલશો?', 'Farithi bolsho?', 'Could you say that again?'],
    ['slowly', 'ધીમે બોલો', 'Dhime bolo', 'Speak slowly'],
    ['called', 'આને ગુજરાતીમાં શું કહેવાય?', 'Aane Gujaratima shu kahevaay?', 'What’s this called in Gujarati?', 'Point at something and ask. This one teaches you all the others.'],
    ['what', 'શું?', 'Shu?', 'What?'],
    ['where', 'ક્યાં?', 'Kyaa?', 'Where?'],
    ['when', 'ક્યારે?', 'Kyaare?', 'When?'],
    ['who', 'કોણ?', 'Kon?', 'Who?'],
  ]),
  unit('feelings', 'How you feel', 'Tired, cold, happy, not a fan', [
    ['happy', 'હું ખુશ છું', 'Hu khush chhu', 'I’m happy'],
    ['tired', 'મને થાક લાગ્યો છે', 'Mane thaak laagyo chhe', 'I’m tired', 'In Gujarati, tiredness “has struck me”. Hunger and thirst work the same way.'],
    ['sleepy', 'મને ઊંઘ આવે છે', 'Mane ungh aave chhe', 'I’m sleepy'],
    ['cold', 'મને ઠંડી લાગે છે', 'Mane thandi laage chhe', 'I’m cold'],
    ['hot', 'મને ગરમી લાગે છે', 'Mane garmi laage chhe', 'I’m hot'],
    ['headache', 'મારું માથું દુખે છે', 'Maaru maathu dukhe chhe', 'My head hurts'],
    ['like', 'મને ગમે છે', 'Mane game chhe', 'I like it'],
    ['dislike', 'મને નથી ગમતું', 'Mane nathi gamtu', 'I don’t like it'],
    ['no-worry', 'ચિંતા ના કરો', 'Chintaa naa karo', 'Don’t worry'],
  ]),
  unit('plans', 'Making plans', 'Today, tomorrow and getting out of the door', [
    ['today', 'આજે', 'Aaje', 'Today'],
    ['kaale', 'કાલે', 'Kaale', 'Tomorrow (or yesterday)', 'The same word does both jobs. The verb tells you which.'],
    ['now', 'હમણાં', 'Hamnaa', 'Right now'],
    ['doing', 'તમે શું કરો છો?', 'Tame shu karo chho?', 'What are you doing?'],
    ['studying', 'હું ભણું છું', 'Hu bhanu chhu', 'I’m studying'],
    ['school', 'હું સ્કૂલે જાઉં છું', 'Hu skule jaau chhu', 'I’m going to school'],
    ['lets-go', 'ચાલો જઈએ', 'Chaalo jaie', 'Let’s go'],
    ['later', 'હું પછી આવીશ', 'Hu pachhi aavish', 'I’ll come later'],
    ['go-home', 'મારે ઘરે જવું છે', 'Maare ghare javu chhe', 'I want to go home'],
    ['time', 'કેટલા વાગ્યા?', 'Ketlaa vaagyaa?', 'What time is it?'],
  ]),
  unit('chat', 'Catching up', 'Phone calls with relatives', [
    ['what-did', 'આજે તમે શું કર્યું?', 'Aaje tame shu karyu?', 'What did you do today?'],
    ['school-q', 'સ્કૂલ કેવી ચાલે છે?', 'Skul kevi chaale chhe?', 'How’s school going?', 'You’ll hear this one a lot.'],
    ['going-well', 'સારી ચાલે છે', 'Saari chaale chhe', 'It’s going well'],
    ['health', 'તમારી તબિયત કેમ છે?', 'Tamaari tabiyat kem chhe?', 'How’s your health?', 'A thoughtful question to ask grandparents.'],
    ['miss-you', 'મને તમારી યાદ આવે છે', 'Mane tamaari yaad aave chhe', 'I miss you'],
    ['when-come', 'તમે ક્યારે આવશો?', 'Tame kyaare aavsho?', 'When will you come?'],
    ['holidays', 'રજામાં મળીશું', 'Rajaama malishu', 'We’ll meet in the holidays'],
    ['give-phone', 'મમ્મીને ફોન આપું?', 'Mammine fon aapu?', 'Shall I pass the phone to Mum?'],
  ]),
  unit('numbers', 'Numbers', 'One to ten, and asking the price', [
    ['n1', 'એક', 'Ek', 'One'], ['n2', 'બે', 'Be', 'Two', 'Sounds like “bay”.'], ['n3', 'ત્રણ', 'Tran', 'Three'],
    ['n4', 'ચાર', 'Chaar', 'Four'], ['n5', 'પાંચ', 'Paanch', 'Five'], ['n6', 'છ', 'Chha', 'Six'],
    ['n7', 'સાત', 'Saat', 'Seven'], ['n8', 'આઠ', 'Aath', 'Eight'], ['n9', 'નવ', 'Nav', 'Nine'],
    ['n10', 'દસ', 'Das', 'Ten'],
    ['price', 'આ કેટલાનું છે?', 'Aa ketlaanu chhe?', 'How much is this?'],
  ]),
];

// Conversations: `them` lines are heard, `you` points to a phrase id the learner says.
const convo = (id, title, who, setting, turns) => ({
  id, title, who, setting,
  turns: turns.map(([gu, ro, en, cue, you], i) => ({ them: { id: `${id}-${i}`, gu, ro, en }, cue, you })),
});

export const CONVOS = [
  convo('c-wedding', 'Meeting a relative', 'Uncle', 'You’re at a wedding. A relative you’ve never met comes over.', [
    ['કેમ છો?', 'Kem chho?', 'How are you?', 'Say you’re doing well', 'majama'],
    ['તમારું નામ શું છે?', 'Tamaaru naam shu chhe?', 'What’s your name?', 'Tell them your name', 'name-a'],
    ['તમને ગુજરાતી આવડે છે?', 'Tamne Gujarati aavde chhe?', 'Do you know Gujarati?', 'Say you speak a little', 'little-guj'],
    ['અરે વાહ! બહુ સરસ!', 'Are vaah! Bahu saras!', 'Oh wow! Very good!', 'Thank them', 'aabhaar'],
    ['ચાલો, આવજો!', 'Chaalo, aavjo!', 'Right then, goodbye!', 'Say you’ll meet again', 'fari'],
  ]),
  convo('c-dinner', 'Dinner at Masi’s', 'Masi', 'Masi has been cooking all afternoon.', [
    ['ચાલો, જમવા!', 'Chaalo, jamvaa!', 'Come on, time to eat!', 'Ask what you’re eating today', 'whats-food'],
    ['દાળ, ભાત, શાક અને રોટલી', 'Daal, bhaat, shaak ane rotli', 'Daal, rice, vegetables and rotli', 'Say you want a rotli', 'rotli'],
    ['લે બેટા. કેવું લાગ્યું?', 'Le betaa. Kevu laagyu?', 'Here you go. How is it?', 'Tell her it’s very good', 'tasty'],
    ['થોડું વધારે આપું?', 'Thodu vadhaare aapu?', 'Shall I give you a little more?', 'Say that’s enough, you’re full', 'full'],
  ]),
  convo('c-call', 'Phone call with Ba', 'Ba', 'Your phone rings. It’s Ba.', [
    ['કેમ છે, બેટા?', 'Kem chhe, betaa?', 'How are you, dear?', 'Say you’re doing well', 'majama'],
    ['સ્કૂલ કેવી ચાલે છે?', 'Skul kevi chaale chhe?', 'How’s school going?', 'Say it’s going well', 'going-well'],
    ['સરસ! હું પણ મજામાં છું.', 'Saras! Hu pan majaama chhu.', 'Great! I’m doing well too.', 'Tell her you miss her', 'miss-you'],
    ['મને પણ. તું ક્યારે આવીશ?', 'Mane pan. Tu kyaare aavish?', 'Me too. When will you come?', 'Say you’ll meet in the holidays', 'holidays'],
    ['બહુ સરસ. મમ્મી ઘરે છે?', 'Bahu saras. Mammi ghare chhe?', 'Lovely. Is Mum home?', 'Offer to pass the phone to Mum', 'give-phone'],
  ]),
  convo('c-lost', 'Losing the thread', 'Kaka', 'Kaka is explaining tomorrow’s plan. Very quickly.', [
    ['કાલે સવારે સાત વાગ્યે જવાનું છે', 'Kaale savaare saat vaagye javaanu chhe', 'We have to go at seven tomorrow morning', 'Say you didn’t understand', 'not-understood'],
    ['કાલે આપણે વહેલા જવાનું છે', 'Kaale aapne vahelaa javaanu chhe', 'We have to go early tomorrow', 'Ask Kaka to speak slowly', 'slowly'],
    ['કાલે. સવારે. સાત વાગ્યે.', 'Kaale. Savaare. Saat vaagye.', 'Tomorrow. Morning. Seven o’clock.', 'Ask to hear it once more', 'again'],
    ['સાત વાગ્યે! હવે સમજાયું?', 'Saat vaagye! Have samjaayu?', 'Seven o’clock! Got it now?', 'Say yes', 'yes'],
  ]),
];
