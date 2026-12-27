const STOP_WORDS = new Set([
  'that', 'this', 'with', 'have', 'from', 'they', 'will', 'would', 'there', 'their',
  'what', 'about', 'which', 'when', 'make', 'like', 'time', 'just', 'know', 'take',
  'people', 'into', 'year', 'your', 'good', 'some', 'could', 'them', 'than', 'then',
  'look', 'only', 'come', 'over', 'think', 'also', 'back', 'after', 'work', 'first',
  'well', 'even', 'want', 'because', 'these', 'give', 'most', 'very', 'much', 'more',
  'been', 'were', 'said', 'each', 'tell', 'does', 'need', 'should', 'where', 'here',
  'really', 'right', 'going', 'never', 'still', 'being', 'before', 'must', 'through',
  'mean', 'something', 'anything', 'nothing', 'everything', 'someone', 'anyone',
  'everyone', 'maybe', 'always', 'actually', 'probably', 'didn', 'doesn', 'don',
  'isn', 'aren', 'wasn', 'weren', 'won', 'can', 'couldn', 'wouldn', 'shouldn',
  'haven', 'hasn', 'hadn', 'let', 'she', 'him', 'her', 'his', 'our', 'ours',
  'yours', 'theirs', 'myself', 'yourself', 'himself', 'herself', 'itself', 'while',
  'until', 'since', 'though', 'although', 'unless', 'around', 'every', 'other',
  'another', 'such', 'same', 'both', 'many', 'those', 'sure', 'okay', 'yeah', 'wait',
  'please', 'sorry', 'thank', 'thanks', 'hello', 'hey', 'well', 'might', 'already',
  'away', 'down', 'getting', 'making', 'doing', 'saying', 'telling', 'looking',
  'going', 'coming', 'having', 'trying', 'asking', 'little', 'great', 'long', 'thing',
  'things', 'place', 'feel', 'keep', 'find', 'here', 'there', 'again', 'ever', 'never',
  'told', 'said', 'made', 'took', 'gave', 'went', 'came', 'knew', 'thought', 'wanted'
]);

const CONTEXT_RULES = {
  // Kalıplar kelimenin hemen yanındaki sözcüklere bakar; "I left my book on the table" cümlesindeki "table" kitabı rezervasyon yapmasın.
  bank: [[/\b(river|stream) bank\b|\bbank of (the )?(river|stream)\b/i, 'nehir kıyısı'], [/money|account|deposit|loan/i, 'banka']],
  fine: [[/\b(i am|i'm|feel|feeling|doing) fine\b/i, 'iyi'], [/\b(pay|paid|parking|speeding) (a )?fine\b/i, 'para cezası']],
  right: [
    [/\ball right\b/i, 'iyi / tamam'],
    [/, right\?/i, 'değil mi'],
    [/\b(turn|left (or|and|to)|far|upper|lower|(make|take|hang) a) right\b|\bright ((or|and|to) left|side|hand|arm|leg|foot|eye|ear|shoulder|lane|turn)\b|\b(on|to) (the|your|my|his|her) right\b(?=[^a-z ]|$| (of|and|or)\b)/i, 'sağ'],
    [/\bright (away|now|back|here|there|after|before|behind|next|in front|on time|in the middle|at the|through)\b/i, 'hemen / tam'],
    [/\brights\b|\b(no|every|any) right\b(?=[^a-z ]|$| to\b)|\b(the|a|my|your|his|her|our|their) right to\b/i, 'hak'],
    [/\b(you are|you're|that's|that is|he's|she's|they're|i'm|am i|is|are|was|were|not|absolutely|sounds|feels|seems) right\b/i, 'haklı / doğru']
  ],
  light: [[/\b(switch|lamp|bulb)\b|\b(the|turn on|turn off) lights?\b/i, 'ışık'], [/\b(bag|weight|heavy)\b/i, 'hafif']],
  match: [
    [/\b(light|lit|strike|struck|box of|book of) (a |the |another |one )?match(es)?\b|\bmatch(es)?\b.*\b(candle|cigarette)\b/i, 'kibrit'],
    [/\b(football|soccer|tennis|boxing|wrestling|chess|rugby|cricket|volleyball) match(es)?\b|\b(win|won|lose|lost|watch|watched|play|played) (the|a|this|that|our) match\b/i, 'maç'],
    [/\b(dna|blood|finger ?prints?|prints?|perfect|positive|it's a|is a|not a|no|doesn't|don't|didn't|does|not|to|will|would|should) match\b|\bmatch(es|ed)? (the|your|my|his|her|our|their|with|up)\b/i, 'eşleşmek / uymak']
  ],
  cold: [
    [/\b(catch|caught|catching|have|had|has|having|got|get|getting|with) (a|the|this|another) ((bad|awful|terrible|little|slight|nasty|common|head|horrible) )*cold\b(?=[^a-z ]|$| (and|but|or|so|from|for|since|because|when|if|as|in|at|on|last|this|again|now|too|today|yesterday|right)\b)/i, 'soğuk algınlığı'],
    [/\b(weather|outside|freezing|water)\b/i, 'soğuk']
  ],
  mean: [
    [/(\b(be|being|is|are|am|was|were)|'(s|re|m))( (not|so|too|very|really|just|pretty|always|such|a|the))* mean\b|\b(so|too|very|such a|a) mean\b|\bmean (old|little|girls?|boys?|man|woman|lady|person|people|guy|kids?|streak|trick|joke)\b/i, 'kaba / kötü davranan'],
    [/\b(what|does|do|did|doesn't|don't|didn't|you|i|we|they|it|that|this|not|never|would|might|could|to|really|always|only) mean\b|\b(do|does|did)\b[^.!?]*\bmean\b|\bmeant\b/i, 'anlamına gelmek / kastetmek']
  ],
  book: [
    [/\bbook(ed|ing)? ((a|an|the|us|me|you|him|her|them|my|your|our|his|two|three|another|it|this|that) )*((?!in\b|on\b|at\b|about\b|of\b|from\b|and\b)[a-z-]+ )?(flights?|hotel|rooms?|table|tickets?|seats?|trip|appointment|suite|venue|restaurant)\b|\b(to|can|could|should|must|i'll|we'll|you'll|let's|please|didn't|did you|already) book\b|\bbooked\b/i, 'rezervasyon yapmak'],
    [/\b(the|this|that|my|your|his|her|their|our|a|good|new|old|whole|entire|every|which|comic) book\b|\bbooks\b|\b(read|page|author|library)\b/i, 'kitap']
  ],
  charge: [
    [/\b(in|take|takes|took|taking) charge\b/i, 'sorumluluk / yetki'],
    [/\b(charged|charge (him|her|them|you|me|us)) with\b|\b(murder|assault|drug|criminal|felony|false|press|pressing|drop|dropped|drops|face|facing) (the |any )?charges?\b|\bcharges (against|were|are|of)\b/i, 'suçlamak'],
    [/\b(phones?|battery|batteries|charger|laptop)\b/i, 'şarj etmek'],
    [/\b(fees?|costs?|prices?|dollars?|bucks|extra|free|cash)\b|\bcharged? (me|you|us|him|her|them|for)\b/i, 'ücret almak']
  ],
  date: [
    [/\b(set|pick|choose|fix|save|what's|what is) (a|the|today's) date\b|\b(birth|due|release|start|end|expiry|expiration|court|trial|wedding|exact|same|today's|which|what|delivery) date\b|\bdate of\b|\b(calendar|month)\b/i, 'tarih'],
    [/\bdating\b|\bdated? (him|her|you|me|them|guys?|girls?|men|women|other|anyone|someone)\b/i, 'biriyle çıkmak'],
    [/\b(a|first|second|last|blind|double|hot|dinner|lunch|movie|romantic|our|my|your|his|her) date\b/i, 'buluşma / randevu']
  ],
  watch: [
    [/\bon (my|your|his|her|our|their) watch\b|\b(night|suicide) watch\b/i, 'nöbet'],
    [/\bwatch (your|my|his|her) (step|mouth|tone|language|head|back|fingers|hands)\b|\bwatch (out|yourself)\b/i, 'dikkat etmek'],
    [/(?<!\b(let|make|made|help|helped|see|saw) )\b(my|your|his|her|their|gold|wrist|new|expensive|nice|old|stolen|smart|pocket|broken|a) watch(es)?\b(?! (the|it|him|her|them|me|us|this|that|these|those|tv|over|out|for|your|my|his|a|an|what|how|[a-z]+ing)\b)/i, 'kol saati'],
    [/\bwatch(es|ed|ing)?\b.*\b(movies?|films?|shows?|television|tv|games?|match|videos?|series|episodes?|news|play|sunset|sunrise|fireworks)\b|\bwatch(ed|ing)\b/i, 'izlemek']
  ],
  break: [
    [/\b(i'm|i am|you're|he's|she's|we're|they're|is|are|was|were|be|flat|dead|totally|completely|so|go|going|went) broke\b/i, 'parasız'],
    [/\b(break|breaks|broke|breaking) ((the|a|any|my|your|his|her|our|their|every|some|this|that) )*(rules?|laws?|promises?|code|oath|vow|deal|agreement|contract|curfew)\b/i, 'çiğnemek / bozmak'],
    [/\b(a|the|quick|short|little|lunch|coffee|bathroom|smoke|cigarette|spring|summer|winter|christmas|commercial|on|need|take) break\b(?! (in|into|up|down|the|my|your|his|her|it|that|this|through|free|out|away|a)\b)/i, 'mola'],
    [/\b(break|breaks|broke|breaking) (the|my|your|his|her|their|our|a|an|every|any|it|this|that|these|those)\b/i, 'kırmak']
  ],

  // Extended polysemous TV/movie words
  run: [[/\b(run|running|ran) (a )?(business|company|shop|store|show|operation)\b/i, 'yönetmek / işletmek'], [/\b(mile|marathon|track|fast|away)\b/i, 'koşmak']],
  fair: [[/\b(county|state|book|job|science) fair\b/i, 'fuar / panayır'], [/\b(that's|is|not|play|seems) fair\b|\bfair enough\b/i, 'adil / makul']],
  mind: [[/\b(do you|would you|never|don't) mind\b/i, 'aldırmak / sorun etmek'], [/\b(in my|on my|lose my|out of my|make up my|change my) mind\b/i, 'akıl / zihin']],
  miss: [[/\b(miss|missed) (the )?(bus|train|flight|plane|shot|chance|deadline|boat)\b/i, 'kaçırmak'], [/\b(i|we|really) miss (you|him|her|them|home)\b/i, 'özlemek']],
  stand: [[/\b(can't|couldn't) stand\b/i, 'katlanmak / tahammül etmek'], [/\b(stand up|stand here|stand still|stand by)\b/i, 'ayakta durmak / kalkmak']],
  leave: [[/\b(sick|maternity|annual|paid|on) leave\b/i, 'izin'], [/\b(leave me|leave the|about to leave|had to leave|left the)\b/i, 'ayrılmak / bırakmak']],
  hard: [[/\b(hard time|hard work|working hard|trying hard|hard to)\b/i, 'zor / sıkı'], [/\b(rock|stone|surface|ground) is hard\b|\bhard floor\b/i, 'sert']],
  still: [[/\b(sit|stand|stay|hold|keep) still\b/i, 'hareketsiz / kıpırdamadan'], [/\b(still here|still waiting|still love|still haven't|still don't)\b/i, 'hâlâ']],
  deal: [[/\b(make a|it's a|good|big|no big|done) deal\b/i, 'anlaşma / mesele'], [/\bdeal with\b/i, 'başa çıkmak / ilgilenmek']],
  shot: [[/\b(take a|nice|great|best|one more|give it a) shot\b/i, 'deneme / şans / şut'], [/\b(gun|fired a|was|got) shot\b/i, 'ateş etmek / vurulmak'], [/\b(flu|vaccine|tetanus|tequila|espresso) shot\b/i, 'aşı / tek içimlik']],
  suit: [[/\b(wear|wearing|new|black|business|tailored) suit\b/i, 'takım elbise'], [/\b(suit yourself|suits you|doesn't suit)\b/i, 'uymak / yakışmak']],
  ring: [[/\b(wedding|engagement|diamond|gold) ring\b/i, 'yüzük'], [/\b(phone|bell|doorbell|give me a) ring\b|\bring a bell\b/i, 'çalmak / telefon etmek']],
  park: [[/\b(national|central|public|amusement|theme) park\b|\bwalk in the park\b/i, 'park'], [/\b(park|parked|parking) (the )?(car|truck|van|here|outside)\b/i, 'park etmek']],
  rock: [[/\b(rock and roll|rock music|rock band|rock star)\b/i, 'rock müzik'], [/\b(throw a|climbing|heavy|big) rock\b/i, 'kaya / taş']],
  fall: [[/\b(in the|this|last|next) fall\b/i, 'sonbahar'], [/\b(fall down|fall over|fell off|afraid to fall)\b/i, 'düşmek']],
  trip: [[/\b(road|business|school|round|day) trip\b|\btake a trip\b/i, 'yolculuk / gezi'], [/\b(trip over|tripped on)\b/i, 'ayağı takılmak']],
  close: [[/\b(close the|close your|please close) (door|window|eyes|book)\b/i, 'kapatmak'], [/\b(very|too|so|pretty|get) close\b|\bclose friend\b/i, 'yakın']],
  well: [[/\b(feeling|doing|sleep|went|worked) well\b|\bget well\b/i, 'iyi / sağlıklı'], [/\b(water|oil|deep|wishing) well\b/i, 'kuyu']],
  left: [[/\b(turn|on the|to the|my|your) left\b/i, 'sol'], [/\b(left behind|nothing left|anyone left|minutes left|she left|he left)\b/i, 'kalmış / ayrıldı']],
  save: [[/\b(save money|save time|save up|save my)\b/i, 'biriktirmek / tasarruf etmek'], [/\b(save the|save me|save us|save his|save her) life\b|\bsave you\b/i, 'kurtarmak']],
  check: [[/\b(pay the|ask for the|write a|blank) check\b/i, 'hesap / çek'], [/\b(check out|check in|check on|double check|let me check)\b/i, 'kontrol etmek / bakmak']],
  pass: [[/\b(boarding|hall|bus|free|vip) pass\b/i, 'geçiş kartı / izin'], [/\b(pass the|pass out|pass away|let it pass)\b/i, 'uzatmak / geçmek']],
  turn: [[/\b(your|my|next|take a) turn\b/i, 'sıra'], [/\b(turn around|turn left|turn right|turn off|turn on)\b/i, 'dönmek / çevirmek']],
  beat: [[/\b(heart|music|drum|off) beat\b/i, 'ritim / atış'], [/\b(beat the|beat me|beat you|dead beat)\b/i, 'yenmek / çok yorgun']],
  fire: [[/\b(camp|forest|house|on|catch|set) fire\b/i, 'yangın / ateş'], [/\b(you're fired|going to fire|got fired)\b/i, 'işten kovmak']],
  drop: [[/\b(rain|tear|eye|last|a) drop\b/i, 'damla'], [/\b(drop the|dropped|drop off|drop by|prices drop)\b/i, 'düşürmek / uğramak']],
  stick: [[/\b(walking|hockey|drum|wooden) stick\b/i, 'sopa / çubuk'], [/\b(stick around|stick with|stick to|stick together)\b/i, 'sadık kalmak / beklemek']],
  matter: [[/\b(doesn't|does it|no|what's the) matter\b/i, 'önemli olmak / sorun'], [/\b(dark|gray|subject|printed) matter\b/i, 'madde / konu']],
  point: [[/\b(good|valid|great|main|miss the|get to the) point\b/i, 'asıl nokta / fikir'], [/\b(point out|point at|pointing)\b/i, 'işaret etmek']],
  play: [[/\b(stage|school|broadway|written a) play\b/i, 'tiyatro oyunu'], [/\b(play the|play a|playing|fair play)\b/i, 'oynamak / çalmak']],
  kid: [[/\b(just|no|don't|only) kid(ding)?\b/i, 'şaka yapmak'], [/\b(little|smart|new|the) kid\b/i, 'çocuk']],

  // Additional polysemous TV/movie words (43 -> 86)
  set: [[/\b(movie|film|tv|chess|tea|dinner) set\b/i, 'set / takım'], [/\b(set up|set off|set out|set a|sun sets)\b/i, 'kurmak / ayarlamak / batmak']],
  catch: [[/\b(good|nice|great|what's the) catch\b/i, 'püf noktası / bit yeniği / iyi yakalama'], [/\b(catch up|catch the|caught him|caught her)\b/i, 'yakalamak / yetişmek']],
  hold: [[/\b(on|put on|take|get a) hold\b/i, 'beklemede / tutuş'], [/\b(hold on|hold up|hold back|hold my)\b/i, 'tutmak / beklemek']],
  pick: [[/\b(take your|top|first|good) pick\b/i, 'seçim / tercih'], [/\b(pick up|pick out|picked)\b/i, 'seçmek / almak / toplamak']],
  cover: [[/\b(book|album|magazine|front|under) cover\b|\bblow (my|your|our) cover\b/i, 'kapak / gizli kimlik / siper'], [/\b(cover up|cover for|cover the|covered)\b/i, 'örtmek / karşılamak / idare etmek']],
  blow: [[/\b(heavy|hard|fatal|huge) blow\b/i, 'darbe'], [/\b(blow up|blow out|wind blows|blew it)\b/i, 'üflemek / patlatmak / mahvetmek']],
  spot: [[/\b(blind|weak|sweet|soft|parking|on the) spot\b/i, 'nokta / yer / leke'], [/\b(spot the|spotted|can you spot)\b/i, 'fark etmek / gözüne çarpmak']],
  move: [[/\b(smart|bold|good|next|your|first) move\b/i, 'hamle / adım'], [/\b(move on|move out|move in|moving)\b/i, 'hareket etmek / taşınmak']],
  hit: [[/\b(box office|big|number one|direct) hit\b/i, 'hit / büyük başarı / isabet'], [/\b(hit the|hit me|hit him|got hit)\b/i, 'vurmak / çarpmak']],
  cut: [[/\b(budget|tax|pay|power|deep|director's) cut\b/i, 'kesinti / yara / kurgu'], [/\b(cut off|cut out|cut it|cut down)\b/i, 'kesmek / kısmak']],
  clear: [[/\b(crystal|loud and|make it|pretty|all) clear\b/i, 'açık / net / berrak'], [/\b(clear out|clear up|clear the)\b/i, 'temizlemek / boşaltmak / aklamak']],
  sharp: [[/\b(nine|ten|eight|minutes|o'clock) sharp\b/i, 'tam vaktinde'], [/\b(sharp knife|sharp pain|stay sharp|sharp mind)\b/i, 'keskin / tetikte / zeki']],
  dead: [[/\b(dead serious|dead tired|dead end|dead silence|dead wrong)\b/i, 'tamamen / kesinlikle / çıkmaz'], [/\b(found dead|is dead|was dead|dead body)\b/i, 'ölü / cansız']],
  flat: [[/\b(flat tire|flat battery|flat out|fell flat)\b/i, 'patlak / bitik / tamamen'], [/\b(rent a|london|small|new) flat\b/i, 'daire (İngiliz İng.)']],
  rough: [[/\b(rough day|rough night|rough shift|rough patch|rough time)\b/i, 'zorlu / çetin'], [/\b(rough draft|rough estimate|rough idea)\b/i, 'kabataslak / tahmini']],
  tight: [[/\b(tight schedule|tight budget|tight spot|tight deadline)\b/i, 'sıkışık / kısıtlı'], [/\b(hold tight|sit tight|sleep tight|too tight)\b/i, 'sıkı / dar']],
  wild: [[/\b(wild guess|wild idea|running wild|wild night)\b/i, 'çılgın / rastgele / kontrolsüz'], [/\b(wild animal|in the wild|wild west)\b/i, 'vahşi / yabani']],
  lost: [[/\b(get lost|got lost|i'm lost|completely lost)\b/i, 'kaybolmak / kafası karışmak / defol'], [/\b(lost my|lost the|lost cause)\b/i, 'kaybetti / umutsuz']],
  pull: [[/\b(pull over|pull through|pull off|pull strings|pull together)\b/i, 'çekmek / başarmak / atlatmak'], [/\b(gravity|magnetic|strong) pull\b/i, 'çekim gücü']],
  push: [[/\b(push through|push back|pushing|don't push)\b/i, 'itmek / zorlamak / ertelemek'], [/\b(give it a|final|big) push\b/i, 'hamle / son gayret']],
  throw: [[/\b(throw away|throw up|throw in|threw a party)\b/i, 'atmak / düzenlemek / kusmak'], [/\b(good|nice|long) throw\b/i, 'atış']],
  hang: [[/\b(hang on|hang up|hang out|hang in there)\b/i, 'beklemek / telefonu kapatmak / takılmak'], [/\b(get the hang of)\b/i, 'püf noktasını kapmak']],
  count: [[/\b(count on|count me in|count me out|every second counts)\b/i, 'güvenmek / hesaba katmak / önemli olmak'], [/\b(blood|white cell|body|final) count\b/i, 'sayım / sayı']],
  spare: [[/\b(spare key|spare tire|spare room|spare time|spare change)\b/i, 'yedek / boş / bozuk'], [/\b(can you spare|spare me|no expense spared)\b/i, 'ayırmak / esirgemek / bağışlamak']],
  afford: [[/\b(can't|cannot|couldn't) afford (to|it|the|that)\b/i, 'maddi gücü yetmek / göze alabilmek'], [/\bafford\b/i, 'karşılayabilmek']],
  bother: [[/\b(don't|didn't|never|why) bother\b/i, 'zahmet etmek / uğraşmak'], [/\b(bother you|bothering me|sorry to bother)\b/i, 'rahatsız etmek']],
  figure: [[/\b(figure out|i figure|figured it)\b/i, 'çözmek / tahmin etmek'], [/\b(public|father|six|sales) figure\b/i, 'kişi / rakam / siluet']],
  bet: [[/\b(you bet|i bet|safe bet|best bet)\b/i, 'kesinlikle / eminim / en iyi seçenek'], [/\b(place a|win the|lose a) bet\b/i, 'bahis']],
  case: [[/\b(court|murder|cold|closed|open|strong) case\b/i, 'dava / vaka / dosya'], [/\b(just in|in that|in any) case\b/i, 'durum / ihtimal']],
  court: [[/\b(in|out of|order in the|supreme|federal) court\b/i, 'mahkeme'], [/\b(tennis|basketball|food) court\b/i, 'kort / saha / yemek katı']],
  order: [[/\b(out of|in|law and|court|restraining) order\b/i, 'düzen / emir / arıza'], [/\b(order food|place an order|take your order)\b/i, 'sipariş vermek']],
  sentence: [[/\b(life|prison|death|serve a) sentence\b/i, 'hapis cezası / hüküm'], [/\b(finish my|complete|read the) sentence\b/i, 'cümle']],
  term: [[/\b(long|short|second|presidential|school) term\b/i, 'dönem / vade'], [/\b(medical|legal|on good|come to) terms?\b/i, 'terim / şart / ilişki']],
  board: [[/\b(on|all a|boarding|above) board\b/i, 'gemi/uçakta / dahil'], [/\b(board meeting|board of directors|drawing board)\b/i, 'yönetim kurulu / tahta']],
  line: [[/\biv line\b/i, 'damar yolu'], [/\b(out of|cross the|bottom|pickup|drop me a) line\b/i, 'sınır / özet / satır'], [/\b(wait|waiting|waited|stand|standing|stood|back|front|next|first|get) (in|of the) line\b/i, 'sıra / kuyruk'], [/\b(phone|telephone|other) line\b/i, 'telefon hattı']],
  ground: [[/\b(common|middle|solid|higher|stand your) ground\b/i, 'zemin / ortak nokta'], [/\b(on the|hit the|under) ground\b/i, 'yer / toprak']],
  field: [[/\b(in my|in the|medical|legal|force) field\b/i, 'alan / saha'], [/\b(football|open|corn|mine) field\b/i, 'tarla / saha']],
  plant: [[/\b(power|nuclear|chemical|manufacturing) plant\b/i, 'santral / fabrika'], [/\b(plant evidence|planted a bug|planted)\b/i, 'yerleştirmek / kumpas kurmak']],
  issue: [[/\b(big|real|trust|health|major|have an) issue\b/i, 'sorun / mesele'], [/\b(issue a|issued a warrant|latest issue)\b/i, 'çıkarmak / yayınlamak / sayı']],
  state: [[/\b(state of mind|mental state|in a bad state)\b/i, 'hal / durum'], [/\b(state witness|united|police|state department)\b/i, 'devlet / eyalet']],
  party: [[/\b(search|third|guilty|political) party\b/i, 'taraf / ekip / parti'], [/\b(birthday|house|dinner|throw a) party\b/i, 'parti / kutlama']],
  company: [[/\b(keep you|good|in bad|enjoy your) company\b/i, 'eşlik / arkadaşlık'], [/\b(tech|shipping|the|my) company\b/i, 'şirket']],
  track: [[/\b(on|off|lose|keep|fast) track\b/i, 'yol / iz / takip'], [/\b(train|rail|race|sound) track\b/i, 'ray / pist / parça']]
};

/** Yalnız bir dilde geçen sık sözcükler. "her", "on", "can", "son" gibi iki dilde de olanlar bilerek yoktur. */
const turkishWords = new Set(`
  abi ama baba bak bana bekle belki beni benim bir biraz biz bize bizi bizim bu bunu bunun burada buraya da daha de dedi dikkat dinle dur efendim
  elbette en evet gel gibi git hadi harika haydi hemen hep hepsi ile iyi kadar kendi kesinlikle ki merhaba mi misin mu musun ne neden nerede nereye niye
  olan olarak oldu oldum olsun olur ona onlar onu onun orada oraya pardon peki sadece sakin sana selam sen seni senin siz sizi sizin sonra tabii tamam
  var ve yani yap yapma yok zaman zaten
`.trim().split(/\s+/));
const englishWords = new Set(`
  a all and any are as back because but by call come could did do does done find first for from get give go god gone good got had has have he hello help
  here hi him his home how i if in into is it its just know let life like listen little look love make man many maybe me more must my name need never
  nice no not nothing now of off ok okay old one only or our over please put really right run said say see she should sir so some sorry stay still stop
  sure take tell than thank thanks that the their them then there these they this those time to told try up us very wait want was we well were what when
  where which who why will with would yeah yes you your
`.trim().split(/\s+/));

// Aksanlı harf kelimeyi bölmez: "cafés" tek kelimedir, "caf" ile "s" değil.
const WORD_LETTERS = 'A-Za-zÀ-ÖØ-öø-ɏ\\u0300-\\u036f';
const WORD_PATTERN = new RegExp(`[${WORD_LETTERS}]+(?:['’-][${WORD_LETTERS}]+)*`, 'g');
// Dikte ve cümle kurma sayıları da kelime sayar.
const TOKEN_PATTERN = new RegExp(`[0-9${WORD_LETTERS}]+(?:['’‘\`-][0-9${WORD_LETTERS}]+)*`, 'g');

const NUMBER_TENS = { ten: ['on', 10], fifteen: ['on beş', 15], twenty: ['yirmi', 20], thirty: ['otuz', 30], forty: ['kırk', 40], fifty: ['elli', 50], sixty: ['altmış', 60], seventy: ['yetmiş', 70], eighty: ['seksen', 80], ninety: ['doksan', 90] };
const NUMBER_UNITS = { one: ['bir', 1], two: ['iki', 2], three: ['üç', 3], four: ['dört', 4], five: ['beş', 5], six: ['altı', 6], seven: ['yedi', 7], eight: ['sekiz', 8], nine: ['dokuz', 9] };
const CLOCK_HOURS = { ten: 10, eleven: 11, twelve: 12 };
const ORDINAL_UNITS = { first: 'birinci', second: 'ikinci', third: 'üçüncü', fourth: 'dördüncü', fifth: 'beşinci', sixth: 'altıncı', seventh: 'yedinci', eighth: 'sekizinci', ninth: 'dokuzuncu' };
// Yardımcı kelimeler ipucu listesini doldurmasın; cümleyi asıl taşıyan kelimelere yer kalsın.
const GLOSSARY_SKIPS = new Set(`
  a an the and or but so if as than of to in on at by for from with
  i you he she it we they me him her us them my your his its our their mine
  myself yourself himself herself itself ourselves themselves
  am is are was were be been being do does did done have has had having
  can could cannot will would shall should may might not no yes
  this that these those there here what who when where
  oh hey hi hello ah uh um huh wow ok okay alright yep yeah nope mr mrs ms
`.trim().split(/\s+/));

globalThis.StudyTools = {
  wordPattern: WORD_PATTERN,
  tokenPattern: TOKEN_PATTERN,
  /** Karşılaştırma biçimi: küçük harf, düz kesme işareti, aksansız ("Fiancé’s" → "fiance's"). Türkçe klavyeden gelen "İ" ve "ı" da "i" sayılır. */
  plainWord(word) {
    return String(word || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[’‘`]/g, "'");
  },
  /** Kendi Türkçe açıklamamızı döndürür; tarayıcının İngilizce hatası ("Unexpected token…") yerine `fallback` gösterilir. */
  errorText(error, fallback) {
    return error?.name === 'Error' && error.message ? error.message : fallback;
  },
  sessionKey: 'altsatir-session-v1',
  shelfKey: 'altsatir-shelf-v1',
  maxShelfItems: 10,
  vocabularyKey: 'altsatir-vocabulary-v1',
  settingsKey: 'altsatir-reading-v1',
  knownWordsKey: 'altsatir-known-words-v1',
  dailyStatsKey: 'altsatir-daily-stats-v1',
  onboardKey: 'altsatir-onboard-v1',
  maxKnownWords: 5000,
  limits: { fileBytes: 2 * 1024 * 1024, backupBytes: 25 * 1024 * 1024, cues: 6000, cueText: 1000, totalText: 500000, maxTime: 7 * 24 * 3600 },
  decodeEntities(text) {
    const named = {
      amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
      ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘',
      rdquo: '”', ldquo: '“', iexcl: '¡', iquest: '¿'
    };
    return text.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|ndash|mdash|hellip|rsquo|lsquo|rdquo|ldquo|iexcl|iquest);/gi, (entity, key) => {
      if (!key.startsWith('#')) return named[key.toLowerCase()];
      const value = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
      return value > 0 && value <= 0x10ffff && !(value >= 0xd800 && value <= 0xdfff) ? String.fromCodePoint(value) : entity;
    });
  },
  validCues(cues) {
    if (!Array.isArray(cues) || !cues.length || cues.length > this.limits.cues) return false;
    let total = 0;
    return cues.every((c, index) => {
      if (!c || typeof c.text !== 'string' || !c.text.trim() || c.text.length > this.limits.cueText ||
          !Number.isFinite(c.start) || !Number.isFinite(c.end) || c.start < 0 || c.end <= c.start ||
          c.end > this.limits.maxTime || (index && c.start < cues[index - 1].start)) return false;
      total += c.text.length;
      return total <= this.limits.totalText;
    });
  },
  groupCues(cues, enabled = true) {
    const result = [];
    cues.forEach((cue, index) => {
      const sourceIndex = Number.isInteger(cue.rawIndex) ? cue.rawIndex : index;
      const previous = result[result.length - 1];
      const unfinished = previous && !/[.!?…]["'’”)]*$/.test(previous.text.trim());
      const continues = /^[a-z]/.test(cue.text) || /\b(and|or|but|because|that|which|to|of|in|at|with|a|an|the)$/i.test(previous?.text || '');
      const sameSpeaker = previous && !/^\s*[-–—]|^\s*[A-Z][A-Z ]{1,20}:/.test(cue.text) && !/^\s*[-–—]/.test(previous.text);
      if (enabled && previous && unfinished && continues && sameSpeaker && cue.start - previous.end <= 2 &&
          cue.start >= previous.start && previous.sourceIndices.length < 4 && previous.text.length + cue.text.length < 280) {
        previous.text += ` ${cue.text}`;
        previous.end = Math.max(previous.end, cue.end);
        previous.sourceIndices.push(sourceIndex);
      } else result.push({ start: cue.start, end: cue.end, text: cue.text, sourceIndices: [sourceIndex] });
    });
    return result;
  },
  parsePlainText(content) {
    if (typeof content !== 'string') throw new Error('Metin okunamadı.');
    if (content.length > this.limits.fileBytes) throw new Error('Metin çok büyük. En fazla 2 MB destekleniyor.');
    const rawLines = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
    const chunks = [];
    for (const rawLine of rawLines) {
      const cleaned = rawLine.replace(/\s+/g, ' ').trim();
      if (!cleaned) continue;
      if (cleaned.length <= 160) {
        chunks.push(cleaned);
      } else {
        const splitSentences = cleaned.split(/(?<=[.!?…]["'”)]*)\s+/);
        for (const piece of splitSentences) {
          const trimmed = piece.trim();
          if (!trimmed) continue;
          if (trimmed.length > this.limits.cueText) {
            throw new Error('Satırlardan biri çok uzun (en fazla 1000 karakter).');
          }
          chunks.push(trimmed);
        }
      }
    }
    if (!chunks.length) throw new Error('Metinde okunabilir satır bulunamadı.');
    if (chunks.length > this.limits.cues) throw new Error('Satır sınırı aşıldı: en fazla 6000 satır.');
    const cues = chunks.map((text, index) => ({
      start: index * 4,
      end: index * 4 + 3.5,
      text
    }));
    if (!this.validCues(cues)) throw new Error('Metin sınırı aşıldı veya içerik geçersiz.');
    return cues;
  },
  /** YouTube'un transkript panelinde saatin yanına ekran okuyucular için yazdığı süre, örneğin "1 minute, 2 seconds". */
  spokenTimes(seconds) {
    const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
    const say = (names, separator) => parts.flatMap((amount, unit) => (amount ? [names(amount, unit)] : [])).join(separator) || names(0, 2);
    return [
      say((amount, unit) => `${amount} ${['hour', 'minute', 'second'][unit]}${amount === 1 ? '' : 's'}`, ', '),
      say((amount, unit) => `${amount} ${['saat', 'dakika', 'saniye'][unit]}`, ' ')
    ];
  },

  parseYouTubeTranscript(content) {
    if (typeof content !== 'string') return null;
    if (content.length > this.limits.fileBytes) throw new Error('Metin çok büyük. En fazla 2 MB destekleniyor.');
    const lines = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').map(l => l.trim());
    const parseSec = (h, m, s) => {
      const hh = Number(h || 0);
      const mm = Number(m);
      const ss = Number(s);
      if (mm > 59 || ss > 59) return null;
      const total = hh * 3600 + mm * 60 + ss;
      return Number.isFinite(total) && total <= this.limits.maxTime ? total : null;
    };
    const soloTimeRe = /^\[?(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]?$/;
    const inlineTimeRe = /^\[?(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]?(?:\s*[-–—|:]\s*|\s+)(.+)$/;
    // Panelden kopyalanınca saat, yazıyla süre ve cümle bitişik gelir: "0:1212 secondsSo in college".
    const joinedTimeRe = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(\d.*)$/;
    const chapterRe = /^(?:Chapter \d+:|\d+\. bölüm:)/i;
    const withoutSpokenTime = (text, seconds) => {
      const spoken = this.spokenTimes(seconds).find(label => text.startsWith(label));
      return spoken ? text.slice(spoken.length).trim() : text;
    };

    const entries = [];
    let pendingTime = null;
    let pendingLines = [];
    const pendingText = () => withoutSpokenTime(pendingLines.join(' ').replace(/\s+/g, ' ').trim(), pendingTime);
    const flushPending = () => {
      if (pendingTime === null) return;
      const text = pendingText();
      if (text) entries.push({ start: pendingTime, text });
      pendingTime = null;
      pendingLines = [];
    };

    let nonEmptyLines = 0;
    let timestampLines = 0;
    for (const line of lines) {
      if (!line) continue;
      nonEmptyLines++;
      const solo = line.match(soloTimeRe);
      if (solo) {
        const sec = parseSec(solo[1], solo[2], solo[3]);
        if (sec !== null) {
          flushPending();
          pendingTime = sec;
          timestampLines++;
          continue;
        }
      }
      const joined = line.match(joinedTimeRe);
      const joinedSec = joined ? parseSec(joined[1], joined[2], joined[3]) : null;
      const inline = joinedSec !== null && withoutSpokenTime(joined[4], joinedSec) !== joined[4] ? joined : line.match(inlineTimeRe);
      if (inline) {
        const sec = parseSec(inline[1], inline[2], inline[3]);
        if (sec !== null) {
          flushPending();
          const text = withoutSpokenTime(inline[4].replace(/\s+/g, ' ').trim(), sec);
          if (text) entries.push({ start: sec, text });
          timestampLines++;
          continue;
        }
      }
      if (pendingTime === null) continue;
      // Bölüm başlığı söylenen bir cümle değildir; önceki satırın sonuna eklenmez.
      if (chapterRe.test(line) && pendingText()) continue;
      pendingLines.push(line);
    }
    flushPending();

    if (entries.length < 2 || timestampLines < 2) return null;
    if (timestampLines < nonEmptyLines * 0.2) return null;

    entries.sort((a, b) => a.start - b.start);
    const merged = [];
    for (const item of entries) {
      if (item.text.length > this.limits.cueText) throw new Error('Satırlardan biri çok uzun (en fazla 1000 karakter).');
      const prev = merged[merged.length - 1];
      if (prev && prev.start === item.start && prev.text.length + item.text.length + 1 <= this.limits.cueText) {
        prev.text += ` ${item.text}`;
      } else {
        merged.push({ start: item.start, text: item.text });
      }
    }
    if (merged.length > this.limits.cues) throw new Error('Satır sınırı aşıldı: en fazla 6000 satır.');

    const cues = merged.map((item, idx) => {
      const nextStart = merged[idx + 1]?.start;
      // YouTube satırları 15 saniyeyi bulabiliyor; süre, metnin okunma süresinden tahmin edilir.
      const est = Math.max(2.0, Math.min(20, item.text.length * 0.075 + 1.1));
      let end = item.start + est;
      if (Number.isFinite(nextStart) && nextStart > item.start + 0.25) {
        end = Math.min(end, nextStart);
      }
      end = Math.min(this.limits.maxTime, Math.max(item.start + 0.25, Number(end.toFixed(3))));
      return { start: item.start, end, text: item.text };
    });
    if (!this.validCues(cues)) throw new Error('Transkript sınırı aşıldı veya zamanlar geçersiz.');
    return cues;
  },
  parseBilingualPlainText(content) {
    if (typeof content !== 'string') return null;
    if (content.length > this.limits.fileBytes) throw new Error('Metin çok büyük. En fazla 2 MB destekleniyor.');
    const rawLines = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').map(l => l.trim()).filter(Boolean);
    if (!rawLines.length) return null;
    const pairs = [];
    for (const line of rawLines) {
      let sep = null;
      if (line.includes('\t')) sep = '\t';
      else if (line.includes('||')) sep = '||';
      if (!sep) continue;
      const parts = sep === '\t' ? line.split('\t') : line.split('||');
      const en = (parts[0] || '').replace(/\s+/g, ' ').trim();
      const tr = parts.slice(1).join(' ').replace(/\s+/g, ' ').trim();
      if (en && tr) pairs.push({ en, tr });
    }
    if (!pairs.length || pairs.length < rawLines.length * 0.6) return null;
    if (pairs.length > this.limits.cues) throw new Error('Satır sınırı aşıldı: en fazla 6000 satır.');
    const enCues = pairs.map((p, i) => ({ start: i * 4, end: i * 4 + 3.5, text: p.en }));
    const trCues = pairs.map((p, i) => ({ start: i * 4, end: i * 4 + 3.5, text: p.tr }));
    if (!this.validCues(enCues) || !this.validCues(trCues)) throw new Error('Metin sınırı aşıldı veya içerik geçersiz.');
    return { enCues, trCues, syntheticTime: true };
  },
  alignPlainTurkishToEnglish(enCues, trRawText) {
    if (!Array.isArray(enCues) || !enCues.length || typeof trRawText !== 'string' || !trRawText.trim()) return null;
    const rawLines = trRawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const trTexts = (rawLines.length === 1 && enCues.length > 1)
      ? this.parsePlainText(trRawText).map(c => c.text)
      : rawLines;
    if (!trTexts.length) return null;
    if (trTexts.length > this.limits.cues) throw new Error('Türkçe metin satır sınırı aşıldı (en fazla 6000 satır).');
    const aligned = [];
    let lastStart = 0;
    for (let i = 0; i < trTexts.length; i++) {
      const text = trTexts[i];
      if (text.length > this.limits.cueText) throw new Error('Türkçe satırlardan biri çok uzun (en fazla 1000 karakter).');
      let start;
      let end;
      if (trTexts.length === enCues.length) {
        start = enCues[i].start;
        end = enCues[i].end;
      } else {
        const sIdx = Math.min(enCues.length - 1, Math.floor((i * enCues.length) / trTexts.length));
        const eIdx = Math.min(enCues.length - 1, Math.max(sIdx, Math.floor(((i + 1) * enCues.length) / trTexts.length) - 1));
        start = Math.max(lastStart, enCues[sIdx].start);
        end = Math.max(start + 0.25, enCues[eIdx].end);
      }
      lastStart = start;
      aligned.push({ start, end, text });
    }
    return this.validCues(aligned) ? aligned : null;
  },
  matchTurkishCues(enCues, trCues, offsetSeconds = 0) {
    if (!Array.isArray(enCues) || !enCues.length) return [];
    if (!Array.isArray(trCues) || !trCues.length) return enCues.map(() => null);
    const offset = Number.isFinite(offsetSeconds) ? offsetSeconds : 0;
    const shiftedTr = trCues.map(tr => ({
      start: tr.start + offset,
      end: tr.end + offset,
      text: tr.text.trim()
    })).filter(tr => tr.text);
    const maxEnds = [];
    let maxEnd = -Infinity;
    shiftedTr.forEach(tr => { maxEnd = Math.max(maxEnd, tr.end); maxEnds.push(maxEnd); });
    const midpoints = shiftedTr.map((tr, index) => ({ mid: (tr.start + tr.end) / 2, index, text: tr.text }))
      .sort((a, b) => a.mid - b.mid || a.index - b.index);
    const uniqueMidpoints = [];
    for (const candidate of midpoints) {
      if (uniqueMidpoints.length && uniqueMidpoints[uniqueMidpoints.length - 1].mid === candidate.mid) {
        uniqueMidpoints[uniqueMidpoints.length - 1] = candidate;
      } else uniqueMidpoints.push(candidate);
    }
    const lowerBound = (length, predicate) => {
      let low = 0, high = length;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (predicate(mid)) high = mid;
        else low = mid + 1;
      }
      return low;
    };

    return enCues.map(en => {
      const enDur = Math.max(0.1, en.end - en.start);
      const overlapped = [];
      const first = lowerBound(maxEnds.length, i => maxEnds[i] > en.start);
      for (let i = first; i < shiftedTr.length; i++) {
        const tr = shiftedTr[i];
        if (tr.end <= en.start) continue;
        if (tr.start >= en.end) break;
        const overlap = Math.min(en.end, tr.end) - Math.max(en.start, tr.start);
        const trDur = Math.max(0.1, tr.end - tr.start);
        if (overlap > 0.25 || overlap > 0.15 * Math.min(enDur, trDur)) {
          if (!overlapped.length || overlapped[overlapped.length - 1] !== tr.text) {
            overlapped.push(tr.text);
          }
        }
      }
      if (overlapped.length) return overlapped.join(' ');

      const enMid = (en.start + en.end) / 2;
      let bestText = null;
      let bestDist = 0.85;
      let bestIndex = -1;
      const midIndex = lowerBound(uniqueMidpoints.length, i => uniqueMidpoints[i].mid >= enMid);
      for (const tr of [uniqueMidpoints[midIndex - 1], uniqueMidpoints[midIndex]]) {
        if (!tr) continue;
        const dist = Math.abs(enMid - tr.mid);
        if (dist < bestDist || (dist === bestDist && tr.index > bestIndex)) {
          bestDist = dist;
          bestIndex = tr.index;
          bestText = tr.text;
        }
      }
      return bestText;
    });
  },
  validateVocabularyEntry(e) {
    if (!e || typeof e.term !== 'string' || typeof e.meaning !== 'string' ||
        typeof e.sentence !== 'string' || typeof e.fileName !== 'string' ||
        !Number.isFinite(e.start) || e.start < 0 ||
        !e.term.trim() || !e.meaning.trim() ||
        e.term.length > 1000 || e.meaning.length > 10000 ||
        e.sentence.length > this.limits.cueText || e.fileName.length > 512) {
      return null;
    }
    const clean = {
      term: e.term.trim(),
      meaning: e.meaning.trim(),
      sentence: e.sentence,
      start: e.start,
      fileName: e.fileName
    };
    if (Number.isFinite(e.addedAt) && e.addedAt >= 0) clean.addedAt = e.addedAt;
    if (Number.isInteger(e.reps) && e.reps >= 0) clean.reps = e.reps;
    if (Number.isFinite(e.interval) && e.interval >= 0) clean.interval = e.interval;
    if (Number.isFinite(e.ease)) clean.ease = Math.max(1.3, Math.min(3.0, e.ease));
    if (Number.isFinite(e.nextReview) && e.nextReview >= 0) clean.nextReview = e.nextReview;
    if (typeof e.note === 'string' && e.note.trim()) clean.note = e.note.trim().slice(0, 500);
    if (typeof e.category === 'string' && e.category.trim()) clean.category = e.category.trim().slice(0, 32);
    return clean;
  },
  vocabularyEntryKey(entry) {
    return `${entry.term.toLowerCase()}\n${entry.sentence}`;
  },
  sanitizeVocabulary(list) {
    const seen = new Set();
    const clean = [];
    for (const raw of Array.isArray(list) ? list : []) {
      const valid = this.validateVocabularyEntry(raw);
      if (!valid || seen.has(this.vocabularyEntryKey(valid))) continue;
      seen.add(this.vocabularyEntryKey(valid));
      clean.push(valid);
      if (clean.length >= 2000) break;
    }
    return clean;
  },
  /**
   * İki sekmede değişen listeyi birleştirir. `base` bu sekmenin son bildiği kayıt, `mine` şimdiki hâli, `theirs` öbür
   * sekmenin yazdığı. Bu sekmede değişmeyen her şey öbüründen gelir. Kart desteleri kayıt nesnelerini tuttuğu için
   * `mine` nesneleri yerinde güncellenir.
   */
  mergeVocabulary(base, mine, theirs) {
    const byKey = list => new Map(list.map(entry => [this.vocabularyEntryKey(entry), entry]));
    const differing = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(field => a[field] !== b[field]);
    const before = byKey(base);
    const stored = byKey(theirs);
    const merged = mine.filter(entry => {
      const key = this.vocabularyEntryKey(entry);
      const old = before.get(key);
      const other = stored.get(key);
      stored.delete(key);
      const changedHere = old ? differing(entry, old) : [];
      if (!other) return !old || changedHere.length > 0;
      for (const field of differing(entry, other)) {
        if (changedHere.includes(field)) continue;
        if (field in other) entry[field] = other[field];
        else delete entry[field];
      }
      return true;
    });
    for (const [key, entry] of stored) if (!before.has(key)) merged.push(entry);
    return merged;
  },
  /** Aynısı düz listeler için: iki tarafta eklenenler kalır, iki tarafta çıkarılanlar geri gelmez. */
  mergeLists(base, mine, theirs) {
    const before = new Set(base);
    const here = new Set(mine);
    return [...new Set([
      ...theirs.filter(item => here.has(item) || !before.has(item)),
      ...mine.filter(item => !before.has(item))
    ])];
  },
  /** İki kitaplık kopyası: her sahnenin en yeni kaydı kalır, kaldırılmış sahneler geri gelmez. */
  mergeShelves(mine, theirs, removed = []) {
    const byId = new Map();
    for (const item of [...mine, ...theirs]) {
      if (removed.includes(item.id) || byId.get(item.id)?.updatedAt >= item.updatedAt) continue;
      byId.set(item.id, item);
    }
    return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, this.maxShelfItems);
  },
  /**
   * Aynı sahne iki sekmede ilerlediğinde. `base` bu sekmenin önceki kaydı, `mine` şimdiki hâli, `theirs` öbür sekmenin
   * yazdığı. Burada değişmeyen alanlar öbüründen gelir; gezilen satırlar, işaretler ve çeviriler birleşir.
   */
  mergeStudies(base, mine, theirs) {
    const merged = { ...mine };
    const together = [['current', 'currentSource', 'cues', 'combined', 'visited'], ['turkishRaw', 'turkishFileName', 'turkishOffset'], ['mediaOffset'], ['youtubeVideoId']];
    for (const fields of together) {
      if (fields.some(field => JSON.stringify(mine[field]) !== JSON.stringify(base[field]))) continue;
      for (const field of fields) merged[field] = theirs[field];
    }
    if (mine.cues.length === theirs.cues.length) merged.visited = [...new Set([...theirs.visited, ...mine.visited])];
    merged.bookmarks = this.mergeLists(base.bookmarks, mine.bookmarks, theirs.bookmarks || []);
    merged.translations = [...new Map([...(theirs.translations || []), ...mine.translations])].slice(-300);
    return merged;
  },
  readVocabulary(storage) {
    try {
      const entries = JSON.parse(storage.getItem(this.vocabularyKey));
      if (!Array.isArray(entries)) return [];
      const result = [];
      for (const item of entries) {
        const valid = this.validateVocabularyEntry(item);
        if (valid) result.push(valid);
      }
      return result.slice(-2000);
    } catch { return []; }
  },
  validateEmail(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 120) return '';
    return /^[^\s@<>,"';:\\]+@[^\s@<>,"';:\\]+\.[A-Za-z]{2,24}$/.test(trimmed) ? trimmed : '';
  },
  sanitizeSettingsObject(saved) {
    const defaults = {
      theme: 'light',
      fontSize: 17,
      lineHeight: 1.8,
      speechRate: 0.85,
      voiceUri: '',
      recallMode: false,
      blindListen: false,
      autoSpeak: false,
      cleanSdh: false,
      translationEmail: ''
    };
    const obj = saved && typeof saved === 'object' ? saved : {};
    return {
      theme: ['light', 'sepia', 'dark', 'system'].includes(obj.theme) ? obj.theme : defaults.theme,
      fontSize: Number.isFinite(obj.fontSize) ? Math.max(14, Math.min(24, obj.fontSize)) : defaults.fontSize,
      lineHeight: [1.6, 1.8, 2.2].includes(obj.lineHeight) ? obj.lineHeight : defaults.lineHeight,
      speechRate: [0.65, 0.85, 1, 1.15].includes(obj.speechRate) ? obj.speechRate : defaults.speechRate,
      voiceUri: typeof obj.voiceUri === 'string' && obj.voiceUri.length <= 300 ? obj.voiceUri : defaults.voiceUri,
      recallMode: Boolean(obj.recallMode),
      blindListen: Boolean(obj.blindListen),
      autoSpeak: Boolean(obj.autoSpeak),
      cleanSdh: Boolean(obj.cleanSdh),
      translationEmail: this.validateEmail(obj.translationEmail)
    };
  },
  readSettings(storage) {
    try {
      const saved = JSON.parse(storage.getItem(this.settingsKey)) || {};
      return this.sanitizeSettingsObject(saved);
    } catch { return this.sanitizeSettingsObject({}); }
  },
  sanitizeKnownWords(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (const raw of list) {
      if (typeof raw !== 'string') continue;
      const clean = this.plainWord(raw).replace(/\s+/g, ' ').trim();
      if (!clean || clean.length > 80 || !/^[a-z]+(?:['-][a-z]+)*(?:\s+[a-z]+(?:['-][a-z]+)*)*$/.test(clean)) continue;
      if (seen.has(clean)) continue;
      seen.add(clean);
      out.push(clean);
      if (out.length >= this.maxKnownWords) break;
    }
    return out;
  },
  readKnownWords(storage) {
    try {
      const parsed = JSON.parse(storage.getItem(this.knownWordsKey));
      return this.sanitizeKnownWords(parsed);
    } catch { return []; }
  },
  sanitizeTranslationEntries(entries, maxCount = 2000) {
    if (!Array.isArray(entries)) return [];
    const out = [];
    for (const entry of entries.slice(-maxCount)) {
      if (Array.isArray(entry) && typeof entry[0] === 'string' && entry[0].length > 0 && entry[0].length <= 1000 &&
          typeof entry[1]?.text === 'string' && entry[1].text.length > 0 && entry[1].text.length <= 10000) {
        out.push([entry[0], { text: entry[1].text, source: entry[1].source === 'device' ? 'device' : 'online' }]);
      }
    }
    return out;
  },
  buildFullBackup({ vocabulary = [], shelf = [], session = null, settings = {}, translations = [], knownWords = [], dailyStats = null } = {}) {
    const cleanVocab = [];
    for (const raw of Array.isArray(vocabulary) ? vocabulary : []) {
      if (cleanVocab.length >= 2000) break;
      const valid = this.validateVocabularyEntry(raw);
      if (valid) cleanVocab.push(valid);
    }
    const validSession = session ? this.validateShelfEntry(session) : null;
    const seenIds = new Set();
    const cleanShelf = [];
    const rawShelf = validSession ? [validSession, ...(Array.isArray(shelf) ? shelf : [])] : (Array.isArray(shelf) ? shelf : []);
    for (const raw of rawShelf) {
      const valid = this.validateShelfEntry(raw);
      if (!valid || seenIds.has(valid.id)) continue;
      seenIds.add(valid.id);
      cleanShelf.push({
        ...valid,
        translations: this.sanitizeTranslationEntries(valid.translations, 200)
      });
      if (cleanShelf.length >= this.maxShelfItems) break;
    }
    cleanShelf.sort((a, b) => b.updatedAt - a.updatedAt);
    const cleanDailyStats = dailyStats && typeof dailyStats === 'object' ? this.sanitizeDailyStatsObject(dailyStats) : null;
    return {
      app: 'altsatir',
      type: 'altsatir-full-backup',
      version: 2,
      exportedAt: Date.now(),
      settings: this.sanitizeSettingsObject(settings),
      vocabulary: cleanVocab,
      knownWords: this.sanitizeKnownWords(knownWords),
      ...(cleanDailyStats ? { dailyStats: cleanDailyStats } : {}),
      session: validSession ? { ...validSession, translations: this.sanitizeTranslationEntries(validSession.translations, 300) } : null,
      shelf: cleanShelf,
      translations: this.sanitizeTranslationEntries(translations, 1000)
    };
  },
  parseBackupPayload(parsed) {
    const notBackup = () => new Error('Bu dosya AltSatır yedeği değil ya da eksik indirilmiş. “Tam yedek” veya “Kelime JSON” ile indirdiğin .json dosyasını seç.');
    if (Array.isArray(parsed)) {
      if (parsed.length && !parsed.some(entry => this.validateVocabularyEntry(entry))) throw notBackup();
      return { kind: 'vocabulary', vocabulary: parsed, settings: null, session: null, shelf: [], translations: [], knownWords: [], dailyStats: null };
    }
    if (!parsed || typeof parsed !== 'object' || (parsed.type !== 'altsatir-full-backup' && parsed.app !== 'altsatir')) {
      throw notBackup();
    }
    if (parsed.vocabulary !== undefined && !Array.isArray(parsed.vocabulary)) {
      throw notBackup();
    }
    if (parsed.shelf !== undefined && !Array.isArray(parsed.shelf)) {
      throw notBackup();
    }
    const cleanVocab = [];
    for (const raw of parsed.vocabulary || []) {
      if (cleanVocab.length >= 2000) break;
      const valid = this.validateVocabularyEntry(raw);
      if (valid) cleanVocab.push(valid);
    }
    const settings = parsed.settings && typeof parsed.settings === 'object' ? this.sanitizeSettingsObject(parsed.settings) : null;
    const session = parsed.session && typeof parsed.session === 'object' ? this.validateShelfEntry(parsed.session) : null;
    const seenIds = new Set();
    const shelf = [];
    for (const raw of parsed.shelf || []) {
      const valid = this.validateShelfEntry(raw);
      if (!valid || seenIds.has(valid.id)) continue;
      seenIds.add(valid.id);
      shelf.push(valid);
    }
    shelf.sort((a, b) => b.updatedAt - a.updatedAt);
    const translations = this.sanitizeTranslationEntries(parsed.translations, 2000);
    const knownWords = this.sanitizeKnownWords(parsed.knownWords);
    const dailyStats = parsed.dailyStats && typeof parsed.dailyStats === 'object' ? this.sanitizeDailyStatsObject(parsed.dailyStats) : null;
    return {
      kind: 'full',
      vocabulary: cleanVocab,
      settings,
      session,
      shelf: shelf.slice(0, this.maxShelfItems),
      translations,
      knownWords,
      dailyStats
    };
  },
  sceneId(fileName, cues) {
    const list = Array.isArray(cues) && cues.length ? cues : [];
    const first = String(list[0]?.text || '').slice(0, 40);
    const last = String(list[list.length - 1]?.text || '').slice(0, 40);
    return `${String(fileName || 'sahne').trim().slice(0, 160)}::${list.length}::${first}::${last}`;
  },
  extractYouTubeVideoId(rawUrl) {
    try {
      const address = String(rawUrl || '').trim();
      // Adres çubuğundan elle yazılan adreste https:// olmayabilir.
      const parsed = new URL(/^[a-z][a-z0-9+.-]*:/i.test(address) ? address : `https://${address}`);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      let candidate = '';
      if (host === 'youtu.be') {
        candidate = parsed.pathname.split('/').filter(Boolean)[0] || '';
      } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
        candidate = parsed.searchParams.get('v') || '';
        if (!candidate) {
          const match = parsed.pathname.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})(?:[/?#]|$)/);
          if (match) candidate = match[1];
        }
      }
      return /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : '';
    } catch {
      return '';
    }
  },
  sanitizeYouTubeId(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;
    return this.extractYouTubeVideoId(trimmed);
  },
  validateShelfEntry(data) {
    if (!data || !this.validCues(data.cues)) return null;
    if (data.rawCues && !this.validCues(data.rawCues)) return null;
    if (data.turkishRaw && !this.validCues(data.turkishRaw)) return null;
    const rawCues = data.rawCues || data.cues;
    const fileName = typeof data.fileName === 'string' && data.fileName.trim() ? data.fileName.trim().slice(0, 512) : 'Son altyazı';
    const id = typeof data.id === 'string' && data.id.trim() ? data.id.slice(0, 300) : this.sceneId(fileName, rawCues);
    const syntheticTime = Boolean(data.syntheticTime);
    const youtubeVideoId = syntheticTime ? '' : this.sanitizeYouTubeId(data.youtubeVideoId);
    return {
      ...data,
      id,
      fileName,
      updatedAt: Number.isFinite(data.updatedAt) && data.updatedAt >= 0 ? data.updatedAt : Date.now(),
      current: Math.max(0, Math.min(Number.isInteger(data.current) ? data.current : 0, data.cues.length - 1)),
      visited: (Array.isArray(data.visited) ? data.visited : []).filter(i => Number.isInteger(i) && i >= 0 && i < data.cues.length),
      bookmarks: (Array.isArray(data.bookmarks) ? data.bookmarks : []).filter(i => Number.isInteger(i) && i >= 0 && i < rawCues.length),
      turkishFileName: typeof data.turkishFileName === 'string' ? data.turkishFileName.slice(0, 512) : '',
      turkishOffset: Number.isFinite(data.turkishOffset) ? data.turkishOffset : 0,
      mediaOffset: Number.isFinite(data.mediaOffset) ? Math.max(-60, Math.min(60, Number(data.mediaOffset.toFixed(1)))) : 0,
      youtubeVideoId,
      syntheticTime,
      combined: data.rawCues ? data.combined !== false : false,
      ...(Number.isInteger(data.currentSource) && data.currentSource >= 0 ? { currentSource: data.currentSource } : {})
    };
  },
  readShelf(storage) {
    try {
      const parsed = JSON.parse(storage.getItem(this.shelfKey));
      if (!Array.isArray(parsed)) return [];
      const seen = new Set();
      const items = [];
      for (const raw of parsed) {
        const valid = this.validateShelfEntry(raw);
        if (!valid || seen.has(valid.id)) continue;
        seen.add(valid.id);
        items.push(valid);
      }
      return items.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, this.maxShelfItems);
    } catch { return []; }
  },
  readSession(storage) {
    try {
      const data = JSON.parse(storage.getItem(this.sessionKey));
      if (!data || !this.validCues(data.cues)) return null;
      if (data.rawCues && !this.validCues(data.rawCues)) return null;
      if (data.turkishRaw && !this.validCues(data.turkishRaw)) return null;
      return {
        ...data,
        current: Math.max(0, Math.min(Number.isInteger(data.current) ? data.current : 0, data.cues.length - 1)),
        visited: (Array.isArray(data.visited) ? data.visited : []).filter(i => Number.isInteger(i) && i >= 0 && i < data.cues.length),
        mediaOffset: Number.isFinite(data.mediaOffset) ? Math.max(-60, Math.min(60, Number(data.mediaOffset.toFixed(1)))) : 0,
        youtubeVideoId: Boolean(data.syntheticTime) ? '' : this.sanitizeYouTubeId(data.youtubeVideoId)
      };
    } catch { return null; }
  },
  /**
   * Çekimli kelimenin yazım kurallarına uyan olası kökleri, en olasısı önce.
   * "hoped" yalnız "hope" olabilir: "hop" fiili ek alırken son harfini ikizler ("hopped").
   */
  wordStems(w) {
    const dict = globalThis.CORE_DICTIONARY;
    const stems = new Set();
    const isVerb = stem => /m[ae]k(?![a-zçğıöşü])/.test(dict.get(stem)?.meaning || '');
    // -ed, -ing, -er, -est öncesi: "hop" + e, "suit", ikizlenmiş "hopp"
    const addBeforeVowelSuffix = base => {
      const withE = `${base}e`;
      const doublesLastLetter = /^[^aeiouy]*(?:qu)?[aeiouy][^aeiouwxy]$/.test(base);
      // İki yazım da uyuyorsa ("suited": suit/suite, "severed": sever/severe) çekilen kelime fiildir.
      if (!doublesLastLetter && isVerb(base) && !isVerb(withE)) stems.add(base);
      stems.add(withE);
      stems.add(base);
      if (base.length > 2 && base.at(-1) === base.at(-2)) stems.add(base.slice(0, -1));
    };

    const irregular = globalThis.IRREGULAR_LEMMAS?.[w];
    if (irregular) stems.add(irregular);
    for (const group of globalThis.VERB_FORMS || []) {
      if (group.includes(w)) stems.add(group[0]);
    }
    if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) {
      if (w.endsWith('ies') && w.length > 4) stems.add(`${w.slice(0, -3)}y`);
      stems.add(w.slice(0, -1));
      if (w.endsWith('ves') && w.length > 4) {
        stems.add(`${w.slice(0, -3)}f`);
        stems.add(`${w.slice(0, -3)}fe`);
      }
      if (w.endsWith('es')) {
        stems.add(w.slice(0, -2));
        if (w.at(-3) === w.at(-4)) stems.add(w.slice(0, -3));
      }
    }
    if (w.endsWith('ied') && w.length > 4) stems.add(`${w.slice(0, -3)}y`);
    if (w.endsWith('ed') && w.length > 3) addBeforeVowelSuffix(w.slice(0, -2));
    if (w.endsWith('ying') && w.length >= 5) stems.add(`${w.slice(0, -4)}ie`);
    if (w.endsWith('ing') && w.length > 4) addBeforeVowelSuffix(w.slice(0, -3));
    if (w.endsWith('ier') && w.length > 4) stems.add(`${w.slice(0, -3)}y`);
    if (w.endsWith('iest') && w.length > 5) stems.add(`${w.slice(0, -4)}y`);
    if (w.endsWith('er') && w.length > 4) addBeforeVowelSuffix(w.slice(0, -2));
    if (w.endsWith('est') && w.length > 5) addBeforeVowelSuffix(w.slice(0, -3));
    if (w.endsWith('ly') && w.length > 4) {
      if (w.endsWith('ily')) stems.add(`${w.slice(0, -3)}y`);
      stems.add(w.slice(0, -2));
      stems.add(`${w.slice(0, -1)}e`);
      if (w.endsWith('ically')) stems.add(w.slice(0, -4));
    }
    stems.delete(w);
    return [...stems];
  },
  /** Tireli sayının Türkçesi: "thirty-two" otuz iki, "twenty-second" yirmi ikinci, "one-twenty" yüz yirmi ya da saat 1.20. */
  hyphenatedNumber(w) {
    const [first, second, extra] = w.split('-');
    if (!second || extra) return '';
    const own = (table, key) => (Object.hasOwn(table, key) ? table[key] : null);
    const tens = own(NUMBER_TENS, first);
    if (tens?.[1] >= 20) {
      const unit = own(NUMBER_UNITS, second)?.[0] || own(ORDINAL_UNITS, second);
      return unit ? `${tens[0]} ${unit}` : '';
    }
    const minutes = own(NUMBER_TENS, second);
    const unit = own(NUMBER_UNITS, first);
    const hour = unit?.[1] || own(CLOCK_HOURS, first);
    if (!minutes || !hour) return '';
    const clock = minutes[1] < 60 ? `saat ${hour}.${minutes[1]}` : '';
    const number = unit ? `${unit[1] === 1 ? '' : `${unit[0]} `}yüz ${minutes[0]}` : '';
    return [number, clock].filter(Boolean).join(' ya da ');
  },
  dictionaryLookup(word, allowAffix = true) {
    const dict = globalThis.CORE_DICTIONARY;
    if (!word || !(dict instanceof Map) || !dict.size) return null;
    const raw = this.plainWord(word).trim();
    const w = raw.endsWith("'s") && raw.length > 3 ? raw.slice(0, -2) : raw.replace(/'+$/, '');
    if (!/^[a-z]+(?:-[a-z]+)?$/.test(w)) return null;
    for (const key of [w, ...this.wordStems(w)]) {
      const entry = dict.get(key);
      if (entry) return { term: raw, lemma: key, meaning: entry.meaning, level: entry.level };
    }
    const number = this.hyphenatedNumber(w);
    if (number) return { term: raw, lemma: w, meaning: number, level: 'A1' };
    if (!allowAffix || w.includes('-')) return null;

    const prefixes = [
      ['un', 'olumsuz: '],
      ['re', 'yeniden: '],
      ['mis', 'yanlış: '],
      ['over', 'aşırı: '],
      ['under', 'yetersiz / alt: '],
      ['non', 'olmayan: '],
      ['pre', 'ön / önceden: '],
      ['dis', 'olumsuz / ters: ']
    ];
    // "undertook" önce "undertake" olarak aranır; ön eki ayrı çevirmek ("alt: almak") yanıltır.
    for (const [pre] of prefixes) {
      if (!w.startsWith(pre)) continue;
      for (const stem of this.wordStems(w.slice(pre.length))) {
        const entry = dict.get(pre + stem);
        if (entry) return { term: raw, lemma: pre + stem, meaning: entry.meaning, level: entry.level };
      }
    }

    const suffixes = [
      ['ness', 'isim eki (-lik/-lık)'],
      ['less', 'yokluk eki (-siz/-sız)'],
      ['ment', 'isim eki'],
      ['able', '-ebilir / uygun'],
      ['ible', '-ebilir / uygun'],
      ['ful', 'dolu / -li']
    ];
    for (const [suf, note] of suffixes) {
      if (w.endsWith(suf) && w.length - suf.length >= 4) {
        const stem = w.slice(0, -suf.length);
        const stemVariants = [stem];
        if (stem.endsWith('i')) stemVariants.push(`${stem.slice(0, -1)}y`);
        stemVariants.push(`${stem}e`);
        for (const v of stemVariants) {
          const hit = dict.get(v);
          if (hit) {
            return { term: raw, lemma: v, meaning: `${hit.meaning} (${note})`, level: hit.level };
          }
        }
      }
    }

    for (const [pre, label] of prefixes) {
      if (w.startsWith(pre) && w.length - pre.length >= 4) {
        const base = w.slice(pre.length);
        const hit = this.dictionaryLookup(base, false);
        if (hit) {
          return { term: raw, lemma: hit.lemma, meaning: `${label}${hit.meaning}`, level: hit.level };
        }
      }
    }
    return null;
  },
  contextMeaning(word, sentence) {
    if (!word || !sentence) return null;
    const w = this.plainWord(word).trim();
    if (!w) return null;
    const text = sentence.replace(/[’‘`]/g, "'");
    const candidates = new Set([w]);
    for (const group of globalThis.VERB_FORMS || []) {
      if (group.includes(w)) candidates.add(group[0]);
    }
    if (w.endsWith('ing') && w.length > 4) {
      candidates.add(w.slice(0, -3));
      candidates.add(`${w.slice(0, -3)}e`);
      if (w.at(-4) === w.at(-5)) candidates.add(w.slice(0, -4));
    }
    if (w.endsWith('ed') && w.length > 3) {
      candidates.add(w.slice(0, -2));
      candidates.add(w.slice(0, -1));
      if (w.at(-3) === w.at(-4)) candidates.add(w.slice(0, -3));
      if (w.endsWith('ied')) candidates.add(`${w.slice(0, -3)}y`);
    }
    if (w.endsWith('es') && w.length > 3) {
      candidates.add(w.slice(0, -2));
      if (w.endsWith('ies')) candidates.add(`${w.slice(0, -3)}y`);
    }
    if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) {
      candidates.add(w.slice(0, -1));
    }
    for (const key of candidates) {
      if (!Object.hasOwn(CONTEXT_RULES, key)) continue;
      const matched = CONTEXT_RULES[key].find(([pattern]) => pattern.test(text))?.[1];
      if (matched) return matched;
    }
    return null;
  },
  offlineSentenceGlossary(sentence, idioms = []) {
    if (!sentence || typeof sentence !== 'string') return [];
    const results = [];
    const seen = new Set();
    const coveredSpans = [];
    const shorten = meaning => {
      const parts = String(meaning || '').split(/[;,]/).map(s => s.trim()).filter(Boolean);
      return parts.slice(0, 2).join(', ') || String(meaning || '').trim();
    };
    const pushItem = (term, meaning) => {
      const key = String(term || '').toLowerCase().trim();
      const short = shorten(meaning);
      if (!key || !short || seen.has(key) || results.length >= 6) return;
      seen.add(key);
      results.push({ term: term.trim(), meaning: short });
    };

    for (const idiom of Array.isArray(idioms) ? idioms : []) {
      const phrase = Number.isInteger(idiom.startOffset) && Number.isInteger(idiom.end)
        ? sentence.slice(idiom.startOffset, idiom.end)
        : (idiom.canonical || '');
      if (phrase && idiom.meaning) {
        pushItem(phrase, idiom.meaning);
        if (Number.isInteger(idiom.startOffset) && Number.isInteger(idiom.end)) {
          coveredSpans.push([idiom.startOffset, idiom.end]);
        }
      }
    }

    const spokenForms = globalThis.SPOKEN_FORMS || {};
    const tokens = [...sentence.matchAll(WORD_PATTERN)];
    const keepBasic = tokens.length <= 3;

    for (const match of tokens) {
      if (results.length >= 6) break;
      const start = match.index;
      if (coveredSpans.some(([s, e]) => start >= s && start < e)) continue;
      const raw = match[0];
      const norm = this.plainWord(raw);
      const spoken = spokenForms[norm];
      if (spoken?.slang) {
        pushItem(raw, spoken.meaning);
        continue;
      }
      if (!keepBasic && (norm.length <= 2 || GLOSSARY_SKIPS.has(norm))) continue;
      const ctx = this.contextMeaning(raw, sentence);
      if (ctx) {
        pushItem(raw, ctx);
        continue;
      }
      const dict = this.dictionaryLookup(raw);
      if (dict?.meaning) {
        pushItem(raw, dict.meaning);
      }
    }
    return results;
  },
  findGrammarMatches(text, existingIdioms = []) {
    if (!text || typeof text !== 'string') return [];
    const v3Suffix = "(?:[a-z]{2,}(?:ed|en)|been|done|gone|seen|told|said|made|taken|given|known|found|left|kept|felt|heard|held|sent|spent|built|bought|brought|caught|taught|thought|fought|lost|won|paid|sold|read|put|cut|hit|let|set|shut|run|come|become|begun|broken|chosen|driven|eaten|fallen|flown|forgotten|forgiven|frozen|grown|hidden|ridden|risen|shaken|shown|spoken|stolen|sworn|thrown|woken|worn|written|had|got|gotten|shot|killed|fired|arrested|fixed|checked|changed|cleaned|repaired|tested|followed|watched)";
    const rules = [
      {
        id: 'past-modal-should',
        title: 'should have + V3',
        meaning: 'yapmalıydı / yapmamalıydı (geçmişte gerçekleşmemiş eylem veya pişmanlık)',
        regex: new RegExp(`\\b(?:should(?:n['’]t|\\s+not)?\\s+have|should['’]ve)\\s+(?:been\\s+)?${v3Suffix}\\b`, 'gi')
      },
      {
        id: 'past-modal-could',
        title: 'could have + V3',
        meaning: 'yapabilirdi / yapmış olamaz (geçmiş olasılık veya kaçırılan fırsat)',
        regex: new RegExp(`\\b(?:could(?:n['’]t|\\s+not)?\\s+have|could['’]ve)\\s+(?:been\\s+)?${v3Suffix}\\b`, 'gi')
      },
      {
        id: 'past-modal-would',
        title: 'would have + V3',
        meaning: 'yapardı / yapmazdı (geçmişte gerçekleşmemiş koşul sonucu)',
        regex: new RegExp(`\\b(?:would(?:n['’]t|\\s+not)?\\s+have|would['’]ve)\\s+(?:been\\s+)?${v3Suffix}\\b`, 'gi')
      },
      {
        id: 'past-modal-must',
        title: 'must have + V3',
        meaning: 'yapmış olmalı (geçmişe dair güçlü çıkarım)',
        regex: new RegExp(`\\b(?:must(?:\\s+not)?\\s+have|must['’]ve)\\s+(?:been\\s+)?${v3Suffix}\\b`, 'gi')
      },
      {
        id: 'past-modal-might',
        title: 'might / may have + V3',
        meaning: 'yapmış olabilir (geçmişe dair ihtimal)',
        regex: new RegExp(`\\b(?:might|may)(?:\\s+not)?\\s+have\\s+(?:been\\s+)?${v3Suffix}\\b`, 'gi')
      },
      {
        id: 'be-get-used-to-ing',
        title: 'be / get used to + V-ing',
        meaning: 'bir şeye alışkın olmak / alışmak ("to" edat olduğu için fiil -ing alır)',
        regex: /\b(?:am|is|are|was|were|be|been|being|get|gets|got|getting|['’]m|['’]re|['’]s)\s+(?:not\s+)?used\s+to\s+[a-z]{3,}ing\b/gi,
        overrideShorterIdiom: true
      },
      {
        id: 'second-conditional-were',
        title: 'If ... were (2. tip koşul)',
        meaning: 'şimdiki zamanda hayali durum ("yerinde olsam / öyle olsaydı...")',
        regex: /\bif\s+(?:i|he|she|it)\s+were(?:\s+you|\s+not|\s+[a-z]+)?\b/gi
      },
      {
        id: 'third-conditional',
        title: 'If ... had + V3 (3. tip koşul)',
        meaning: 'geçmişin tersini varsayma ("yapmış olsaydı / bilseydim...")',
        regex: new RegExp(`\\b(?:if\\s+(?:i|you|we|they|he|she|it)\\s+(?:had(?:n['’]t|\\s+not)?|['’]d(?:\\s+not)?)\\s+${v3Suffix}|had\\s+(?:i|you|we|they|he|she)\\s+(?:not\\s+)?(?:known|seen|been|told|stayed|left|heard))\\b`, 'gi')
      },
      {
        id: 'wish-clause',
        title: 'wish + Past (keşke kalıbı)',
        meaning: 'şimdiki veya geçmiş gerçeğin tersini dileme ("keşke bilseydim / olsaydı")',
        regex: /\bwish(?:ed|es)?\s+(?:i|you|we|they|he|she|it)\s+(?:were|had(?:n['’]t)?|could(?:n['’]t)?|would(?:n['’]t)?|knew|didn['’]t)\b/gi
      },
      {
        id: 'perfect-continuous',
        title: 'have / has been + V-ing',
        meaning: 'geçmişte başlayıp süregelen eylem ("...dır yapıyor / yapmaktaydı")',
        regex: /\b(?:(?:have|has|had)(?:n['’]t|\s+not)?|(?:i|you|we|they)['’]ve|(?:he|she|it)['’]s|(?:i|you|we|they|he|she)['’]d)\s+been\s+[a-z]{3,}ing\b/gi
      },
      {
        id: 'passive-continuous',
        title: 'be + being + V3 (edilgen)',
        meaning: 'o sırada bir işin yapılıyor / yapılıyordu olması ("izleniyor / takip ediliyordu")',
        regex: new RegExp(`\\b(?:am|is|are|was|were)(?:n['’]t|\\s+not)?\\s+being\\s+${v3Suffix}\\b`, 'gi')
      },
      {
        id: 'causative-have-get',
        title: 'have / get + nesne + V3 (ettirgen)',
        meaning: 'bir işi başkasına yaptırmak veya bir durumun başına gelmesi',
        regex: /\b(?:get|gets|got|getting|have|has|had)\s+(?:it|this|that|them|him|her|me|us|my\s+[a-z]+|your\s+[a-z]+|the\s+[a-z]+)\s+(?:fixed|done|checked|changed|cleaned|repaired|tested|fired|arrested|killed|built|cut|painted|delivered|removed|replaced|stolen)\b/gi
      },
      {
        id: 'its-time-past',
        title: "It's time + Past",
        meaning: 'vakti çoktan geldi (geçmiş zaman fiiliyle şimdiki zaman vurgusu)',
        regex: /\bit(?:['’]s|\s+is)\s+(?:(?:high|about)\s+)?time\s+(?:i|you|we|they|he|she)\s+(?:left|went|told|stopped|started|moved|had|got|did|knew|[a-z]{3,}ed)\b/gi
      },
      {
        id: 'by-the-time',
        title: 'by the time',
        meaning: '"... olana kadar / olduğunda çoktan"',
        regex: /\bby\s+the\s+time\b/gi
      },
      {
        id: 'as-if-though',
        title: 'as if / as though',
        meaning: '"sanki / -mış gibi"',
        regex: /\bas\s+(?:if|though)\b/gi
      },
      {
        id: 'no-matter',
        title: 'no matter ...',
        meaning: '"ne / nasıl / kim / nerede olursa olsun"',
        regex: /\bno\s+matter\s+(?:what|how|where|who|when|which)\b/gi
      }
    ];

    const idioms = Array.isArray(existingIdioms) ? existingIdioms : [];
    const results = [];
    for (const rule of rules) {
      rule.regex.lastIndex = 0;
      let match;
      while ((match = rule.regex.exec(text)) !== null) {
        const start = match.index;
        const end = start + match[0].length;
        const spanText = text.slice(start, end);
        const words = [...spanText.matchAll(WORD_PATTERN)];
        if (!words.length) continue;
        const firstWordStart = start + words[0].index;
        const lastWord = words[words.length - 1];
        const lastWordStart = start + lastWord.index;
        const lastWordEnd = lastWordStart + lastWord[0].length;

        const overlapsIdiom = idioms.some(it =>
          firstWordStart < it.end && lastWordEnd > it.startOffset &&
          (!rule.overrideShorterIdiom || (lastWordEnd - firstWordStart) <= (it.end - it.startOffset))
        );
        if (overlapsIdiom) continue;
        if (results.some(r => firstWordStart < r.end && lastWordEnd > r.startOffset)) continue;

        results.push({
          startOffset: firstWordStart,
          endOffset: lastWordStart,
          end: lastWordEnd,
          canonical: rule.title,
          title: rule.title,
          meaning: rule.meaning,
          category: 'grammar'
        });
      }
    }
    return results.sort((a, b) => a.startOffset - b.startOffset);
  },
  findConnectedSpeech(text, existingIdioms = [], existingGrammar = []) {
    if (!text || typeof text !== 'string') return [];
    const rules = [
      {
        title: 'want to → "wanna"',
        meaning: 'Hızlı konuşmada "t" yutulur; tek kelime gibi "wanna" duyulur.',
        regex: /\bwant(?:ed)?\s+to\b/gi
      },
      {
        title: 'going to → "gonna"',
        meaning: 'Eylem öncesi "going to" hızlı konuşmada "gonna" şeklinde kısaltılır.',
        regex: /\bgoing\s+to\b(?=\s+(?!(?:the|a|an|my|your|his|her|our|their|this|that|work|school|bed|town|jail|prison|court|hospital|church|college|home)\b)[a-z]{2,})/gi
      },
      {
        title: 'have / has to → "hafta / hasta"',
        meaning: 'Zorunluluk anlamında /v/ ve /z/ sertleşerek "hafta / hasta" gibi duyulur.',
        regex: /\b(?:have|has)\s+to\b/gi
      },
      {
        title: 'got to → "gotta"',
        meaning: 'Hızlı konuşmada "got to" tek parça "gotta / gada" gibi duyulur.',
        regex: /\bgot\s+to\b/gi
      },
      {
        title: 'supposed to → "sıpousta"',
        meaning: 'Aradaki /d/ sesi düşer; "sıpousta" gibi tek parça duyulur.',
        regex: /\bsupposed\s+to\b/gi
      },
      {
        title: 'used to → "yusta"',
        meaning: 'Aradaki /d/ düşer ve /z/ sertleşerek "yusta" gibi duyulur.',
        regex: /\bused\s+to\b/gi
      },
      {
        title: 'out of → "outta"',
        meaning: '"of" vurgusuzlaşır; hızlı konuşmada "outta / auda" gibi birleşir.',
        regex: /\bout\s+of\b/gi
      },
      {
        title: '... of → "kinda / sorta / lotta"',
        meaning: '"of" kelimesindeki /v/ düşer ve önceki kelimeye kısa "ı/a" sesiyle eklenir.',
        regex: /\b(?:kind|sort|lot|lots)\s+of\b/gi
      },
      {
        title: 'let me / give me → "lemme / gimme"',
        meaning: 'Sessiz harfler kaynaşır; "lemi / gimi" gibi tek kelime duyulur.',
        regex: /\b(?:let|give)\s+me\b/gi
      },
      {
        title: '... + you → /c/ - /ç/ kaynaşması',
        meaning: '/d/ veya /t/ ile biten kelime "you" ile birleşince "dicu, wucu, kucu, donçu" gibi duyulur.',
        regex: /\b(?:did|would|could|should|don['’]t|didn['’]t|won['’]t|can['’]t|what)\s+you\b/gi
      },
      {
        title: 'modal + have → "shoulda / coulda / -ıv"',
        meaning: 'Yardımcı "have" vurgusuzdur; çoğu zaman kısa bir "-ıv" veya "-a" sesi olarak duyulur.',
        regex: /\b(?:should|could|would|must|might|may)\s+have\b/gi
      },
      {
        title: 'Düşen "h / th" → zamir kaynaşması',
        meaning: 'Hızlı konuşmada "him / her / them" başındaki ses düşer ("tell\'im / ask\'er / told\'em" gibi önceki kelimeye yapışır).',
        regex: /\b(?:tell|told|ask|asked|give|gave|call|called|find|found|see|saw|seen|help|helped|let|keep|kept|leave|left|with|for|at|to|from)\s+(?:him|her|them)\b/gi
      }
    ];

    const idioms = Array.isArray(existingIdioms) ? existingIdioms : [];
    const results = [];
    for (const rule of rules) {
      rule.regex.lastIndex = 0;
      let match;
      while ((match = rule.regex.exec(text)) !== null) {
        if (results.length >= 3) break;
        const start = match.index;
        const end = start + match[0].length;
        const spanText = text.slice(start, end);
        const words = [...spanText.matchAll(WORD_PATTERN)];
        if (words.length < 2) continue;
        const firstWordStart = start + words[0].index;
        const lastWord = words[words.length - 1];
        const lastWordStart = start + lastWord.index;
        const lastWordEnd = lastWordStart + lastWord[0].length;
        const exactIdiom = idioms.some(it => it.startOffset === firstWordStart && it.end === lastWordEnd);
        if (exactIdiom) continue;
        if (results.some(r => firstWordStart < r.end && lastWordEnd > r.startOffset)) continue;
        results.push({
          startOffset: firstWordStart,
          endOffset: lastWordStart,
          end: lastWordEnd,
          canonical: rule.title,
          title: rule.title,
          meaning: rule.meaning,
          category: 'connected'
        });
      }
      if (results.length >= 3) break;
    }
    return results.sort((a, b) => a.startOffset - b.startOffset);
  },
  buildQuizDeck(scopedEntries, allEntries = [], randomFn = Math.random) {
    if (!Array.isArray(scopedEntries) || !scopedEntries.length) return [];
    const ordered = [
      ...scopedEntries.filter(e => this.isDue(e)),
      ...scopedEntries.filter(e => !this.isDue(e))
    ];
    const normMeaning = m => String(m || '').trim().toLowerCase();
    const distractorPool = [];
    const seenPool = new Set();
    const pushMeaning = raw => {
      const m = String(raw || '').trim();
      const key = normMeaning(m);
      if (!key || seenPool.has(key)) return;
      seenPool.add(key);
      distractorPool.push(m);
    };

    for (const entry of [...scopedEntries, ...(Array.isArray(allEntries) ? allEntries : [])]) {
      pushMeaning(entry?.meaning);
    }
    for (const item of globalThis.SUBTITLE_IDIOMS || []) {
      if (distractorPool.length >= 120) break;
      pushMeaning(item?.[1]);
    }
    if (globalThis.CORE_DICTIONARY instanceof Map) {
      for (const val of globalThis.CORE_DICTIONARY.values()) {
        if (distractorPool.length >= 260) break;
        pushMeaning(val?.meaning);
      }
    }

    const shuffle = arr => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(randomFn() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    };

    return ordered.map(entry => {
      const targetKey = normMeaning(entry.meaning);
      const candidates = distractorPool.filter(m => normMeaning(m) !== targetKey);
      const picked = shuffle(candidates).slice(0, 3);
      while (picked.length < 3) {
        const fallback = ['beklemek / durmak', 'çözmek / anlamak', 'ayrılmak / gitmek', 'kabul etmek'][picked.length];
        if (normMeaning(fallback) !== targetKey && !picked.includes(fallback)) picked.push(fallback);
        else picked.push(`diğer anlam ${picked.length + 1}`);
      }
      const options = shuffle([entry.meaning, ...picked]);
      return {
        entry,
        options,
        correctIndex: options.indexOf(entry.meaning)
      };
    });
  },
  validateExtensionPayload(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const normalizeCueList = list => {
      if (!Array.isArray(list) || !list.length || list.length > this.limits.cues) return null;
      const cleaned = [];
      for (const item of list) {
        if (!item || typeof item.text !== 'string') return null;
        const text = item.text.replace(/\s+/g, ' ').trim();
        const start = Number(item.start);
        let end = Number(item.end);
        if (!text || text.length > this.limits.cueText || !Number.isFinite(start) || start < 0) return null;
        if (!Number.isFinite(end) || end <= start) end = start + 2.5;
        if (end > this.limits.maxTime) return null;
        cleaned.push({ start: Number(start.toFixed(3)), end: Number(end.toFixed(3)), text });
      }
      cleaned.sort((a, b) => a.start - b.start);
      return this.validCues(cleaned) ? cleaned : null;
    };

    const enCues = normalizeCueList(raw.enCues);
    if (!enCues) return null;
    let trCues = null;
    if (Array.isArray(raw.trCues) && raw.trCues.length) {
      trCues = normalizeCueList(raw.trCues);
    }
    const rawTitle = typeof raw.title === 'string' ? raw.title.replace(/\s+/g, ' ').trim() : '';
    const title = (rawTitle || 'Tarayıcıdan Aktarılan Sahne').slice(0, 200);
    const syntheticTime = Boolean(raw.syntheticTime);
    const youtubeVideoId = syntheticTime ? '' : this.sanitizeYouTubeId(raw.youtubeVideoId);
    return {
      title,
      enCues,
      trCues,
      syntheticTime,
      youtubeVideoId
    };
  },
  analyzeEpisode(cues, findMatchesFn) {
    const steps = this.analyzeEpisodeSteps(cues, findMatchesFn);
    let result;
    do { result = steps.next(); } while (!result.done);
    return result.value;
  },
  *analyzeEpisodeSteps(cues, findMatchesFn) {
    const empty = {
      cueCount: 0,
      wordCount: 0,
      uniqueWords: 0,
      durationSeconds: 0,
      wordsPerMinute: 0,
      expressions: [],
      grammarPatterns: [],
      connectedSpeech: [],
      topWords: [],
      cefrCounts: { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0 },
      cefrTotal: 0,
      basicRatio: 0,
      advancedWords: []
    };
    if (!Array.isArray(cues) || !cues.length) return empty;

    const allTokens = new Set();
    const wordCounts = new Map();
    const expressionMap = new Map();
    const grammarMap = new Map();
    const connectedMap = new Map();
    const spokenForms = globalThis.SPOKEN_FORMS || {};
    const lookupCache = new Map();
    const seenLemmas = new Map();
    const cefrCounts = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0 };
    const advancedMap = new Map();
    let wordCount = 0;

    for (let index = 0; index < cues.length; index++) {
      const cue = cues[index];
      const text = cue.text || '';
      const words = [...text.matchAll(WORD_PATTERN)];
      wordCount += words.length;
      const seenWordsInCue = new Set();

      for (const match of words) {
        const normalized = this.plainWord(match[0]);
        allTokens.add(normalized);

        const spoken = spokenForms[normalized];
        if (spoken && spoken.slang) {
          const existing = expressionMap.get(`slang:${normalized}`);
          if (existing) {
            if (existing.indices.at(-1) !== index) existing.indices.push(index);
            existing.count++;
          } else {
            expressionMap.set(`slang:${normalized}`, {
              phrase: match[0],
              meaning: `${spoken.expanded} → ${spoken.meaning}`,
              category: 'slang',
              count: 1,
              firstIndex: index,
              indices: [index]
            });
          }
        }

        const baseWord = normalized.replace(/'(s|t|re|ve|ll|d|m)$/i, '');
        if (baseWord.length >= 2 && /^[a-z]+(?:-[a-z]+)?$/.test(baseWord)) {
          let dictHit;
          if (lookupCache.has(baseWord)) {
            dictHit = lookupCache.get(baseWord);
          } else {
            dictHit = this.dictionaryLookup(baseWord);
            lookupCache.set(baseWord, dictHit);
          }
          if (dictHit && Object.hasOwn(cefrCounts, dictHit.level)) {
            if (!seenLemmas.has(dictHit.lemma)) {
              seenLemmas.set(dictHit.lemma, dictHit.level);
              cefrCounts[dictHit.level]++;
            }
            if ((dictHit.level === 'B2' || dictHit.level === 'C1') && dictHit.lemma.length >= 4 && !STOP_WORDS.has(dictHit.lemma)) {
              const existingAdv = advancedMap.get(dictHit.lemma);
              if (existingAdv) {
                existingAdv.count++;
                if (existingAdv.indices.at(-1) !== index) existingAdv.indices.push(index);
              } else {
                advancedMap.set(dictHit.lemma, {
                  word: dictHit.lemma,
                  surface: match[0],
                  level: dictHit.level,
                  meaning: dictHit.meaning,
                  count: 1,
                  firstIndex: index,
                  indices: [index]
                });
              }
            }
          }
        }

        if (baseWord.length >= 4 && !STOP_WORDS.has(baseWord) && /^[a-z]+$/.test(baseWord)) {
          const entry = wordCounts.get(baseWord) || { word: baseWord, count: 0, firstIndex: index, indices: [] };
          entry.count++;
          if (!seenWordsInCue.has(baseWord)) {
            entry.indices.push(index);
            seenWordsInCue.add(baseWord);
          }
          wordCounts.set(baseWord, entry);
        }
      }

      const idiomMatches = typeof findMatchesFn === 'function' ? (findMatchesFn(text, index) || []) : [];
      for (const m of idiomMatches) {
        const rawPhrase = text.slice(m.startOffset, m.end);
        const key = (m.canonical || rawPhrase).toLowerCase().replace(/’/g, "'");
        const existing = expressionMap.get(key);
        if (existing) {
          existing.count++;
          if (existing.indices.at(-1) !== index) existing.indices.push(index);
        } else {
          expressionMap.set(key, {
            phrase: rawPhrase,
            meaning: m.meaning,
            category: m.category || 'idiom',
            count: 1,
            firstIndex: index,
            indices: [index]
          });
        }
      }
      const gMatches = Array.isArray(cue.grammar) ? cue.grammar : this.findGrammarMatches(text, idiomMatches);
      for (const g of gMatches) {
        const rawPhrase = text.slice(g.startOffset, g.end);
        const key = (g.title || g.canonical || rawPhrase).toLowerCase();
        const existing = grammarMap.get(key);
        if (existing) {
          existing.count++;
          if (existing.indices.at(-1) !== index) existing.indices.push(index);
        } else {
          grammarMap.set(key, {
            phrase: rawPhrase,
            title: g.title || g.canonical,
            meaning: g.meaning,
            category: 'grammar',
            count: 1,
            firstIndex: index,
            indices: [index]
          });
        }
      }
      const cMatches = Array.isArray(cue.connected) ? cue.connected : this.findConnectedSpeech(text, idiomMatches, gMatches);
      for (const cs of cMatches) {
        const rawPhrase = text.slice(cs.startOffset, cs.end);
        const key = (cs.title || cs.canonical || rawPhrase).toLowerCase();
        const existing = connectedMap.get(key);
        if (existing) {
          existing.count++;
          if (existing.indices.at(-1) !== index) existing.indices.push(index);
        } else {
          connectedMap.set(key, {
            phrase: rawPhrase,
            title: cs.title || cs.canonical,
            meaning: cs.meaning,
            category: 'connected',
            count: 1,
            firstIndex: index,
            indices: [index]
          });
        }
      }
      if (index % 100 === 99) yield;
    }

    const durationSeconds = Math.max(0, cues[cues.length - 1].end - cues[0].start);
    const wordsPerMinute = durationSeconds >= 10 ? Math.round((wordCount / durationSeconds) * 60) : 0;
    const expressions = [...expressionMap.values()].sort((a, b) => b.count - a.count || a.firstIndex - b.firstIndex);
    const grammarPatterns = [...grammarMap.values()].sort((a, b) => b.count - a.count || a.firstIndex - b.firstIndex);
    const connectedSpeech = [...connectedMap.values()].sort((a, b) => b.count - a.count || a.firstIndex - b.firstIndex);
    const topWords = [...wordCounts.values()]
      .filter(entry => entry.count >= 2)
      .sort((a, b) => b.count - a.count || a.firstIndex - b.firstIndex)
      .slice(0, 30);
    const cefrTotal = cefrCounts.A1 + cefrCounts.A2 + cefrCounts.B1 + cefrCounts.B2 + cefrCounts.C1;
    const basicRatio = cefrTotal ? Math.round(((cefrCounts.A1 + cefrCounts.A2 + cefrCounts.B1) / cefrTotal) * 100) : 0;
    const advancedWords = [...advancedMap.values()]
      .sort((a, b) => b.count - a.count || (a.level === 'C1' ? 0 : 1) - (b.level === 'C1' ? 0 : 1) || a.firstIndex - b.firstIndex)
      .slice(0, 40);

    return {
      cueCount: cues.length,
      wordCount,
      uniqueWords: allTokens.size,
      durationSeconds,
      wordsPerMinute,
      expressions,
      grammarPatterns,
      connectedSpeech,
      topWords,
      cefrCounts,
      cefrTotal,
      basicRatio,
      advancedWords
    };
  },
  reviewVocabularyItem(entry, rating, now = Date.now()) {
    const reps = Number.isInteger(entry.reps) && entry.reps >= 0 ? entry.reps : 0;
    const interval = Number.isFinite(entry.interval) && entry.interval >= 0 ? entry.interval : 0;
    const ease = Number.isFinite(entry.ease) ? Math.max(1.3, Math.min(3.0, entry.ease)) : 2.5;
    const dayMs = 86400000;

    if (rating === 'again') {
      return {
        ...entry,
        reps: 0,
        interval: 0,
        ease: Math.max(1.3, Number((ease - 0.2).toFixed(2))),
        nextReview: now + 5 * 60 * 1000
      };
    }
    if (rating === 'hard') {
      const nextInterval = reps === 0 ? 1 : Math.max(1, Math.round(interval * 1.2));
      return {
        ...entry,
        reps: reps + 1,
        interval: nextInterval,
        ease: Math.max(1.3, Number((ease - 0.15).toFixed(2))),
        nextReview: now + (reps === 0 ? 12 * 3600 * 1000 : nextInterval * dayMs)
      };
    }
    if (rating === 'easy') {
      const nextInterval = reps === 0 ? 3 : reps === 1 ? 7 : Math.max(1, Math.round(interval * ease * 1.3));
      return {
        ...entry,
        reps: reps + 1,
        interval: nextInterval,
        ease: Math.min(3.0, Number((ease + 0.15).toFixed(2))),
        nextReview: now + nextInterval * dayMs
      };
    }
    const nextInterval = reps === 0 ? 1 : reps === 1 ? 3 : Math.max(1, Math.round(interval * ease));
    return {
      ...entry,
      reps: reps + 1,
      interval: nextInterval,
      ease,
      nextReview: now + nextInterval * dayMs
    };
  },
  isDue(entry, now = Date.now()) {
    return !entry?.nextReview || entry.nextReview <= now;
  },
  findTermRange(term, sentence) {
    if (!term || !sentence) return null;
    const trimmed = String(term).trim();
    if (!trimmed) return null;
    const escaped = trimmed
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/['’‘`]/g, "['’‘`]")
      .replace(/\s+/g, '\\s+');
    const boundaryMatch = sentence.match(new RegExp(`(?<![${WORD_LETTERS}])${escaped}(?![${WORD_LETTERS}])`, 'i'));
    if (boundaryMatch) return { start: boundaryMatch.index, end: boundaryMatch.index + boundaryMatch[0].length };
    const looseMatch = sentence.match(new RegExp(escaped, 'i'));
    if (looseMatch) return { start: looseMatch.index, end: looseMatch.index + looseMatch[0].length };
    return null;
  },
  buildClozeSentence(term, sentence) {
    if (!term || !sentence) return null;
    const trimmed = term.trim();
    if (!trimmed) return null;
    const escaped = trimmed
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/['’‘`]/g, "['’‘`]")
      .replace(/\s+/g, '\\s+');
    const regex = new RegExp(`(?<![${WORD_LETTERS}])${escaped}(?![${WORD_LETTERS}])`, 'i');
    const match = sentence.match(regex);
    if (!match) return null;
    const masked = sentence.slice(0, match.index) + '_____' + sentence.slice(match.index + match[0].length);
    return { masked, answer: match[0] };
  },
  gradeDictation(expectedSentence, userAttempt) {
    const expectedDisplay = String(expectedSentence || '').match(TOKEN_PATTERN) || [];
    const attemptDisplay = String(userAttempt || '').match(TOKEN_PATTERN) || [];
    const expectedNorm = expectedDisplay.map(this.plainWord);
    const attemptNorm = attemptDisplay.map(this.plainWord);
    const n = expectedNorm.length;
    const m = attemptNorm.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = expectedNorm[i] === attemptNorm[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const matchedIndices = new Set();
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (expectedNorm[i] === attemptNorm[j]) {
        matchedIndices.add(i);
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        i++;
      } else {
        j++;
      }
    }
    const matchedCount = matchedIndices.size;
    return {
      expectedCount: n,
      matchedCount,
      accuracy: n ? Math.round((matchedCount / n) * 100) : 0,
      exact: n > 0 && matchedCount === n && m === n,
      tokens: expectedDisplay.map((word, idx) => ({ word, ok: matchedIndices.has(idx) }))
    };
  },
  /**
   * Kayan altyazıda (YouTube'un otomatik altyazısı) her kayıt, bir öncekinin son satırıyla başlar.
   * Satırları yalnız ilk göründükleri kayıtta bırakır. Kayıtlar: [{ start, end, lines }]
   */
  unrollLines(records) {
    const repeated = records.map(({ lines }, index) => {
      const previous = index ? records[index - 1].lines : [];
      for (let count = Math.min(previous.length, lines.length); count > 0; count--) {
        if (previous.slice(-count).join('\n') === lines.slice(0, count).join('\n')) return count;
      }
      return 0;
    });
    const rolling = records.filter(({ lines }, index) => repeated[index] && repeated[index] < lines.length).length;
    if (rolling < records.length * 0.3) return records;
    return records.map((record, index) => ({ ...record, lines: record.lines.slice(repeated[index]) })).filter(record => record.lines.length);
  },
  /** Satırdaki İngilizce sözcük sayısından Türkçe sözcük sayısını çıkarır. Özel adlar ve iki dilde de geçen sözcükler sayılmaz. */
  englishLeaning(line) {
    const text = line.normalize('NFC').replace(/’/g, "'");
    let leaning = 0;
    for (const { 0: word, index } of text.matchAll(/[A-Za-zÇĞİÖŞÜçğıöşüâîû]+(?:'[A-Za-zÇĞİÖŞÜçğıöşüâîû]+)?/g)) {
      const lower = word.toLowerCase().replace(/\u0307/g, '');
      const capitalized = /^[A-ZÇĞİÖŞÜ][a-zçğıöşüâîû]/.test(word);
      const insideSentence = /[\p{L}\d,]\s$/u.test(text.slice(0, index));
      if (turkishWords.has(lower) || /'(?:y?[aeıiuü]|[dt][ae]n?|n?[ıiuü]n|y?l[ae])$|[iu]yor/.test(lower)) leaning--;
      else if (englishWords.has(lower) || /'(?:s|t|m|re|ve|ll|d)$/.test(lower)) leaning++;
      else if (/[çğıöşü]|(?:ecek|[ae]r[ae]k|m[ae][kz]|[iu][mn][iu]z|[dt]i[mnk]|d[iu]r|l[iu]k|nin|y[iu])$/.test(lower)) leaning -= capitalized && insideSentence ? 0 : 1;
      else if (/[wqx]|th|sh|ch|ck|gh|ou|oo|ee|ea|ing$/.test(lower)) leaning += capitalized ? 0 : 1;
    }
    return leaning;
  },
  /**
   * İngilizcesi ve Türkçesi aynı dosyada olan altyazıyı ayırır: { english, turkish }. Tek dilli altyazıda null döner.
   * İki dil aynı kaydın satırları ya da ayrı kayıtlar olabilir. Kayıtlar: [{ start, end, lines }]
   */
  splitLanguages(records) {
    const moments = [];
    for (const { start, end, lines } of records) {
      const rows = lines.map(text => ({ text, leaning: this.englishLeaning(text) }));
      const previous = moments[moments.length - 1];
      if (previous && previous.start === start && previous.end === end) previous.rows.push(...rows);
      else moments.push({ start, end, rows });
    }
    const several = moments.filter(({ rows }) => rows.length > 1);
    const opposite = sign => several.filter(({ rows }) => rows[0].leaning * sign > 0 && rows[rows.length - 1].leaning * sign < 0).length;
    const englishFirst = opposite(1) >= opposite(-1);
    const paired = several.length > 0 && Math.max(opposite(1), opposite(-1)) >= several.length * 0.4;

    const leaning = rows => rows.reduce((sum, row) => sum + row.leaning, 0);
    const length = rows => rows.reduce((sum, row) => sum + row.text.length, 0);
    const result = { english: [], turkish: [] };
    for (const { start, end, rows } of moments) {
      let best = null;
      for (let cut = 0; cut <= rows.length; cut++) {
        const parts = [rows.slice(0, cut), rows.slice(cut)];
        const [english, turkish] = englishFirst ? parts : parts.reverse();
        const both = english.length > 0 && turkish.length > 0;
        if (both && !paired) continue;
        // Dili belirsiz satırın yerini sözcükler değil, yazılış belirler: ikinci dil genellikle biten cümlenin
        // ardından büyük harfle başlar ve iki dilin uzunlukları birbirine yakındır.
        const seam = both && (/[.!?…]["'”’)\]]*$/.test(rows[cut - 1].text) ? 1 : 0) + (/^\P{L}*\p{Ll}/u.test(rows[cut].text) ? 0 : 1);
        const layout = both ? 0.5 + seam - Math.abs(length(english) - length(turkish)) / length(rows) : english.length ? 0.5 : 0;
        const score = leaning(english) - leaning(turkish) + layout;
        if (!best || score > best.score) best = { score, english, turkish };
      }
      for (const language of ['english', 'turkish']) {
        if (best[language].length) result[language].push({ start, end, lines: best[language].map(row => row.text) });
      }
    }
    const isLanguage = (part, code) => part.length >= moments.length * 0.25 &&
      this.detectSubtitleLanguage(part.map(({ lines }) => ({ text: lines.join(' ') }))) === code;
    return isLanguage(result.english, 'en') && isLanguage(result.turkish, 'tr') ? result : null;
  },
  detectSubtitleLanguage(cues, fileName = '') {
    let trScore = 0;
    let enScore = 0;
    let otherScore = 0;
    const nameStr = String(fileName || '');
    if (/(?:^|[._\-\s\[\]()])(tr|tur|turkish|turkce|türkçe)(?:[._\-\s\[\]()]|$)/i.test(nameStr)) trScore += 30;
    if (/(?:^|[._\-\s\[\]()])(en|eng|english)(?:[._\-\s\[\]()]|$)/i.test(nameStr)) enScore += 30;
    if (/(?:^|[._\-\s\[\]()])(es|spa|spanish|español|espanol|fr|fre|fra|french|français|francais|de|ger|deu|german|deutsch|pt|por|portuguese|português|portugues|it|ita|italian|italiano|ru|rus|russian|nl|nld|dut|dutch|nederlands|pl|pol|polish|polski|sv|swe|swedish|svenska|no|nor|nob|nno|norwegian|norsk|da|dan|danish|dansk|fi|fin|finnish|suomi|hu|hun|hungarian|magyar|cs|cze|ces|czech|ro|ron|rum|romanian|română|el|ell|gre|greek|ar|ara|arabic|he|heb|hebrew|hi|hin|hindi|ja|jpn|japanese|ko|kor|korean|zh|zho|chi|chinese|id|ind|indonesian|ms|msa|may|malay|vi|vie|vietnamese|th|tha|thai|uk|ukr|ukrainian|hr|hrv|croatian|sr|srp|serbian|bg|bul|bulgarian|sk|slk|slo|slovak|sl|slv|slovenian)(?:[._\-\s\[\]()]|$)/i.test(nameStr)) {
      otherScore += 40;
    }

    const sample = (Array.isArray(cues) ? cues.slice(0, 120) : []).map(c => c.text || '').join(' ');
    const uniqueTrChars = (sample.match(/[ğşıĞŞİ]/g) || []).length;
    const sharedTrChars = (sample.match(/[öüçÖÜÇ]/g) || []).length;
    const trWords = (sample.match(/(?<![A-Za-zÀ-žĞÜŞİÖÇğüşıöç])(bir|için|değil|evet|hayır|çok|yok|biz|siz|şu|nasıl|neden|gibi|daha|kadar|sonra|önce|şimdi|şey|çünkü|belki|sadece|tamam|lütfen|güzel|bugün|burada|orada|bunu|bana|sana|beni|seni|böyle|öyle|oldu|olur|değilim|misin|mısın|musun|müsün)(?![A-Za-zÀ-žĞÜŞİÖÇğüşıöç])/gi) || []).length;

    trScore += uniqueTrChars * 5 + trWords * 3;
    if (uniqueTrChars > 0 || trWords > 0) trScore += sharedTrChars;

    enScore += (sample.match(/(?<![A-Za-zÀ-žĞÜŞİÖÇğüşıöç])(the|and|you|that|have|with|this|what|not|are|for|from|they|will|would|there|about|know|just|don't|can't|i'm|it's)(?![A-Za-zÀ-žĞÜŞİÖÇğüşıöç])/gi) || []).length * 2;

    otherScore += (sample.match(/[\u0400-\u04FF\u0600-\u06FF\u0370-\u03FF\u0590-\u05FF\u0E00-\u0E7F\u0900-\u097F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/g) || []).length * 4;
    otherScore += (sample.match(/[áéíóúàèìòùäëïÿñãõßæøåąćęłńśźżčďěňřšťůžățÁÉÍÓÚÀÈÌÒÙÄËÏÑÃÕÆØÅĄĆĘŁŃŚŹŻČĎĚŇŘŠŤŮŽĂȚ¿¡]/g) || []).length * 3;
    otherScore += (sample.match(/(?<![A-Za-zÀ-žĞÜŞİÖÇğüşıöç])(que|los|las|una|para|como|pero|con|del|está|les|des|dans|avec|vous|nous|pas|une|sont|ich|nicht|sie|und|wir|das|ist|ein|eine|mit|auf|não|uma|você|che|non|sono|della|nel|het|een|van|niet|och|att|det|som|jag|ikke|jeg|nie|jest)(?![A-Za-zÀ-žĞÜŞİÖÇğüşıöç])/gi) || []).length * 2;

    if (trScore >= 4 && trScore > enScore && trScore > otherScore) return 'tr';
    if (enScore >= 4 && enScore > trScore && enScore > otherScore) return 'en';
    return 'unknown';
  },
  pairSubtitleFiles(parsedFiles) {
    if (!Array.isArray(parsedFiles) || !parsedFiles.length) return [];
    const trPool = parsedFiles.filter(p => p.lang === 'tr');
    const nonTrPool = parsedFiles.filter(p => p.lang !== 'tr');
    const enOnly = parsedFiles.filter(p => p.lang === 'en');
    if (!nonTrPool.length) return [];

    if (parsedFiles.length === 2 && trPool.length === 0 && enOnly.length === 1) {
      return [{ en: enOnly[0], tr: parsedFiles.find(p => p !== enOnly[0]) }];
    }
    if (!trPool.length) {
      return nonTrPool.slice(0, this.maxShelfItems).map(en => ({ en, tr: null }));
    }
    if (parsedFiles.length === 2 && nonTrPool.length === 1 && trPool.length === 1) {
      return [{ en: nonTrPool[0], tr: trPool[0] }];
    }

    const extractEpisodeCode = rawName => {
      const s = String(rawName || '').toLowerCase();
      let m = s.match(/(?:^|[^a-z0-9])s(\d{1,2})\s*[._\-\s]?\s*e(\d{1,3})(?:[^a-z0-9]|$)/i);
      if (m) return { season: Number(m[1]), episode: Number(m[2]) };
      m = s.match(/(?:^|[^a-z0-9])(\d{1,2})x(\d{2,3})(?:[^a-z0-9]|$)/i);
      if (m) return { season: Number(m[1]), episode: Number(m[2]) };
      m = s.match(/(?:^|[^a-z0-9])(?:ep(?:isode)?|b[öo]l[üu]m|e)[._\-\s]*(\d{1,3})(?:[^a-z0-9]|$)/i);
      if (m) return { season: null, episode: Number(m[1]) };
      return null;
    };

    const tagStop = new Set([
      'en', 'eng', 'english', 'ingilizce',
      'tr', 'tur', 'turkish', 'turkce', 'türkçe',
      'sdh', 'cc', 'hi', 'forced', 'utf8', 'utf',
      'sub', 'subs', 'subtitle', 'subtitles', 'altyazi', 'altyazı'
    ]);

    const normalizePairStem = rawName => {
      const base = String(rawName || '')
        .replace(/\.(srt|vtt|ass|ssa)$/i, '')
        .toLocaleLowerCase('tr')
        .replace(/[\\/._\-\[\]()]+/g, ' ');
      return base.split(/\s+/).filter(t => t && !tagStop.has(t)).join(' ');
    };

    const sortedEn = nonTrPool.length >= 2
      ? [...nonTrPool].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true, sensitivity: 'base' }))
      : [...nonTrPool];

    const usedTr = new Set();
    const pairs = [];
    for (const en of sortedEn.slice(0, this.maxShelfItems)) {
      const enEp = extractEpisodeCode(en.name);
      const enStem = normalizePairStem(en.name);
      const enTokens = enStem ? enStem.split(' ') : [];
      const enNums = enTokens.filter(t => /^\d+$/.test(t));

      let bestIdx = -1;
      let bestScore = 0;

      for (let i = 0; i < trPool.length; i++) {
        if (usedTr.has(i)) continue;
        const tr = trPool[i];
        const trEp = extractEpisodeCode(tr.name);
        const trStem = normalizePairStem(tr.name);
        const trTokens = trStem ? trStem.split(' ') : [];
        const trNums = trTokens.filter(t => /^\d+$/.test(t));

        let score = 0;
        if (enEp && trEp) {
          if (enEp.episode !== trEp.episode) continue;
          if (enEp.season !== null && trEp.season !== null && enEp.season !== trEp.season) continue;
          score += 100;
          if (enEp.season !== null && trEp.season !== null && enEp.season === trEp.season) score += 20;
        } else if (enEp && !trEp && trNums.length) {
          if (Number(trNums[trNums.length - 1]) !== enEp.episode) continue;
          score += 50;
        } else if (!enEp && trEp && enNums.length) {
          if (Number(enNums[enNums.length - 1]) !== trEp.episode) continue;
          score += 50;
        } else if (enNums.length && trNums.length) {
          if (enNums.join(',') !== trNums.join(',')) continue;
          score += 50;
        }

        if (enStem && enStem === trStem) {
          score += 120;
        } else if (enTokens.length && trTokens.length) {
          const trSet = new Set(trTokens);
          let shared = 0;
          for (const tok of enTokens) {
            if (trSet.has(tok)) shared++;
          }
          if (shared > 0) score += shared * 10;
        }

        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }

      if (bestIdx < 0 && sortedEn.length === 1 && trPool.length > 0 && !usedTr.has(0)) {
        bestIdx = 0;
      }

      if (bestIdx >= 0) {
        usedTr.add(bestIdx);
        pairs.push({ en, tr: trPool[bestIdx] });
      } else {
        pairs.push({ en, tr: null });
      }
    }
    return pairs;
  },
  stripSdh(text) {
    if (!text) return '';
    const cleaned = String(text)
      .replace(/^[♪♫♬\s]+.*$/gm, '')
      .replace(/[♪♫♬]+[^♪♫♬]*[♪♫♬]+/g, ' ')
      .replace(/[♪♫♬]/g, ' ')
      .replace(/\[[^\[\]]{1,80}\]/g, ' ')
      .replace(/\((?:[A-Z0-9\s:'’\-]{2,40}|[^()]{0,40}\b(?:sighs?|laughs?|laughing|gasps?|groans?|grunts?|chuckles?|coughs?|sobs?|sobbing|cries|crying|screams?|screaming|shouts?|shouting|whispers?|whispering|panting|breathing|music|playing|applause|cheering|footsteps?|door|phone|rings?|ringing|buzzes?|buzzing|beeps?|beeping|clicks?|gunshots?|shots?|explosions?|thunder|wind|rain|inaudible|indistinct|speaking|chatter|murmuring|sniffs?|sniffling|clears throat|horns?|sirens?)\b[^()]{0,30})\)/gi, ' ')
      .replace(/^\s*([-–—]\s*)?[A-Z][A-Z0-9 .'-]{1,22}:\s*/g, (_, dash) => dash || '')
      .replace(/\s+/g, ' ')
      .trim();
    return /[A-Za-z0-9À-žĞÜŞİÖÇğüşıöç]/.test(cleaned) ? cleaned : '';
  },
  cleanSpeechText(text) {
    const cleaned = this.stripSdh(text);
    return cleaned || String(text || '').replace(/[♪♫♬]/g, '').replace(/\s+/g, ' ').trim();
  },
  cleanCuesSdh(rawCues, enabled) {
    if (!enabled || !Array.isArray(rawCues) || !rawCues.length) return rawCues;
    const cleaned = [];
    for (let idx = 0; idx < rawCues.length; idx++) {
      const cue = rawCues[idx];
      const text = this.stripSdh(cue.text);
      if (text) cleaned.push({ ...cue, text, rawIndex: Number.isInteger(cue.rawIndex) ? cue.rawIndex : idx });
    }
    return cleaned.length ? cleaned : rawCues;
  },
  estimateTurkishOffset(enCues, trCues) {
    if (!Array.isArray(enCues) || !enCues.length || !Array.isArray(trCues) || !trCues.length) {
      return { offset: 0, matchedCount: 0, totalCount: enCues?.length || 0 };
    }
    const step = Math.max(1, Math.floor(enCues.length / 240));
    const sample = [];
    for (let i = 0; i < enCues.length; i += step) sample.push(enCues[i]);
    const trSorted = [...trCues].sort((a, b) => a.start - b.start);
    const maxEnds = [];
    let maxEnd = -Infinity;
    for (const tr of trSorted) {
      maxEnd = Math.max(maxEnd, tr.end);
      maxEnds.push(maxEnd);
    }
    const lowerBound = threshold => {
      let lo = 0;
      let hi = maxEnds.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (maxEnds[mid] > threshold) hi = mid;
        else lo = mid + 1;
      }
      return lo;
    };
    const scoreOffset = offset => {
      let score = Math.abs(offset) < 0.01 ? 0.001 : 0;
      for (const en of sample) {
        const enDur = Math.max(0.2, en.end - en.start);
        const enMid = (en.start + en.end) / 2;
        const first = lowerBound(en.start - offset - 0.9);
        let bestCueScore = 0;
        for (let i = first; i < trSorted.length; i++) {
          const tr = trSorted[i];
          const trStart = tr.start + offset;
          const trEnd = tr.end + offset;
          if (trStart > en.end + 0.9) break;
          if (trEnd < en.start - 0.9) continue;
          const overlap = Math.max(0, Math.min(en.end, trEnd) - Math.max(en.start, trStart));
          const trDur = Math.max(0.2, trEnd - trStart);
          const ovRatio = overlap / Math.max(0.2, Math.min(enDur, trDur));
          const midBonus = Math.max(0, 1 - Math.abs(enMid - (trStart + trEnd) / 2) / 0.9) * 0.35;
          const total = ovRatio + midBonus;
          if (total > bestCueScore) bestCueScore = total;
        }
        score += bestCueScore;
      }
      return score;
    };

    const coarse = [];
    for (let tenths = -150; tenths <= 150; tenths += 5) {
      const offset = tenths / 10;
      coarse.push({ offset, score: scoreOffset(offset) });
    }
    coarse.sort((a, b) => b.score - a.score);
    let bestOffset = coarse[0]?.offset ?? 0;
    let bestScore = coarse[0]?.score ?? -1;
    for (const peak of coarse.slice(0, 3)) {
      const center = Math.round(peak.offset * 10);
      for (let d = -5; d <= 5; d++) {
        const candidate = (center + d) / 10;
        if (candidate < -15 || candidate > 15) continue;
        const s = scoreOffset(candidate);
        if (s > bestScore) {
          bestScore = s;
          bestOffset = candidate;
        }
      }
    }
    bestOffset = Number(bestOffset.toFixed(1));
    if (Object.is(bestOffset, -0)) bestOffset = 0;
    const matchedCount = this.matchTurkishCues(enCues, trCues, bestOffset).filter(Boolean).length;
    return { offset: bestOffset, matchedCount, totalCount: enCues.length };
  },
  tokenizeScrambleSentence(sentence) {
    if (!sentence || typeof sentence !== 'string') return null;
    const cleaned = this.cleanSpeechText(sentence);
    const wordsOf = s => String(s || '').match(TOKEN_PATTERN) || [];
    let chosen = cleaned;
    let tokens = wordsOf(cleaned);
    if (tokens.length > 18) {
      const parts = cleaned.split(/(?<=[.!?])\s+/).map(p => p.trim()).filter(Boolean);
      const fit = parts.find(part => {
        const w = wordsOf(part);
        return w.length >= 3 && w.length <= 18;
      });
      if (!fit) return null;
      chosen = fit;
      tokens = wordsOf(fit);
    }
    if (tokens.length < 3 || tokens.length > 18) return null;
    return { cleanSentence: chosen, tokens };
  },
  buildScrambleItem(sentence, meta = {}, randomFn = Math.random) {
    const parsed = this.tokenizeScrambleSentence(sentence);
    if (!parsed) return null;
    const norm = this.plainWord;
    const items = parsed.tokens.map((word, id) => ({ id, word, norm: norm(word) }));
    const originalSeq = items.map(x => x.norm).join(' ');
    const shuffled = [...items];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(randomFn() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    if (shuffled.map(x => x.norm).join(' ') === originalSeq) {
      const swapIdx = shuffled.findIndex(x => x.norm !== shuffled[0].norm);
      if (swapIdx < 0) return null;
      [shuffled[0], shuffled[swapIdx]] = [shuffled[swapIdx], shuffled[0]];
    }
    return {
      ...meta,
      sentence: parsed.cleanSentence,
      tokens: parsed.tokens,
      shuffled
    };
  },
  buildScrambleDeck({ source = 'scene', cues = [], currentIndex = 0, turkishMatches = null, translations = null, scopedVocab = [], fileName = '', titleOf = name => name, syntheticTime = false, preferredCueIndex = null, randomFn = Math.random } = {}) {
    const seen = new Set();
    const deck = [];
    if (source === 'scene' && Array.isArray(cues) && cues.length) {
      const total = cues.length;
      const startAt = Number.isInteger(preferredCueIndex) && preferredCueIndex >= 0 && preferredCueIndex < total
        ? preferredCueIndex
        : Math.max(0, Math.min(Number.isInteger(currentIndex) ? currentIndex : 0, total - 1));
      const priority = [];
      const regular = [];
      for (let offset = 0; offset < total; offset++) {
        const idx = (startAt + offset) % total;
        const cue = cues[idx];
        if (!cue?.text) continue;
        if (idx === preferredCueIndex) {
          priority.unshift(idx);
        } else if ((Array.isArray(cue.grammar) && cue.grammar.length) || (Array.isArray(cue.idioms) && cue.idioms.length)) {
          priority.push(idx);
        } else {
          regular.push(idx);
        }
      }
      for (const idx of [...priority, ...regular]) {
        if (deck.length >= 20) break;
        const cue = cues[idx];
        const trHint = turkishMatches?.[idx] || translations?.get?.(cue.text)?.text || '';
        const patternBadge = cue.grammar?.[0]
          ? `Dilbilgisi: ${cue.grammar[0].title || cue.grammar[0].canonical}`
          : (cue.idioms?.[0] ? `Kalıp: ${cue.idioms[0].canonical}` : '');
        const item = this.buildScrambleItem(cue.text, {
          cueIndex: idx,
          start: cue.start,
          fromScene: true,
          trHint,
          patternBadge,
          sourceLabel: `${titleOf(fileName) || 'Sahne'}${syntheticTime ? `, #${idx + 1}` : ''}`
        }, randomFn);
        if (!item) continue;
        const key = item.sentence.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        deck.push(item);
      }
      return deck;
    }

    const orderedVocab = Array.isArray(scopedVocab)
      ? [...scopedVocab.filter(e => this.isDue(e)), ...scopedVocab.filter(e => !this.isDue(e))]
      : [];
    for (const entry of orderedVocab) {
      if (deck.length >= 20) break;
      if (!entry?.sentence) continue;
      const item = this.buildScrambleItem(entry.sentence, {
        entry,
        start: entry.start,
        fromScene: false,
        trHint: `${entry.term} = ${entry.meaning}`,
        patternBadge: entry.term || '',
        sourceLabel: titleOf(entry.fileName || '')
      }, randomFn);
      if (!item) continue;
      const key = item.sentence.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      deck.push(item);
    }
    return deck;
  },
  checkScrambleAnswer(expectedTokens, placedWords) {
    const expected = Array.isArray(expectedTokens) ? expectedTokens : [];
    const placed = Array.isArray(placedWords) ? placedWords : [];
    const norm = this.plainWord;
    let correctCount = 0;
    const slots = expected.map((exp, idx) => {
      const got = String(placed[idx] || '');
      const ok = Boolean(got) && norm(got) === norm(exp);
      if (ok) correctCount++;
      return { expected: exp, placed: got, ok };
    });
    return {
      exact: expected.length > 0 && placed.length === expected.length && correctCount === expected.length,
      correctCount,
      total: expected.length,
      slots
    };
  },
  async encodeSharedScene({ title = '', enCues = [], trMatches = null, currentIndex = 0, youtubeVideoId = '', syntheticTime = false } = {}) {
    if (!Array.isArray(enCues) || !enCues.length || typeof globalThis.CompressionStream !== 'function') return null;
    const clipped = enCues.length > 40;
    let from = 0;
    let to = enCues.length;
    if (clipped) {
      const safeCur = Math.max(0, Math.min(Number.isInteger(currentIndex) ? currentIndex : 0, enCues.length - 1));
      from = Math.max(0, Math.min(enCues.length - 15, safeCur - 7));
      to = Math.min(enCues.length, from + 15);
    }
    const slice = enCues.slice(from, to);
    const baseTitle = String(title || 'Paylaşılan sahne').trim().slice(0, 140) || 'Paylaşılan sahne';
    const clipTitle = clipped && !baseTitle.includes('(Kesit)') ? `${baseTitle} (Kesit)` : baseTitle;
    const ytId = syntheticTime ? '' : this.sanitizeYouTubeId(youtubeVideoId);
    const payload = {
      v: 1,
      t: clipTitle.slice(0, 160),
      s: syntheticTime ? 1 : 0,
      ...(ytId ? { y: ytId } : {}),
      c: slice.map((cue, idx) => {
        const start = Number((Number(cue.start) || 0).toFixed(2));
        const end = Number(Math.max(start + 0.25, Number(cue.end) || start + 2.5).toFixed(2));
        const en = String(cue.text || '').replace(/\s+/g, ' ').trim().slice(0, 500);
        const tr = String(trMatches?.[from + idx] || '').replace(/\s+/g, ' ').trim().slice(0, 500);
        return tr ? [start, end, en, tr] : [start, end, en];
      })
    };

    const rawBytes = new TextEncoder().encode(JSON.stringify(payload));
    const cs = new globalThis.CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    writer.write(rawBytes);
    writer.close();
    const reader = cs.readable.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.byteLength;
    }
    const compressed = new Uint8Array(total);
    let offset = 0;
    for (const ch of chunks) { compressed.set(ch, offset); offset += ch.byteLength; }

    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    let token = '';
    for (let i = 0; i < compressed.length; i += 3) {
      const b0 = compressed[i];
      const has1 = i + 1 < compressed.length;
      const has2 = i + 2 < compressed.length;
      const b1 = has1 ? compressed[i + 1] : 0;
      const b2 = has2 ? compressed[i + 2] : 0;
      token += alphabet[b0 >> 2];
      token += alphabet[((b0 & 3) << 4) | (b1 >> 4)];
      if (has1) token += alphabet[((b1 & 15) << 2) | (b2 >> 6)];
      if (has2) token += alphabet[b2 & 63];
    }
    return { token, cueCount: slice.length, clipped };
  },
  async decodeSharedScene(token) {
    if (typeof token !== 'string' || !token || token.length > 16384 || !/^[A-Za-z0-9_-]+$/.test(token)) return null;
    if (typeof globalThis.DecompressionStream !== 'function') return null;
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const lookup = new Int16Array(128).fill(-1);
    for (let i = 0; i < alphabet.length; i++) lookup[alphabet.charCodeAt(i)] = i;
    const outLen = Math.floor((token.length * 3) / 4);
    const bytes = new Uint8Array(outLen);
    let pos = 0;
    for (let i = 0; i < token.length; i += 4) {
      const c0 = lookup[token.charCodeAt(i)];
      const c1 = i + 1 < token.length ? lookup[token.charCodeAt(i + 1)] : -1;
      const c2 = i + 2 < token.length ? lookup[token.charCodeAt(i + 2)] : -1;
      const c3 = i + 3 < token.length ? lookup[token.charCodeAt(i + 3)] : -1;
      if (c0 < 0 || c1 < 0) return null;
      bytes[pos++] = (c0 << 2) | (c1 >> 4);
      if (c2 >= 0 && pos < outLen) bytes[pos++] = ((c1 & 15) << 4) | (c2 >> 2);
      if (c3 >= 0 && pos < outLen) bytes[pos++] = ((c2 & 3) << 6) | c3;
    }

    try {
      const ds = new globalThis.DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      writer.write(bytes).catch(() => {});
      writer.close().catch(() => {});
      const reader = ds.readable.getReader();
      const chunks = [];
      let total = 0;
      const MAX_DECOMPRESSED = 65536;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_DECOMPRESSED) {
          await reader.cancel().catch(() => {});
          return null;
        }
        chunks.push(value);
      }
      const combined = new Uint8Array(total);
      let off = 0;
      for (const ch of chunks) { combined.set(ch, off); off += ch.byteLength; }
      const parsed = JSON.parse(new TextDecoder().decode(combined));
      if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.c) || parsed.c.length < 1 || parsed.c.length > 60) return null;
      const enCues = [];
      const trCues = [];
      const translations = [];
      let hasAnyTr = false;
      for (const row of parsed.c) {
        if (!Array.isArray(row) || row.length < 3) return null;
        const start = Number(row[0]);
        const end = Number(row[1]);
        const text = typeof row[2] === 'string' ? row[2].replace(/\s+/g, ' ').trim() : '';
        if (!text || text.length > 500 || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end > this.limits.maxTime) return null;
        enCues.push({ start, end, text });
        if (typeof row[3] === 'string' && row[3].trim()) {
          hasAnyTr = true;
          const trText = row[3].replace(/\s+/g, ' ').trim().slice(0, 500);
          trCues.push({ start, end, text: trText });
          translations.push([text, trText]);
        }
      }
      if (!this.validCues(enCues)) return null;
      const hasAllTr = hasAnyTr && trCues.length === enCues.length;
      const validTr = hasAllTr && this.validCues(trCues) ? trCues : null;
      const partialTranslations = validTr ? [] : translations;
      const title = typeof parsed.t === 'string' && parsed.t.trim() ? parsed.t.replace(/\s+/g, ' ').trim().slice(0, 160) : 'Paylaşılan Sahne';
      const syntheticTime = Boolean(parsed.s);
      const youtubeVideoId = syntheticTime ? '' : this.sanitizeYouTubeId(parsed.y);
      return { title, enCues, trCues: validTr, translations: partialTranslations, syntheticTime, youtubeVideoId };
    } catch {
      return null;
    }
  },
  localDayKey(now = Date.now()) {
    const d = new Date(Number.isFinite(now) ? now : Date.now());
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  },
  sanitizeDailyStatsObject(parsed, now = Date.now()) {
    const today = this.localDayKey(now);
    const yesterday = this.localDayKey(now - 86400000);
    const base = { date: today, reviewedToday: 0, goal: 10, streak: 0, lastActiveDate: '', history: [] };
    if (!parsed || typeof parsed !== 'object') return base;
    const goal = Number.isInteger(parsed.goal) && parsed.goal >= 3 && parsed.goal <= 100 ? parsed.goal : 10;
    const lastActiveDate = typeof parsed.lastActiveDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.lastActiveDate)
      ? parsed.lastActiveDate
      : '';
    const rawStreak = Number.isInteger(parsed.streak) && parsed.streak >= 0 && parsed.streak <= 10000 ? parsed.streak : 0;
    const streak = (lastActiveDate === today || lastActiveDate === yesterday) ? rawStreak : 0;
    const rawReviewed = Number.isInteger(parsed.reviewedToday) && parsed.reviewedToday >= 0 && parsed.reviewedToday <= 10000
      ? parsed.reviewedToday
      : 0;
    const reviewedToday = parsed.date === today ? rawReviewed : 0;
    const historySet = new Set();
    for (const d of Array.isArray(parsed.history) ? parsed.history : []) {
      if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) historySet.add(d);
    }
    if (lastActiveDate) historySet.add(lastActiveDate);
    if (reviewedToday > 0) historySet.add(today);
    const history = [...historySet].sort().slice(-14);
    return { date: today, reviewedToday, goal, streak, lastActiveDate, history };
  },
  readDailyStats(storage, now = Date.now()) {
    const base = this.sanitizeDailyStatsObject(null, now);
    if (!storage || typeof storage.getItem !== 'function') return base;
    try {
      const raw = storage.getItem(this.dailyStatsKey);
      if (!raw) return base;
      return this.sanitizeDailyStatsObject(JSON.parse(raw), now);
    } catch {
      return base;
    }
  },
  recordDailyReview(storage, count = 1, now = Date.now()) {
    const today = this.localDayKey(now);
    const yesterday = this.localDayKey(now - 86400000);
    const stats = this.readDailyStats(storage, now);
    const delta = Math.max(1, Math.min(50, Math.floor(Number(count) || 1)));
    stats.reviewedToday = Math.min(10000, stats.reviewedToday + delta);
    if (stats.lastActiveDate !== today) {
      stats.streak = stats.lastActiveDate === yesterday ? stats.streak + 1 : 1;
      stats.lastActiveDate = today;
    }
    stats.date = today;
    const historySet = new Set(Array.isArray(stats.history) ? stats.history : []);
    historySet.add(today);
    stats.history = [...historySet].sort().slice(-14);
    try {
      storage?.setItem?.(this.dailyStatsKey, JSON.stringify(stats));
    } catch { /* Ignore storage quota errors */ }
    return stats;
  },
  setDailyGoal(storage, newGoal, now = Date.now()) {
    const parsed = Math.floor(Number(newGoal));
    const goal = Number.isFinite(parsed) ? Math.max(3, Math.min(100, parsed)) : 10;
    const stats = this.readDailyStats(storage, now);
    stats.goal = goal;
    try {
      storage?.setItem?.(this.dailyStatsKey, JSON.stringify(stats));
    } catch { /* Ignore storage quota errors */ }
    return stats;
  },
  /** İki cihazın kaydını birleştirir. Aynı yedek yeniden yüklenince katlanmasın diye toplamaz, büyük olanı alır. */
  mergeDailyStats(own, incoming, now = Date.now()) {
    const a = this.sanitizeDailyStatsObject(own, now);
    const b = this.sanitizeDailyStatsObject(incoming, now);
    const [newer, older] = a.lastActiveDate >= b.lastActiveDate ? [a, b] : [b, a];
    // Farklı günlerde biten iki canlı seri ancak dün ve bugün olabilir: dün biten 10 gün + bugün = 11 gün.
    const carried = older.streak && newer.lastActiveDate !== older.lastActiveDate ? older.streak + 1 : older.streak;
    const defaultGoal = this.sanitizeDailyStatsObject(null, now).goal;
    return {
      date: a.date,
      reviewedToday: Math.max(a.reviewedToday, b.reviewedToday),
      goal: a.goal === defaultGoal ? b.goal : a.goal,
      streak: Math.max(newer.streak, carried),
      lastActiveDate: newer.lastActiveDate,
      history: [...new Set([...a.history, ...b.history])].sort().slice(-14)
    };
  },
  isWeakWord(entry) {
    return Boolean(entry && typeof entry.ease === 'number' && entry.ease < 2.4);
  },
  summarizeLearningProgress(entries, stats = null, now = Date.now()) {
    const valid = (Array.isArray(entries) ? entries : []).filter(e => e && typeof e.term === 'string' && e.term.trim());
    let learned = 0;
    let learning = 0;
    const weakEntries = [];
    for (const e of valid) {
      const reps = Number(e.reps) || 0;
      const interval = Number(e.interval) || 0;
      if (interval >= 7 || reps >= 3) learned++;
      else if (reps >= 1) learning++;
      if (this.isWeakWord(e)) weakEntries.push(e);
    }
    const total = valid.length;
    const newCount = Math.max(0, total - learned - learning);
    const historySet = new Set(Array.isArray(stats?.history) ? stats.history : []);
    if (stats?.lastActiveDate) historySet.add(stats.lastActiveDate);
    const dayLabels = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
    const last7Days = [];
    let activeDays7 = 0;
    for (let i = 6; i >= 0; i--) {
      const ts = now - i * 86400000;
      const key = this.localDayKey(ts);
      const isToday = i === 0;
      const active = historySet.has(key) || (isToday && (stats?.reviewedToday || 0) > 0);
      if (active) activeDays7++;
      last7Days.push({ date: key, label: dayLabels[new Date(ts).getDay()], active, isToday });
    }
    return { total, learned, learning, newCount, weakEntries, weakCount: weakEntries.length, last7Days, activeDays7 };
  },
  buildDailyWorkout(entries, randomFn = Math.random, maxItems = 10) {
    if (!Array.isArray(entries) || !entries.length) return [];
    const cap = Math.max(1, Math.min(30, Math.floor(Number(maxItems) || 10)));
    const valid = entries.filter(e => e && typeof e.term === 'string' && e.term.trim() && typeof e.meaning === 'string' && e.meaning.trim());
    if (!valid.length) return [];
    const ordered = [
      ...valid.filter(e => this.isDue(e)),
      ...valid.filter(e => !this.isDue(e)).sort((a, b) => (a.reps || 0) - (b.reps || 0))
    ].slice(0, cap);

    const quizDeck = this.buildQuizDeck(ordered, valid, randomFn);
    const quizByKey = new Map();
    for (const q of quizDeck) {
      quizByKey.set(`${q.entry.term.toLowerCase()}::${q.entry.sentence || ''}`, q);
    }

    return ordered.map((entry, idx) => {
      const key = `${entry.term.toLowerCase()}::${entry.sentence || ''}`;
      const quizItem = quizByKey.get(key) || null;
      const cloze = entry.sentence ? this.buildClozeSentence(entry.term, entry.sentence) : null;
      const canCloze = Boolean(cloze && entry.term.trim().split(/\s+/).length <= 3);
      const canQuiz = Boolean(quizItem && Array.isArray(quizItem.options) && quizItem.options.length >= 2);
      let mode = 'card';
      if (idx % 3 === 1 && canCloze) mode = 'cloze';
      else if (idx % 3 === 2) mode = 'card';
      else if (canQuiz) mode = 'quiz';
      else if (canCloze) mode = 'cloze';
      return { entry, mode, quizItem, cloze };
    });
  },
  buildEpisodePrepDeck(analysis, englishCues = [], knownWordsSet = null, maxItems = 8, randomFn = Math.random) {
    if (!analysis || !Array.isArray(englishCues) || !englishCues.length) return [];
    const cap = Math.max(1, Math.min(16, Math.floor(Number(maxItems) || 8)));
    const known = knownWordsSet instanceof Set ? knownWordsSet : new Set(Array.isArray(knownWordsSet) ? knownWordsSet : []);

    const expressions = (Array.isArray(analysis.expressions) ? analysis.expressions : [])
      .filter(exp => exp && exp.phrase && exp.meaning && !known.has(String(exp.phrase).toLowerCase()))
      .map(exp => {
        const cue = englishCues[exp.firstIndex] || englishCues[0];
        return {
          term: String(exp.phrase).trim(),
          meaning: String(exp.meaning).trim(),
          sentence: cue?.text || '',
          start: Number.isFinite(cue?.start) ? cue.start : 0,
          category: exp.category || 'expression',
          level: ''
        };
      });

    const advanced = (Array.isArray(analysis.advancedWords) ? analysis.advancedWords : [])
      .filter(item => item && item.word && item.meaning && !known.has(String(item.word).toLowerCase()))
      .map(item => {
        const cue = englishCues[item.firstIndex] || englishCues[0];
        return {
          term: String(item.word).trim(),
          meaning: String(item.meaning).trim(),
          sentence: cue?.text || '',
          start: Number.isFinite(cue?.start) ? cue.start : 0,
          category: 'dict',
          level: item.level || ''
        };
      });

    const picked = [];
    const seenTerms = new Set();
    const pushUnique = candidate => {
      if (!candidate || picked.length >= cap) return;
      const key = candidate.term.toLowerCase();
      if (seenTerms.has(key)) return;
      seenTerms.add(key);
      picked.push(candidate);
    };

    const maxLen = Math.max(expressions.length, advanced.length);
    for (let i = 0; i < maxLen && picked.length < cap; i++) {
      if (i < expressions.length) pushUnique(expressions[i]);
      if (i < advanced.length) pushUnique(advanced[i]);
    }
    if (!picked.length) return [];

    const allPool = [...expressions, ...advanced];
    return this.buildQuizDeck(picked, allPool, randomFn);
  },
  formatSubtitleTimestamp(seconds, sep = ',') {
    const safe = Math.max(0, Number(seconds) || 0);
    const totalMs = Math.round(safe * 1000);
    const hh = String(Math.floor(totalMs / 3600000)).padStart(2, '0');
    const mm = String(Math.floor((totalMs % 3600000) / 60000)).padStart(2, '0');
    const ss = String(Math.floor((totalMs % 60000) / 1000)).padStart(2, '0');
    const ms = String(totalMs % 1000).padStart(3, '0');
    return `${hh}:${mm}:${ss}${sep}${ms}`;
  },
  exportSubtitleSrt(cues, trMatches = null) {
    if (!Array.isArray(cues) || !cues.length) return '';
    return cues.map((cue, idx) => {
      const start = this.formatSubtitleTimestamp(cue.start, ',');
      const end = this.formatSubtitleTimestamp(Math.max(Number(cue.end) || 0, (Number(cue.start) || 0) + 0.2), ',');
      const en = String(cue.text || '').replace(/\r?\n/g, '\n').trim();
      const tr = Array.isArray(trMatches) && trMatches[idx] ? String(trMatches[idx]).trim() : '';
      const body = tr ? `${en}\n${tr}` : en;
      return `${idx + 1}\n${start} --> ${end}\n${body}`;
    }).join('\n\n') + '\n';
  },
  exportSubtitleVtt(cues, trMatches = null) {
    if (!Array.isArray(cues) || !cues.length) return '';
    const blocks = cues.map((cue, idx) => {
      const start = this.formatSubtitleTimestamp(cue.start, '.');
      const end = this.formatSubtitleTimestamp(Math.max(Number(cue.end) || 0, (Number(cue.start) || 0) + 0.2), '.');
      const en = String(cue.text || '').replace(/\r?\n/g, '\n').trim();
      const tr = Array.isArray(trMatches) && trMatches[idx] ? String(trMatches[idx]).trim() : '';
      const body = tr ? `${en}\n${tr}` : en;
      return `${start} --> ${end}\n${body}`;
    }).join('\n\n');
    return `WEBVTT\n\n${blocks}\n`;
  },
  exportVocabularyTsv(entries) {
    if (!Array.isArray(entries) || !entries.length) return '';
    const clean = value => String(value ?? '').replace(/[\t\r\n]+/g, ' ').trim();
    return entries.map(entry => {
      const source = `${clean(entry.fileName)}${Number.isFinite(entry.start) ? ` (${Math.floor(entry.start / 60)}:${String(Math.floor(entry.start % 60)).padStart(2, '0')})` : ''}`;
      const note = clean(entry.note);
      const meaning = note ? `${clean(entry.meaning)} [Not: ${note}]` : clean(entry.meaning);
      return [clean(entry.term), meaning, clean(entry.sentence), source].join('\t');
    }).join('\n');
  }
};
