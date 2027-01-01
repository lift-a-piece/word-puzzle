// Surprise Letter：八種主題的原創信件模板，和把答案填進去的文法規則。不使用生成式 AI。
// {animal} 原樣、{a:animal} 加 a/an、{s:animal} 變複數、{n:food} 數字加複數；前面加 ^ 就把第一個字母變大寫
const SURPRISE = (() => {
  const ASK = {
    animal: ['Name an animal.', 'penguin'], food: ['Name a food.', 'dumpling'], adj: ['Enter an adjective.', 'sleepy'], adj2: ['Enter another adjective.', 'mysterious'],
    place: ['Name a place.', 'the night market'], num: ['Enter a number from 2 to 999.', '47'], obj: ['Name a strange object.', 'golden toothbrush'],
    job: ['Name a job.', 'dentist'], ing: ['Enter an action that ends in -ing.', 'dancing'],
  };
  const THEMES = {
    love: { name: 'Love Letter', ask: ['animal', 'adj', 'food', 'place', 'ing', 'num', 'obj', 'adj2'], text: [
`From the moment I saw you near {place}, my heart began {ing} like {a:animal} on a holiday. You looked so {adj} that I dropped my {food} and did not even pick it up.

I have written {num} poems about you. Sadly, {a:animal} ate most of them. The only line left is this: “Your eyes shine like {a:obj}.”

If you feel the same way, meet me tonight. I will be the {adj2} person holding {a:obj} and trying to look normal. If you do not feel the same way, please return my {food}.`,
`I must tell you my secret. I have liked you for {num} days, {num} nights and one very {adj} afternoon.

Other people give flowers. I want to give you {a:obj}, because love should be useful. Other people say, “You are my sunshine.” I say, “You are my {food},” and I have never said that to anyone, not even to {a:animal}.

Last night I dreamed that we were {ing} together near {place}. Everyone was clapping. {^a:animal} was crying. It was the most {adj2} moment of my life, and then my alarm clock rang.`,
`Please sit down before you read this. Are you sitting? Good. You are the most {adj} person I have ever met, and I once met {a:animal} that could count to {num}.

When I think of you, I forget how to walk. Yesterday I walked into {a:obj}. Everyone outside {place} laughed, but I only thought of your {adj2} smile.

I cannot offer you money. I can offer you half of my {food} and a lifetime of {ing}. Think about it. {^a:animal} is waiting outside your window for your answer.`] },
    sorry: { name: 'Funny Apology', ask: ['animal', 'food', 'obj', 'adj', 'place', 'ing', 'num', 'job'], text: [
`I am writing to say sorry for what happened to your {food}. I know you were saving it. I only wanted one small bite, but then I took {num} small bites.

In my defence, it was {a:animal} that gave me the idea. We were {ing} near {place}, and it gave me a very {adj} look. What would you have done?

To make things right, I have bought you {a:obj}. It is not the same as {a:food}, but {a:job} told me that it is almost the same. Please forgive me by Friday.`,
`I am truly sorry about your birthday party. When you asked me to bring “something fun”, I did not know you meant a game. I thought you meant {num} {s:animal}.

I also want to say sorry for {ing} during the quiet part, for sitting on the {food}, and for telling your {adj} grandmother that I was {a:job}.

The people from {place} say they can clean the carpet. They cannot explain {a:obj} in the bathtub, and neither can I. Next year I will just send a card.`,
`This is my official apology. Yes, I was the person who put {a:obj} in your school bag. Yes, I also told everyone that you love {ing} with {s:animal}.

I thought it would be funny for {num} minutes. It was funny for only three. After that, I felt {adj}, and I could not even finish my {food}.

I have talked to {a:job} about my behaviour. We agreed that I should carry your books to {place} every day until you smile again. I start on Monday. Please pack light.`] },
    secret: { name: 'Secret Mission', ask: ['animal', 'adj', 'place', 'food', 'num', 'obj', 'job', 'adj2'], text: [
`Read this letter once, and then eat it. It tastes like {food}.

Your mission begins at midnight near {place}. Look for {a:job} who is holding {a:obj}. Say these words clearly: “The {adj} {animal} flies at noon.” If the answer is “{num}”, you have found our agent. If the answer is “What?”, run.

Trust nobody. Last week our best spy was caught because he looked too {adj2}. Dress like a normal student. Do not wave at the {animal}. It knows too much already.`,
`Congratulations, Agent {num}. You have been chosen because you are {adj}, and because everyone else was busy.

A dangerous {job} has stolen the recipe for the world’s best {food}. We believe it is hidden inside {a:obj} somewhere near {place}. You have one hour, one pencil and one trained {animal} to get it back.

Your {animal} answers only to its secret name, which is also secret from us. Please stay {adj2} at all times. If you fail, we have never met you. If you win, bring snacks.`,
`We have been watching you, and we like what we see, except for the way you eat {food}.

Tomorrow you will travel to {place}. You must not use a car. You will ride {a:animal}. A very {adj} {job} will give you {a:obj}. Do not open it, shake it or call it cute.

There are {num} enemy agents in your city. They all look {adj2}, and one of them may be your English teacher. Act naturally. Smile. Good luck, because you will certainly need it.`] },
    royal: { name: 'Royal Invitation', ask: ['adj', 'animal', 'food', 'place', 'num', 'obj', 'ing', 'job'], text: [
`By order of His Majesty King {^animal} the Third, you are invited to the most {adj} party of the year. It will be held at a palace near {place}.

The evening will begin with {ing}, followed by a dinner of {n:food}. Guests must arrive with {a:obj} on their heads. This is not a joke. The King never jokes about hats.

Please do not ask the royal {job} about last year’s party. We are still cleaning. Kindly reply within three days, or the King will come and sing outside your house.`,
`The Queen requests the pleasure of your company at tea. She does not know you, but {a:job} told her that you are {adj}, and she was curious.

You will be picked up from {place} by a golden carriage and {num} {s:animal}. Please do not feed them {food}. We learned that lesson in spring.

During tea, the Queen will show you her favourite {obj}. You must look surprised. Afterwards, everyone will enjoy an hour of royal {ing}. Comfortable shoes are strongly advised.`,
`You have been named the new Duke or Duchess of {place}. We know this is sudden. The last one left to become {a:job}.

Your duties are simple. Every morning you must bow to {a:animal}. Every evening you must taste the {food} and say, “How {adj}!” On Sundays you will lead the village in {ing}.

In return, you will receive a small castle, {num} servants and {a:obj} that has been in the family for centuries. Nobody remembers what it is for. Please do not press the button.`] },
    future: { name: 'From the Future', ask: ['num', 'animal', 'food', 'job', 'obj', 'place', 'ing', 'adj'], text: [
`I am writing to you from {num} years in the future. Do not worry, you still look great, but your hair is now {adj}.

Many things have changed. {^s:animal} drive all the buses, and they are much more polite than people. Money is gone, so we pay for everything with {food}. You are famous as the first {job} to win a gold medal in {ing}.

One warning: next Tuesday, near {place}, a stranger will offer you {a:obj}. Say yes. I cannot explain why, but the whole planet will thank you.`,
`Hello from the year 3000! Your letters are now in a museum near {place}, between a dinosaur and {a:obj}.

Students here study your life at school. They love the chapter about the {adj} day when you saved {num} {s:animal} by {ing}. They do not love the exam.

I must ask you one small favour. Please do not throw away the {food} in your fridge. In the future, {a:job} will use it to invent flying shoes. We would really like to keep the flying shoes.`,
`This is you, but older. I borrowed a time machine from {a:job}, and I have only two minutes, so read quickly.

First, learn your English words. {^num} of them will save your life one day near {place}. Second, be kind to every {animal} you meet. One of them is going to be your boss. Third, stop {ing} in the rain. You know what I mean.

Finally, buy {a:obj} while it is cheap. I am now rich, {adj} and full of {food}, and it all started there.`] },
    award: { name: 'Ridiculous Award', ask: ['adj', 'obj', 'animal', 'num', 'ing', 'food', 'place', 'adj2'], text: [
`Congratulations! You have won the International Prize for {^ing}. More than {num} people entered, but most of them fell asleep.

The judges, including one very {adj} {animal}, agreed that nobody has ever looked so {adj2} while holding {a:obj}. One judge cried. Another judge left to buy {food}, but he was crying too.

Your prize is a free trip to {place}. Unfortunately, the trip is only one way. Please prepare a short speech and a long excuse.`,
`We are proud to name you Student of the Year in the subject of {ing}. This award is usually given to {a:animal}, so you should feel special.

You beat {num} other students. The final test asked for {adj} ideas about {a:obj}, and you simply answered, “Is it lunch yet?” The judges called this “{adj2} and brave”.

Your gold medal is made of {food}, so please do not leave it in the sun. A statue of you will be built near {place} as soon as somebody finds your good side.`,
`After {num} years of searching, we have finally found the most {adj} person in the world. It is you. We checked twice.

You were seen near {place}, {ing} with {a:obj} as if it were completely normal. Our scientists wrote only one word in their notebooks: “{^adj2}.”

The award includes a crown, a lifetime supply of {food} and {a:animal} that will follow you everywhere and clap. You may not return the {animal}. Many winners have tried.`] },
    alien: { name: 'Alien Message', ask: ['adj', 'food', 'animal', 'obj', 'num', 'place', 'ing', 'adj2'], text: [
`Greetings, human. We come in peace. We also come for your {food}.

We have watched your planet for {num} years. We understand most things, but we have questions. Why do you let {a:animal} sleep in your bed? Why do you call {ing} a hobby? And why does nobody at {place} ever look {adj}?

We chose you to answer, because your house looked {adj2} from space. Please put {a:obj} on your roof tonight if you agree to talk. If you do not agree, please do it anyway. We have come a long way.`,
`Hello, small {adj} creature. My name cannot be written with your letters, so please call me Kevin.

My spaceship has broken down near {place}. To repair it, I need {n:food}, one {obj} and a little kindness. I tried to ask {a:animal} for help, but it only looked at me and walked away. Is that your leader?

On my planet, {ing} means “thank you”, so please do not be afraid when you see me. I am green, {adj2} and very hungry. I will be behind the big tree.`,
`This is a message to all humans, but we only had your address.

Yesterday we landed near {place} and met your king, {a:animal}. It was {adj}, but it did not answer our questions. We gave it {a:obj} as a gift. It gave us nothing. We were a little hurt.

We will return in {num} days. Please prepare {food} for everyone, and practise your {ing}, because there will be a contest. The winner keeps the Earth. We hear that you are quite {adj2}, so we are not worried.`] },
    news: { name: 'Breaking News', ask: ['animal', 'place', 'num', 'food', 'job', 'obj', 'adj', 'ing'], text: [
`We interrupt your day with important news. {^a:animal} has escaped from {place} and was last seen {ing} on the main road.

Police say it is {adj} but friendly. It has already eaten {n:food} and refused to pay. “I have never seen anything like it,” said {a:job}, who was hiding behind {a:obj}.

People who live nearby should close their windows and speak softly. If you meet the {animal}, do not run. Tell it that its hair looks nice, and then call us.`,
`Scientists announced today that {ing} makes people smarter. They studied {num} students and one {animal}. The {animal} got the best score.

The news has made everyone {adj}. Shops near {place} have sold every last {obj}, although nobody knows how it helps. One {job} has even closed the office to practise at home.

Doctors say you should also eat more {food}, but they admitted that they were hungry when they wrote the report. More news after the weather, which is wet.`,
`A mystery was solved this morning near {place}. For {num} days, somebody had been leaving {food} outside people’s doors. Families were confused, and some were delighted.

Police followed the smell and found {a:animal} working together with {a:job}. Inside their secret room there was {a:obj}, a map of the city and a poster about {ing}.

“We only wanted to make the world more {adj},” they said. The judge agreed and asked for seconds. This is a true story, or at least most of it is.`] },
  };

  /* ---------- 文法 ---------- */
  const LOOSE = new Set('rice bread milk water tea coffee soup cheese chocolate beef pork tofu sushi sashimi pasta ramen pizza butter honey jam salt sugar meat chicken fish ham bacon corn fruit juice ketchup mayonnaise popcorn ice cake curry stew salad kimchi seafood tempura spaghetti cereal yogurt congee porridge pudding jelly garlic ginger candy broccoli lettuce spinach toast steak lamb mustard wasabi miso cola soda oatmeal seaweed cabbage'.split(' '));
  const ODD = { mouse: 'mice', goose: 'geese', person: 'people', child: 'children', man: 'men', woman: 'women', tooth: 'teeth', foot: 'feet', ox: 'oxen', wolf: 'wolves', leaf: 'leaves', calf: 'calves', knife: 'knives', shelf: 'shelves', loaf: 'loaves', half: 'halves', elf: 'elves', thief: 'thieves', wife: 'wives', life: 'lives', scarf: 'scarves', potato: 'potatoes', tomato: 'tomatoes', hero: 'heroes', mango: 'mangoes', buffalo: 'buffaloes', mosquito: 'mosquitoes', octopus: 'octopuses', quiz: 'quizzes', cactus: 'cactuses', bus: 'buses' };
  const SAME = new Set('fish sheep deer moose bison shrimp squid salmon tuna swine cattle jellyfish goldfish starfish catfish swordfish aircraft spacecraft'.split(' '));
  const ONE = Object.fromEntries(Object.entries(ODD).map(([a, b]) => [b, a]));
  const tail = (t, f) => t.replace(/[A-Za-z']+$/, f), last = t => (t.match(/[A-Za-z']+$/) || [''])[0].toLowerCase();
  const plural = t => / (of|with|in|from|on|for|without) /.test(t) ? t.replace(/^(.*?)( (?:of|with|in|from|on|for|without) .*)$/, (_, a, b) => plural(a) + b) : tail(t, w => { const l = w.toLowerCase(); return ODD[l] ? w[0] + ODD[l].slice(1) : SAME.has(l) ? w : /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : /(s|x|z|ch|sh)$/i.test(w) ? w + 'es' : w + 's' });
  const KEEPS = /(ss|us|is|as|ps)$/, PAIRS = new Set('scissors glasses sunglasses pants trousers jeans shorts chopsticks headphones pyjamas pajamas noodles fries sneakers shoes socks slippers'.split(' '));
  const PAIR_OK = new Set('caps maps lamps soups ships chips pandas koalas sofas cameras bananas pizzas grapes sharp jumps stamps pumps shrimps chimps sheeps llamas alpacas gorillas hyenas zebras cobras piranhas umbrellas sodas teas'.split(' '));
  const single = t => tail(t, w => { const l = w.toLowerCase(); if (ONE[l]) return ONE[l]; if (PAIRS.has(l) || !/[^s]s$/.test(l) || KEEPS.test(l) && !PAIR_OK.has(l) || l.length < 4 || ['lens', 'molasses', 'hummus'].includes(l)) return w; return /ies$/.test(l) && l.length > 4 && !/(cookies|pies|brownies|smoothies|zombies|movies|ties)$/.test(l) ? w.slice(0, -3) + 'y' : /(sses|xes|ches|shes|toes)$/.test(l) ? w.slice(0, -2) : w.slice(0, -1) });
  const many = t => PAIRS.has(last(t)), loose = t => LOOSE.has(last(t)) && !/^(piece|slice|cup|bowl|bar|bottle|box|glass) of /.test(t);
  const an = t => (/^(hour|honest|heir|honou?r)/i.test(t) || /^[aeiou]/i.test(t) && !/^(uni([^nm]|$)|us(e|ual)|eu|one\b|once|uk|ut(e|i)|ura|ube)/i.test(t) ? 'an ' : 'a ') + t;
  const withA = t => many(t) ? (/noodles|fries/.test(last(t)) ? 'some ' : 'a pair of ') + t : loose(t) ? 'some ' + t : an(t);
  const up = t => t.replace(/[a-z]/i, c => c.toUpperCase());
  const BARE = new Set('school home class work church space heaven hell town'.split(' '));
  /* 整理玩家的答案。回傳 { v } 或 { no: 原因 } */
  function clean(k, raw) {
    let t = String(raw).replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.,!?;:"]+$/g, '').trim();
    if (!t) return { no: 'Please type an answer.' };
    if (k === 'num') { const n = Number(t.replace(/,/g, '')); return /^[\d,]+$/.test(t) && n >= 2 && n <= 999 ? { v: String(n) } : { no: 'Please type a whole number from 2 to 999.' } }
    if (/[^A-Za-z' -]/.test(t)) return { no: 'Please use English letters only.' };
    if (!/[A-Za-z]{2}/.test(t)) return { no: 'Please type a full word.' };
    if (t.length > 30 || t.split(' ').length > 4) return { no: 'Please keep it short: 1 to 4 words.' };
    if (t === t.toUpperCase()) t = t.toLowerCase();
    if (k === 'place') { const l = t.toLowerCase(); return { v: /^(the|my|our|your|his|her|their|a|an) /i.test(t) ? t[0].toLowerCase() + t.slice(1) : t === l && !BARE.has(l) && !KNOWN.has(l) ? 'the ' + t : KNOWN.has(l) ? t.replace(/\b[a-z]/g, c => c.toUpperCase()) : BARE.has(l) ? l : t } }
    t = t.replace(/^(a|an|the|some|my|your) /i, ''); t = t[0].toLowerCase() + t.slice(1);
    if (k === 'ing') return /^[a-z'-]{2,}ing\b/i.test(t) && !/^(king|ring|thing|sing|wing|bring|spring|string|swing|nothing|something|morning|evening)\b/i.test(t) ? { v: t } : { no: 'Please start with a word that ends in -ing, such as “dancing”.' };
    if (k === 'adj' || k === 'adj2') { t = t.replace(/^(very|so|really|too) /i, ''); return t.split(' ').length > 2 ? { no: 'Please type just one adjective.' } : { v: t } }
    return { v: k === 'food' && loose(t) ? t : single(t) };
  }
  const KNOWN = new Set('taipei taiwan kaohsiung taichung tainan hualien taitung keelung hsinchu chiayi yilan tokyo osaka kyoto japan korea seoul china beijing shanghai hong kong singapore thailand bangkok vietnam india london england paris france italy rome germany berlin spain canada australia sydney america new york africa europe asia egypt mars venus jupiter saturn disneyland antarctica iceland hawaii hogwarts costco mcdonald\'s'.split(' ').concat(['hong kong', 'new york', 'new zealand', 'los angeles', 'taipei 101']));
  /* 玩家填的字前後各有一個看不見的記號，跟著信一起寄出，letters.js 把這些字變成紅色粗體 */
  const MARK = '\u2063', hi = v => MARK + v + MARK, tag = (r, v) => r.endsWith(v) ? r.slice(0, r.length - v.length) + hi(v) : hi(r);
  function fill(text, a) {
    return text.replace(/\{(\^?)(?:([asn]):)?(\w+)\}/g, (_, cap, how, k) => {
      const v = a[k], r = how === 'a' ? tag(withA(v), v) : how === 's' ? hi(loose(v) || many(v) ? v : plural(v)) : how === 'n' ? hi(a.num) + ' ' + (loose(v) || many(v) ? 'plates of ' + hi(v) : hi(plural(v))) : hi(v);
      return cap ? up(r) : r;
    }).replace(/(^\u2063?|[.!?]\u2063?["”]?\s+\u2063?|\n\u2063?)([a-z])/g, (_, p, c) => p + c.toUpperCase());
  }
  const write = (theme, n, a) => fill(THEMES[theme].text[n], a);
  return { MARK, ASK, THEMES, clean, write, fill, an, plural, single };
})();
