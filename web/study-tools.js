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

const CONTEXT_RULES = (() => {
  // Kurallarda yinelenen parçalar: belirteçler ve sıradan sıfatlar, araya giren tek sözcük, "be" biçimleri, nesne zamirleri, cümlecik sonu
  const DET = "(?:(?:the|a|an|my|your|his|her|our|their|its|this|that|these|those|some|any|no|another|all|every|each|one|two|three|four|five|six|ten|few|more|own|whole|entire|little|big|old|new|good|bad|great|nice|damn|goddamn|fucking|bloody|stupid|same|other|first|last|next|of) )*";
  const ANY = "(?:(?!(?:to|from|into|in|on|at|of|for|with|by|off|out|up|down|over|through|around|away|and|or|but|like|as|than|if|when|because|me|you|him|her|us|them|it|that|is|are|was|were|not)\\b)[a-z'-]+ )?";
  const BE = "(?:is|are|was|were|am|be|been|being|isn't|aren't|wasn't|weren't|ain't|[a-z]+'(?:s|re|m))";
  const OBJ = '(?:me|you|him|her|us|them|it)';
  const END = "(?=\\s*(?:[^\\w\\s'-]|$)|\\s+-|--)";
  const NUM = "(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|\\d[\\d.,]*)";
  // "have" ile kurulan geçmiş zaman: araya giren zarflar ve fiilin üçüncü hâli ("xxx" örtülmüş "had")
  const ADV = "(?:(?:not|never|ever|always|just|already|only|also|all|both|really|recently|finally|since|still|even|long|clearly|obviously|probably|officially|completely|once|barely|hardly|nearly|almost|actually|totally|simply|certainly) )*";
  const V3 = "(?:been|done|gone|gotten|had|xxx|seen|known|made|taken|given|come|become|said|told|heard|found|lost|left|kept|met|paid|sent|brought|bought|thought|caught|taught|felt|held|put|set|let|cut|hit|hurt|shot|read|run|won|written|spoken|broken|stolen|chosen|driven|eaten|fallen|forgotten|hidden|ridden|risen|thrown|grown|flown|drawn|shown|worn|torn|sworn|begun|drunk|sung|sunk|built|spent|slept|dealt|meant|led|fed|fled|stood|understood|sat|lain|laid|beaten|bitten|proven|(?!(?:need|seed|feed|speed|weed|deed|indeed|bleed|breed|hundred|naked|wicked|sacred|limited|unlimited|mixed|advanced|wounded|armed|tired|colou?red|crooked|gifted|talented|rugged|blessed|bored)\\b)[a-z]{2,}ed)";
  const VERB = "(?:accept|act|admit|agree|answer|apologize|arrest|ask|attack|be|beat|become|beg|begin|believe|blame|blow|break|bring|build|burn|bury|buy|call|cancel|care|carry|catch|cause|celebrate|change|check|choose|clean|clear|climb|close|come|convince|cook|cost|count|cover|cry|cut|deal|decide|defend|deliver|destroy|die|dig|discuss|do|drink|drive|drop|eat|end|enjoy|escape|explain|explode|face|fail|fall|feel|fight|figure|fill|find|finish|fire|fix|fly|follow|forget|forgive|freeze|get|give|go|grab|graduate|grow|hand|handle|hang|happen|hate|have|hear|help|hide|hire|hit|hold|hope|hug|hurt|ignore|introduce|invite|join|jump|keep|kick|kill|kiss|knock|know|land|laugh|lead|learn|leave|let|lie|like|listen|live|lock|look|lose|love|make|marry|matter|meet|miss|move|need|offer|open|order|pack|pass|pay|pick|play|post|prepare|pretend|protect|prove|pull|punch|punish|push|put|quit|rain|reach|read|record|regret|release|remember|rent|replace|report|rescue|rest|return|ride|risk|rob|ruin|run|save|say|scare|scream|search|see|sell|send|serve|set|settle|shoot|show|shut|sign|sing|sit|skip|slow|snow|solve|speak|spend|split|stand|start|stay|steal|stick|stop|study|sue|suffer|surprise|survive|swim|take|talk|teach|tear|tell|testify|thank|think|throw|tie|touch|train|treat|trust|try|turn|understand|use|visit|vote|wait|wake|walk|want|warn|wash|watch|wear|win|wish|wonder|worry|write)";
  const FEEL = "love|like|want|need|know|think|believe|care|have|hope|remember|understand|miss|feel|trust|appreciate|apologize|wish|look|mean|see|hate|agree|enjoy";
  const DEVICE = "(?:tv|television|lights?|radio|heat|heating|heater|oven|stove|cameras?|mics?|microphones?|engine|power|alarm|music|computer|screen|tape|recorder|sirens?|headlights|fan|faucet|tap|shower|gas|water|speaker)";
  // Birkaç sözcüğün paylaştığı kalıplar
  const AT_ALL = "\\bat all\\b(?! (?:times|costs?|hours|levels|angles|points|places|schools|ages|of|the|these|those|them|its|that(?! (?:i|you|he|she|we|they|might|could|can|would|will|is|was)\\b)|three|four|five|six|seven|eight|nine|ten|my|your|his|her|our|their|kinds|sorts|types|sides|ends|other)\\b)";
  const AT_FIRST = "\\bat first\\b(?! (?:light|sight|glance|base|hand)\\b)";
  const AT_LAST = "\\bat (?:long )?last\\b(?! (?:night|week|count|year|month|call|minute)\\b)";
  const ALL_OVER = "\\ball over (?:the|my|your|his|her|our|their|town|this|that|me|you|him|it|us|them|europe|america)\\b";
  const rule = (parts, ...values) => new RegExp(String.raw(parts, ...values), 'i');
  return {
    // Altyazıda "'cause" çoğu kez kesmesiz yazılır: "Cause I said so."
    cause: [[/(?<!\b(?:to|can|could|will|would|may|might|must|should|not|the|an?|this|that|good|great|root|probable|no|any|every|my|your|his|her|our|their|common|just|they|you|we|i|also|only|even|ever|never|always)\s)(?<!n't\s)\bcause (?:i|you|he|she|it|we|they|there|nobody|everybody|everyone|somebody|someone|if|when)\b/i, 'çünkü']],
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
      [/(?<!\b(?:not|never|[a-z]+n't) )(?:\b(?:i|you|he|she|we|they|really|actually|always)) (?:really |do )?mean(?:t|s)? (?:it|every word)(?: this time)?(?=\s*(?:[^\w\s'-]|$))/i, 'ciddi olmak / içtenlikle söylemek'],
      [/\bmeant (?:to be|for (?:me|you|him|her|us|them|each other|this|that|bigger|greater|something))\b/i, 'olması gereken, kaderinde olan'],
      [/\b(?:didn't|did not|don't|doesn't|never|not|i|you|he|she|we|they|been|really|always|what (?:i|you)) (?:even |really |actually |ever |just )?mean(?:t|ing)? to\b/i, 'istemek / niyet etmek'],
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

    // Kurallar tek anlamı kesin belli eden komşu sözcükleri arar; eşleşme yoksa sözlük satırı bütün anlamları gösterir.
    run: [
      [rule`\br(?:un|uns|an|unning) (?:late|behind)\b`, 'gecikmek / geç kalmak'], [rule`\br(?:un|uns|an|unning) (?:low|short|dry)\b`, 'azalmak / tükenmek'], [rule`\br(?:un|uns|an|unning) a (?:[a-z]+ )?(?:fever|temperature)\b`, 'ateşi olmak'],
      [rule`\br(?:un|uns|an|unning) ${DET}(?:red lights?|lights?|stop ?signs?)\b`, 'durmadan geçmek (kırmızı ışıkta)'],
      [rule`\br(?:un|uns|an|unning) for ${DET}(?:president|mayor|governor|senate|senator|congress|sheriff|office|re-?election|parliament|council)\b`, 'aday olmak'],
      [rule`\b(?:nose|tap|faucet|mascara|makeup|blood|tears)(?:'s)? (?:${BE} )?(?:still )?(?:runs|running|ran)\b|\brunning (?:nose|water)\b`, 'akmak'],
      [rule`\b(?:engine|motor|car|machine|generator|computer|system|meter)(?:'s)? (?:${BE} )?(?:still |not |already )?(?:runs|running)\b|\bup and running\b|\bruns on (?:gas|batteries|electricity|diesel|steam)\b`, 'çalışmak (makine)'],
      [rule`\br(?:un|uns|an|unning) ${DET}${ANY}(?:tests?|checks?|scans?|diagnostics?|errands?|experiments?|simulations?)\b`, 'yapmak (test, iş)'],
      [rule`\br(?:un|uns|an|unning) ${DET}${ANY}(?:business|company|shop|store|show|operation|place|restaurant|bar|club|hotel|gang|city|town|country|world|department|hospital|school|agency|firm|organization|team|program|lab|bank|factory|farm|household|camp|studio|ranch|diner|gallery|clinic|unit|newspaper|magazine|things)\b`, 'yönetmek / işletmek'],
      [rule`\bon the run\b`, 'kaçak / firarda'],
      [rule`\br(?:un|uns|an|unning) (?:from|and hide|for (?:it|(?:my|your|his|her|our|their) li(?:fe|ves)))\b`, 'kaçmak'],
      [rule`\br(?:un|uns|an|unning) ${DET}${ANY}(?:miles?|marathons?|laps?|kilomet(?:er|re)s?|meters?|blocks)\b|\b(?:go|goes|went|going|gone) (?:for a )?run(?:ning)?${END}|\br(?:un|uns|an|unning) (?:fast|faster|as fast)\b`, 'koşmak']
    ],
    fair: [
      [rule`\b(?:county|state|book|job|science|craft|world'?s|street|art|trade|career|church|village) fair\b|\b(?:at|to) the fair${END}`, 'fuar / panayır'],
      [rule`\bfair[- ](?:hair|haired|skin|skinned|complexion)`, 'açık renk'], [rule`\ba fair (?:amount|number|bit|distance|few)\b`, 'epey'],
      [rule`\b(?:${BE}|play|plays|played|playing|only|seems?|sounds?|not|perfectly|hardly) fair\b|\bfair (?:enough|fight|trial|game|play|share|price|deal|warning|question|chance|trade|shot|and square)\b`, 'adil / makul']
    ],
    mind: [
      [rule`\bmind (?:the (?:gap|step|door|stairs)|your (?:head|step|tongue|manners|language))\b`, 'dikkat etmek'],
      [rule`\b(?:do|does|did|would|don't|doesn't|didn't|wouldn't|won't|will|if|never|nobody|i|you|they|he|she|we|anyone)(?: (?:you|he|she|they|we|i|anybody|anyone|not|really|even|ever))? mind\b(?! (?:was|is|has|went|games?)\b)`, 'aldırmak / sorun etmek'],
      [rule`\b(?:my|your|his|her|our|their|the|a|human|own|right|of|in|on|brilliant|open|criminal|dirty|young|great|sick|twisted|[a-z]+'s) minds?\b(?! if\b)|\bmind (?:games?|control|reader|reading)\b`, 'akıl / zihin']
    ],
    missing: [
      [rule`\bwhat (?:am|are|is|were|was) (?:i|we|you|he|she|they) missing\b|\bwhat (?:i'm|you're|we're|he's|she's|they're|(?:you|we|they) are|(?:he|she) is) missing\b`, 'kaçırmak / gözden kaçırmak'],
      [rule`\b(?:went|go|goes|gone|going|reported|listed) missing\b|\bmissing (?:persons?|child|children|girls?|boys?|wom[ae]n|m[ae]n|links?|pieces?|pages?|money|files?|evidence|daughter|wife|husband|brother|sister|bod(?:y|ies)|people|kids?|teeth|tooth|poster|since|from|in action)\b|\b(?:${BE}|still|anything|something|nothing|who|two|three|one) (?:still |also |now |been )?missing${END}|\b(?:the|a) missing\b`, 'kayıp / eksik']
    ],
    miss: [
      [/\bMiss (?=[A-Z][a-z])/, 'bayan (evli olmayan kadın)'], [/(?:^|[.!?,]\s*|\b(?:excuse me|yes|no|sorry|please|hey) )miss(?=\s*[.,!?]|$)/i, 'bayan / hanımefendi'],
      [rule`\b(?:shot|shoots?|shooting|fired?|swung|swings?|aimed|threw|kicked)\b[^.!?]*\bmiss(?:ed|es)?\b|\bmiss(?:ed|es)? ${DET}(?:target|mark|shot|heart|artery|net|goal|ball|basket|head|lung|spine)\b|\bmissed (?:me |him |her )?by\b`, 'ıskalamak / vuramamak'],
      [rule`\bmiss(?:ed|es|ing)? ${DET}(?:bus|train|flight|plane|boat|ferry|chance|opportunity|deadline|party|show|movie|film|game|match|meeting|appointment|class(?:es)?|work|calls?|exit|turn|lunch|dinner|breakfast|birthday|wedding|funeral|curfew|fun|point|part|beginning|ending|concert|rehearsal|practice|interview|exam|test|signs?|ceremony|performance|episode|period|something|anything|everything(?! about)|much|out|step|spot)\b|\b(?:wouldn't|won't|can't|almost|nearly|not to) miss (?:it|this|that|a)\b|(?:^|[^\w\s'-]\s*)don't miss (?:it|this|that|a)\b|\bwhat did (?:i|we|you) miss\b|\b(?:what|anything|something) (?:(?:have|had|am|are) )?(?:i|we|you)(?:'re|'ve)? miss(?:ed|ing)\b|\bmissing out\b|\bjust missed\b`, 'kaçırmak'],
      [rule`\bmiss(?:ed|es|ing)? (?:you|him|her|them|me|us|each other|home|mom|mommy|mum|dad|daddy|grandma|grandpa|being|having|those|these)\b|\bmiss(?:ed|es|ing)? ${DET}${ANY}(?:mom|mother|mum|dad|father|wife|husband|son|daughter|brother|sister|family|friends?|kids|children|boys|girls|boyfriend|girlfriend|home|house|dog|cat|parents|voice|smile|face|days|cooking|laugh|touch|smell|sun|ocean|sea|snow|people|country|city)\b|\b(?:so|really|still|terribly) miss(?:ed|es)?\b`, 'özlemek']
    ],
    stand: [
      [rule`\bwhere (?:(?:do|does|did) )?(?:you|he|she|we|they|it|i|things) stand\b`, 'durumda, görüşte olmak'],
      [rule`\b(?:can't|cannot|couldn't|could not|can not) (?:even |really |ever )?stand (?!(?:up|here|still|there|by|on|around|next|back|in|straight|trial|guard|down|outside|at|for|and|anymore)\b)|\b(?:can|could) (?:you|he|she|they|anyone|i|we) (?:even |ever |possibly )?stand (?:it|this|that|him|her|them|me|the|to|being|living|all|such)\b`, 'katlanmak / tahammül etmek'],
      [rule`\b(?:hot ?dog|lemonade|news|newspaper|fruit|coffee|taco|ice[- ]cream|vegetable|concession|magazine|popcorn|souvenir|food|flower) stands?\b`, 'tezgâh / büfe'],
      [rule`\bwitness stand\b|\b(?:on|take|takes|took|taking|to|off|leave) the stand${END}|\btake the stand\b`, 'tanık kürsüsü'], [rule`\bone[- ]night stands?\b`, 'tek gecelik ilişki'],
      [rule`\blast stand\b|\b(?:take|took|taking|make|made) (?:a|my|your|our|their) stand\b`, 'direniş / tavır'],
      [rule`\bst(?:and|ands|ood|anding) (?:over (?:here|there)|here|there|still|straight|next to|in (?:line|front)|outside|behind|at the|on (?:the|your|one)|around|right|close)\b|\b${BE} (?:just |still )?standing\b|\bdon't just stand\b`, 'ayakta durmak / dikilmek']
    ],
    leaves: [[rule`\b(?:autumn|fall|dead|dry|green|tree|tea|fallen|bay|falling|maple|palm|oak|of|raking|rake|the) leaves\b(?! (?:me|you|us|him|her|them|a|the|no|at|for|town|tomorrow|tonight|today|his|my|your|their|our|without|in|on)\b)|\bleaves (?:are|were|fall|fell|turn|turned)\b`, 'yapraklar']],
    leave: [
      [rule`\b(?:sick|maternity|paternity|annual|paid|unpaid|medical|family|administrative|personal|shore|compassionate) leave\b|\bon leave\b|\bleave of absence\b`, 'izin'],
      [rule`\bleav(?:e|es|ing) ${DET}(?:house|room|building|city|country|party|hospital|office|planet|island|village|apartment|hotel|station|table|state|town)\b`, 'ayrılmak / çıkmak'],
      [rule`\bleav(?:e|es|ing) (?:now|today|tonight|tomorrow|soon|early|right|immediately|home|at|before|without|already|yet|so soon|in (?:the|an?|\d+|two|five|ten)|for (?:work|school|good|the airport))\b|\b(?:leave|leaving)${END}`, 'ayrılmak / gitmek'],
      [rule`\bleav(?:e|ing) (?:me|him|her|us|them|it|this|that|those|these|your|my|his|a (?:message|note|tip)|the (?:door|lights?|window|keys?|gun|money|car|kids|bag|rest|past))\b`, 'bırakmak']
    ],
    hard: [
      [rule`\b(?:work|works|worked|working|try|tries|tried|trying|study|studied|studying|train|trained|training|fight|fought|fighting|think|practiced?|pray|prayed|push|pushing|pushed|laugh(?:ed|ing)?|cry(?:ing)?|party|partied|play(?:ed|ing|s)?) (?:(?:so|too|really|very|pretty|as|this|real|damn|twice as|a little|extra|that|even|me|him|us) )*hard(?:er)?\b|\bhard[- ]work(?:ing|er)?\b|\bhard at work\b`, 'çok / sıkı (çalışmak)'],
      [rule`\b(?:hit|hits|hitting|punch(?:ed)?|kick(?:ed)?|slap(?:ped)?|squeeze|press|pull|pulled|fell|fall|rain(?:ing|ed)?|snowing|blow(?:ing)?|beating|knock(?:ed)?|bit|slam(?:med)?|bang(?:ed)?) (?:(?:${OBJ}|down|on|the [a-z]+|his [a-z]+|my [a-z]+) )?(?:(?:so|too|really|very|pretty|as|real|that|this) )*hard(?:er)?\b`, 'sertçe / şiddetle'],
      [rule`\bhard (?:floor|ground|surface|rock|stone|bed|hat|candy|shell|plastic|chair|bench)\b|\bhard as (?:a )?(?:rock|stone|nails|steel)\b|\b(?:bed|mattress|floor|ground|bread|chair|pillow|surface|couch|seat)(?:'s)? (?:${BE} |feels )?(?:(?:so|too|really|very|pretty|a little) )*hard\b`, 'sert / katı'],
      [rule`\bhard (?:to|for|times?|days?|weeks?|year|part|questions?|way|life|choices?|decisions?|job|one|things?|situation|road|enough|feelings|luck|sell|facts?|lesson|test|exam|night)\b|\b(?:${BE}|gets?|getting|got|how|makes? (?:it|this|that|things)|made (?:it|this|that|things)|find it|found it) (?:(?:so|too|very|really|pretty|that|this|kinda|always|just|not|even|incredibly|more|a little) )*hard(?:er)?\b(?! on\b)`, 'zor / güç']
    ],
    still: [
      [rule`\b(?:sit|sits|sat|sitting|stand|stands|stood|standing|stay|stayed|staying|hold|held|holding|keep|kept|keeping|lie|lay|lying|perfectly|absolutely|completely) (?:very |perfectly |completely |absolutely )?still\b(?! (?:be|have|has|here|there|in|waiting|love|need|want|got|not|haven't|the|a|at|on|up)\b)|\bbe (?:very )?still${END}`, 'hareketsiz / kıpırdamadan'],
      [/(?:^|[.!?…-]\s*)still,|\b(?:but|and) still,/i, 'yine de'],
      [rule`\b(?:${BE}|i|you|he|she|it|we|they|who|there|and|but|do|does|can|could|will|would|have|has|had|[a-z]+n't) still (?=[a-z])`, 'hâlâ']
    ],
    deal: [
      [rule`(?<!\b(?:a|the|this|that|any|my|your|his|her|our|their|no|new|better|good|big|plea|business|record|real|great|sweet|side|same) )\bdeal(?:s|t|ing)? with\b`, 'başa çıkmak / ilgilenmek'],
      [rule`\b(?:good|great) deal (?:of|more|about|better|worse|longer)\b`, 'çok / epey'], [rule`\b(?:big|huge) (?:a |of a )?deal\b|\bwhat's (?:the|your) deal\b`, 'önemli mesele / büyütülecek şey'], [rule`\bthe real deal\b`, 'gerçek / sahici'],
      [rule`\bdeal(?:s|t|ing)? (?:drugs|dope|coke|cocaine|heroin|crack|weed|meth)\b`, 'satmak (uyuşturucu)'], [rule`\bdeal(?:t|ing)? (?:me in|(?:out )?(?:the |those )?cards)\b`, 'dağıtmak (kart)'],
      [rule`\b(?:a|the|this|our|my|your|his|their|any|no|new|better|plea|business|record|fair|best|same) deal\b|\bdeal (?:is|was|breaker)\b|(?:^|[^\w\s'-]\s*)deal${END}|\b(?:cut|made|make|making|cutting|sign|signed) ${DET}${ANY}deal\b`, 'anlaşma']
    ],
    shot: [
      [rule`\bshot ${DET}(?:movie|film|video|scene|commercial|documentary|episode|pilot|footage)\b`, 'çekmek (film)'],
      [rule`\b(?:hear|heard|hears|fired?|firing|fires) ${DET}${ANY}shots?\b|\bshots? (?:${BE} )?(?:being )?fired\b|\bwarning shots?\b`, 'atış / silah sesi'],
      [rule`\b(?:flu|vaccine|tetanus|allergy|booster|rabies|insulin|cortisone|penicillin|steroid|measles|polio) shots?\b|\bshot of (?:adrenaline|morphine|penicillin|cortisone|insulin|novocaine|epinephrine)\b|\b(?:doctor|nurse|vet|paramedic)\b[^.!?]*\b(?:a|the|her|his|my|your|their) shots?\b`, 'iğne / aşı'],
      [rule`\bshots? of (?:tequila|whiske?y|vodka|rum|bourbon|gin|scotch|espresso|jack|something)\b|\b(?:tequila|whiske?y|vodka|espresso|jell-?o|rum) shots?\b|\b(?:do|doing|did|drink|drinking|drank|buy|pour|round of) ${DET}shots${END}`, 'tek / küçük kadeh (içki)'],
      [rule`\bmug ?shots?\b`, 'sabıka fotoğrafı'], [rule`\b(?:i'm|you're|he's|she's|he was|she was) (?:a|an|such a|the) ${ANY}shot\b`, 'nişancı'],
      [rule`\b(?:been|was|were|got|get|gets|getting|be|is|are|just|you|who|somebody|someone|he|she|they|i|we|cops?|police|almost) shot (?:me|him|her|them|us|you|himself|herself|myself|dead|down|at|first|my|his|your|their|our|in the (?:head|back|leg|chest|arm|face|stomach|shoulder|foot|heart|neck)|by|a (?:man|cop|guy|kid|woman))\b|\b(?:been|was|were|got|get|getting|be) shot\b(?! (?:in the dark|of|on location)\b)`, 'vurmak (silahla)'],
      [rule`\b(?:give|gave|giving) (?:it|this|that) ${DET}shot\b|\bworth a shot\b|\b(?:only|best|last|second|another|one more|one) shot(?= (?:at|to)\b|\s*(?:[^\w\s'-]|$))|\b(?:had|have|get|got|want|deserve) (?:your|my|his|her|our|their|one) shot${END}|\b(?:have|had|get|got|want|deserve) a shot at\b|\btake (?:a|your|my) shot\b`, 'deneme / şans'],
      [rule`(?:^|[^\w\s'-]\s*)(?:nice|good|great|lucky|hell of a|what a|cheap) shot\b|\b(?:clear|clean|free|penalty|head|foul|jump|slap) shots?\b`, 'atış / vuruş'], [rule`\b(?:camera|close-?up|wide|establishing|aerial|opening|tracking) shots?\b`, 'çekim / kare']
    ],
    shoot: [
      [rule`\bshoot(?:s|ing)? ${DET}${ANY}(?:movies?|film|video|scenes?|commercial|documentary|pilot|episode|footage|pictures?)\b|\b(?:photo|film|movie|video) shoot\b`, 'çekmek / çekim (film, fotoğraf)'],
      [rule`\bshoot (?:me|him|her|them|us|you|himself|myself|anyone|somebody|someone|people|at|to kill|on sight)\b|\b(?:don't|didn't|gonna|going to|i'll|will|would|won't|can't|never) shoot${END}`, 'ateş etmek / vurmak']
    ],
    suit: [
      [rule`\bsuits? (?:you|me|him|her|us|them|yourself|yourselves|my|your|his|their|our)\b|\b(?:doesn't|don't|didn't|won't|would|will|to|not|really|better) suit\b`, 'uymak / yakışmak'],
      [rule`\b(?:file|filed|files|filing|settle|settled) ${DET}${ANY}suits?\b|\bsuit against\b|\b(?:malpractice|paternity|class[- ]action|civil|custody|divorce|harassment|discrimination) suits?\b`, 'dava'],
      [rule`\b(?:bathing|swim|swimming) suits?\b`, 'mayo'], [rule`\b(?:chicken|gorilla|bear|bunny|rabbit|santa|monkey|clown|bird|lion|shark|banana|elvis|superhero|batman|spider-?man|animal|dog|cat) suits?\b`, 'kostüm / kılık'], [rule`\b(?:space|wet|jump|snow|sweat|diving|dive|flight|rubber|hazmat) suits?\b`, 'özel giysi / tulum'],
      [rule`\b(?:wear|wears|wearing|wore|black|gr[ae]y|white|blue|dark|business|tailored|three-piece|expensive|cheap|nice|new|in|a|my|your|his) ${ANY}suits?${END}|\b(?:in|wearing) (?:a|the|his|my|that) ${ANY}suit\b`, 'takım elbise']
    ],
    ring: [
      [rule`\b(?:phones?|bells?|doorbell|telephone|alarm|cell|ears)(?:'s)? (?:${BE} |keeps? |kept |just |didn't |doesn't |never |stopped |has |hasn't |ever )?(?:not |still |been )?r(?:ing|ings|ang|ung|inging)\b|\br(?:ing|ings|ang|ung|inging) ${DET}(?:bells?|doorbell|buzzer)\b`, 'çalmak (zil, telefon)'],
      [rule`\bg(?:i|a)ve ${OBJ} a ring (?:tomorrow|later|when|if|tonight|sometime|at|as soon|back|once|before|after|this|in the)\b|\br(?:i|a)ng ${OBJ} (?:up|back|later|tomorrow|tonight|when|if|at)\b`, 'telefon etmek / aramak'],
      [rule`\b(?:boxing|wrestling) ring\b|\b(?:in|into|out of|inside|enter) the ring\b`, 'ring (boks)'], [rule`\b(?:drug|theft|spy|smuggling|prostitution|crime|gambling|dog-?fighting|trafficking|counterfeiting) rings?\b`, 'şebeke / çete'],
      [rule`\b(?:a|the|my|your|his|her|that|this|wedding|engagement|diamond|gold|silver|class|pinky) rings?\b(?! (?:of|tone|the|up)\b)|\brings? (?:on|off|from) (?:my|your|his|her|the|that) finger\b`, 'yüzük']
    ],
    park: [
      [rule`(?<!\b(?:the|a|this|that|central|national|public|amusement|theme|trailer|car|water|dog|state|local|industrial|skate|hyde) )\bpark(?:s|ed|ing)? (?:here|there|outside|around|in (?:front|back|the (?:lot|driveway|garage|street))|behind|next|across|on|at|right|over|under|near|somewhere|illegally|it|${DET}(?:car|truck|van|bike|bus|cab|motorcycle))\b|\b(?:can|can't|could|couldn't|to|where|did|didn't|don't|i'll|just) (?:you |i |we |he |she |they )?park(?:ed|ing)?\b(?! (?:avenue|ave|place|street|lane|hotel|slope|bench)\b)`, 'park etmek'],
      [rule`\b(?:the|a|this|that|national|central|public|amusement|theme|trailer|water|dog|state|local|skate|hyde|ball) parks?\b|\bpark (?:bench|ranger)\b`, 'park']
    ],
    rock: [
      [rule`\b(?:scotch|whiske?y|bourbon|vodka|martini|margarita|drink|double)\b[^.!?]*\bon the rocks\b`, 'buzlu (içki)'], [rule`\b(?:marriage|relationship)\b[^.!?]*\bon the rocks\b`, 'sallantıda'],
      [rule`\brock (?:and|'?n'?) roll\b|\brock (?:band|star|music|concert|singer|opera|show|song|group|legend)s?\b|\b(?:punk|classic|soft|indie|glam|folk|hard) rock\b`, 'rock müzik'],
      [rule`\b(?:you|guys|we|place|this|that|it|they|party|show) (?:really |totally |so |just )?(?:rock|rocks|rocked)(?=\s*(?:[.!,]|$))`, 'harika olmak (argo)'],
      [rule`\brock(?:s|ing|ed)? ${DET}(?:boat|cradle|baby|world)\b|\brock(?:ing)? (?:him|her|it|me) to sleep\b`, 'sallamak'],
      [rule`\b(?:a|the|this|that|those|these|some|huge|giant|heavy|solid|moon|throw|threw|throwing) ${ANY}rocks?\b(?! (?:and|'?n'?) roll\b)`, 'kaya / taş']
    ],
    fall: [
      [rule`^(?!.*\b(?:hurt|injur\w*|broke|broken|died|killed|survived?|neck|skull|ribs)\b).*\bin the fall\b|\b(?:this|last|next|every|late|early|by|until|since) fall${END}|\b(?:this|last|next|every) fall (?:i|we|he|she|they|when|in|at|you)\b|\bfall (?:semester|term|break|leaves|colors|collection|foliage|fashion|festival)\b`, 'sonbahar'],
      [rule`\bf(?:all|alls|alling|ell|allen) (?:down|off|over|out of|from|into|on|and)\b(?! (?:love|place|a coma|hard times)\b)|\b(?:don't|you'll|i'll|he'll|she'll|might|could|gonna|didn't|did (?:you|he|she|they)|can't|won't) fall${END}|\b(?:i|he|she|it|you|they|we) fell${END}|\bfalling${END}`, 'düşmek']
    ],
    trip: [
      [rule`\btripp(?:ed|ing) (?:on (?:acid|lsd|mushrooms|shrooms)|balls|out)\b|\b(?:you're|he's|she's|i'm|they're) tripping${END}`, 'kafası güzel olmak / saçmalamak (argo)'], [rule`\btripp(?:ed|ing) (?:me|him|her|them|you)\b`, 'çelme takmak'],
      [rule`\btripp(?:ed|ing) (?:and|over|on)\b|(?<!\b(?:the|a|your|my|our|this|that|his|her) )\btrips? (?:over|and fall)\b|\b(?:don't|you'll|i'll|might|could) trip${END}`, 'ayağı takılmak / tökezlemek'],
      [rule`\b(?:a|the|this|that|my|your|his|her|our|their|business|road|field|school|round|day|camping|ski|fishing) (?!(?:guilt|ego|power|acid) )${ANY}trips?\b|\btrips? to\b`, 'yolculuk / gezi']
    ],
    closed: [[rule`\b(?:${BE}|stay|stays|stayed|remain) (?:all |now |already |still |temporarily )?closed\b`, 'kapalı']],
    close: [
      [rule`\bclos(?:e|es|ed|ing) ${DET}${ANY}(?:deal|case|sale|investigation)\b`, 'sonuçlandırmak / kapatmak'],
      [rule`\bclos(?:e|es|ed|ing) (?:(?:the|your|my|his|her|that|this|all|those|both|our|their|its|a) )+(?:[a-z]+ )?(?:doors?|windows?|eyes|books?|gates?|curtains|blinds|mouth|shop|store|bar|school|lid|box|bag|trunk|hatch|valve|shutters|wound|bridge|road|airport|account|restaurant|place|garage|drawer)\b|\bclos(?:e|ing) (?:it|up|down)\b|\b(?:what time|when) (?:do|does|did) (?:you|they|it|we|the [a-z]+) close\b|\b(?:we|they|it|store|shop|bar|library) closes? (?:at|in|early|on|soon|for)\b|\bwe're closing\b|\bclosing time\b`, 'kapatmak / kapanmak'],
      [rule`\b(?:${BE}|so|too|very|really|pretty|gets?|getting|got|that|this|stay|stayed|how|came?|coming|stand|sit|not|as|real|grew|keep|live|lives|lived|more|extremely|dangerously) close(?=\s*(?:[^\w\s'-]|$)| (?:to|enough|with|by|as|together|now|at|friends?|when|since|again|and)\b)|\bclose (?:friends?|call|range|family|relationship|together|relative|second|personal|attention|proximity|contact|quarters|combat|shave)\b`, 'yakın']
    ],
    well: [
      [rule`\b(?:down|in|into|from|at|of|near|by|the) (?:a|the|this|that|our|old|water|wishing|oil|dry) well(?=\s*(?:[^\w\s'-]|$)| (?:and|in|on|with|when|near|behind|out|is|was)\b)|\b(?:oil|water|wishing|dry|gas) well\b(?! (?:be|as|enough)\b)|\bd(?:i|u)g(?:ging)? ${DET}well\b|\bwells\b`, 'kuyu'],
      [rule`(?:^|[^\w\s'-]\s*|-\s*|\b(?:oh|ah|yeah|yes|no|so|but|hey|okay|ok),? )well(?=\s*(?:,|\.\.|…|$)| (?:i|you|he|she|it|we|they|that|this|there|what|who|if|don't|let's|now|then|maybe|the|my|your|no|yeah|yes|why|how|where|can|could|do|did|is|are|was|thank|thanks|hello|excuse|sorry|at least|actually)\b)`, 'şey / eh / peki'],
      [rule`\bas well as (?!(?:i|you|he|she|we|they|ever|can)\b)`, 'hem de / yanı sıra'], [rule`\b(?:may|might) (?:just )?as well\b`, 'bari / -se de olur'], [rule`\bas well\b(?! as\b)`, 'de / da (ayrıca)'], [rule`\b(?:get|feel|feeling|feels|felt) (?:very |too |so |really )?well\b`, 'iyi / sağlıklı'],
      [rule`\b(?:very|really|so|pretty|too|not|doing|did|does|do|sleep|slept|works?|worked|went|go|going|goes|know|knows|knew|eat|treat|treated|speak|play|played|fit|paid|means?|all's|quite|that|how|${BE}|live|dance|sing|swim|cook|behave|${OBJ}|english) well\b|\bwell[- ](?:enough|done|known|dressed|paid|aware|said|played|rested|off|behaved|deserved|worth|fed|educated)\b`, 'iyi']
    ],
    left: [
      [rule`\b(?:turn|turned|turning|bear|veer|make a|take a|hang a|took a|far|upper|lower|top|bottom|first|second|third|go|look|step) left\b(?! (?:me|him|her|us|them|you|the|a|my|his|town|home|it|for|because|without|behind|alone)\b)|\b(?:on|to|from) (?:the|your|my|his|her|our|its) left\b|\bleft[- ](?:hand|handed|arm|leg|foot|eye|ear|side|shoulder|knee|lane|turn|wing|lung|hook|cheek|wrist|ankle|thumb|breast|hip|field|shoe|sock|boot|jab)\b|\bleft (?:or|and) right\b|\bright (?:or|and|to) left\b|\bleft at the (?:lights?|corner|stop|intersection|church)\b`, 'sol'],
      [rule`\b(?:nothing|nobody|no one|anyone|anybody|anything|something|\d+|one|two|three|four|five|six|seven|eight|ten|minutes?|hours?|days?|weeks?|months?|years?|seconds|time|money|much|many|any|some|only|food|coffee|beer|wine|bullets?|chances?|choice|options|room|strength|energy|gas|tickets?|more|little|ones?|fight|life) left\b(?! (?:me|him|her|us|them|you|the|a|an|my|your|his|town|home|it|without|early|because|when|behind|alone|off|out|this|yesterday|last|already)\b)|\bwhat's left\b|\bleft over\b|\b(?:all|everything|what|only thing|one thing) (?:that )?(?:(?:i|we|you|they|he|she)(?:'ve| have|'s| has| had|'d)?|is|was|that's)(?: got)? left\b|\bany (?:[a-z]+ )?left\b|\b(?:what|how (?:much|many|long)) (?:[a-z]+ ){1,4}(?:have|has|had|got|is|are|there) left\b`, 'kalan / kalmış'],
      [rule`\b(?:i|you|he|she|we|they|who|it|mom|dad|wife|husband|father|mother|everyone|everybody|have|has|had) (?:just |already |never |all |finally |both )?left (?:me|him|her|us|them|you|my|your|his|it|this|that|the (?:door|lights?|keys?|gun|money|window|car)|a (?:message|note|mess|tip))\b`, 'bırakmak / terk etmek'],
      [rule`\b(?:i|you|he|she|we|they|everyone|everybody|already|just|has|have|had|who|(?:he|she|it)'s|(?:i|we|you|they)'ve|train|bus|plane|ship|boat) (?:just |already |all |finally )?left(?=\s*(?:[^\w\s'-]|$)| (?:town|home|early|yesterday|last|an? (?:hour|minute|few|week|month|year|while|long)|about|two|three|five|ten|this morning|for (?:work|school|the|good|a)|without|with|work|before|after|when|at|because|together|hours|right|already)\b)`, 'ayrıldı / gitti']
    ],
    save: [
      [rule`\bsav(?:e|es|ed|ing) (?:up|${DET}(?:enough |all )?(?:money|cash|pennies|allowance))\b|\bsav(?:e|ing|ed) (?:up )?for (?:a|an|the|my|our|his|her|college|retirement|years|months)\b|\bsaved (?:up )?(?:\$|£|€|\d|(?:a hundred|a thousand|two|three|five|ten|enough)\b)|\b(?:been|we're|i'm|started) saving${END}`, 'biriktirmek / tasarruf etmek'],
      [rule`\bsav(?:e|es|ed|ing) (?:${OBJ} )?${DET}(?:(?:lot of|so much|valuable|much) )?(?:time|trouble|energy|fuel|gas|water|electricity|space|trip|paper|breath|strength)\b`, 'tasarruf etmek / kazandırmak'],
      [rule`\bsav(?:e|ed|ing) ${DET}(?:files?|documents?|work|data|messages?|number|draft|changes|photos?|pictures?|video)\b`, 'kaydetmek'],
      [rule`\bsav(?:e|ed|ing) (?:me|you|us|him|her|them) (?:a|the|some|one|my|your|two|that) ${ANY}(?:seats?|spot|places?|piece|slice|dance|room|chair|table|bite|cake|pizza|food|plate|cookie|drink|one)\b|\bsav(?:e|ed|ing) (?:some|a (?:seat|spot|place|piece|slice|dance|table|chair|plate|bite|little)|room|the (?:last|best|rest) (?:[a-z]+ )?for)\b|\bsav(?:e|ed|ing) (?:it|this|that|them|these|one) for\b|\bsave (?:me|us) some\b`, 'ayırmak / saklamak'],
      [rule`\bsav(?:e|es|ed|ing) ${DET}${ANY}(?:life|lives|world|day|planet|city|country|people|son|daughter|child|children|kids?|boy|girl|baby|marriage|family|mother|father|brother|sister|wife|husband|friends?|souls?|ass|butt|neck|skin|earth|mankind|humanity|town|village|school|company|king|princess|queen|hostages?|patients?|crew|ship|whales|leg|arm)\b|\bsav(?:e|es|ed|ing) (?:me|you|him|her|us|them|yourself|yourselves|myself|himself|herself|ourselves|everyone|everybody|anyone|somebody|someone)\b(?! (?:a|an|the|some|one|my|your|two|\d+|from having|money|time)\b)|\bgod save\b`, 'kurtarmak']
    ],
    check: [
      [rule`(?:^|[^\w\s'-]\s*|\b(?:the|a|our|my) )check,? please\b|\b(?:get|bring|have|ask for|asked for|pay|paid|split|pick up|picked up|grab|want) (?:us |me )?the check\b(?! (?:for|to|you|he|she|they|we|i|from|that|cleared|bounced|is|was|in)\b)`, 'hesap (lokantada)'],
      [rule`\b(?:write|wrote|writing|written|cash|cashed|cashing|deposit|deposited|sign|signed|send|sent|mail|mailed) (?:${OBJ} )?${DET}${ANY}checks?\b|\b(?:blank|personal|pay|bad|cashier's|travell?er's|rubber|welfare|unemployment|social security|alimony|child support|royalty|rent) checks?\b|\bchecks? (?:bounced|cleared|book|for (?:\$|£|\d|a (?:hundred|thousand|million)))|\bby check\b`, 'çek'],
      [rule`\b(?:background|sound|reality|security|spot|safety|credit|spell|mic|gut|status) checks?\b`, 'kontrol'],
      [rule`(?<!\b(?:the|a|this|that|my|your|his|her|another) )\bcheck(?:s|ed|ing)? (?:the|your|my|his|her|their|our|this|that|these|those|all|every|it|on|for|if|with|again|out|under|behind|inside|upstairs|in|back|him|them|me|everything|everywhere)\b|\b(?:let me|i'll|i'll go|go|to|can you|could you|did you|you|we|i|they|please|better|just|already|always|should|we'll|you'll|gonna|and|double|i've|we've|someone|somebody) check(?:ed|ing)?\b|\bchecking\b`, 'kontrol etmek / bakmak']
    ],
    pass: [
      [rule`\bpass(?:es|ed|ing)? (?:me|us|him|her) (?:the|a|that|those|some|my|your|another)\b|\bpass(?:es|ed|ing)? ${DET}(?:salt|pepper|butter|bread|ketchup|sugar|milk|potatoes|wine|gravy|peas|bottle|plate|remote|syrup|ball|joint|sauce|mustard|cream|rice|phone|napkins?|turkey|beans|tissues?)\b|\bpass (?:it|them|this|these) (?:around|along|over|down|here|on)\b`, 'uzatmak / vermek'],
      [rule`\b(?:boarding|hall|bus|free|vip|backstage|visitor'?s?|day|press|season|weekend|bathroom|library|subway|train|ski|guest|security) pass(?:es)?\b`, 'giriş kartı / izin'],
      [rule`\bpass(?:ed|es|ing)? ${DET}${ANY}(?:tests?|exams?|class|course|grade|finals?|physical|polygraph|audition|math|algebra|chemistry|biology|history|inspection)\b`, 'geçmek / başarmak (sınav)'],
      [rule`\b(?:mother|father|mom|dad|mum|wife|husband|brother|sister|grandmother|grandfather|grandma|grandpa|uncle|aunt|parents|nana) (?:just |recently |had |has )?passed(?=\s*(?:[^\w\s'-]|$)| (?:last|two|three|five|ten|a few|\d+|when|in|on|before|suddenly|peacefully|recently)\b)`, 'vefat etmek'],
      [rule`\b(?:i'll|we'll|gonna have to|going to have to) pass(?=\s*(?:[^\w\s'-]|$)| on (?:that|this|the)\b)`, 'almamak / pas geçmek'], [rule`\bma(?:ke|de|king) a pass at\b`, 'kur yapmak / asılmak'],
      [rule`\blet ${OBJ} pass\b|\b(?:time|years?|days?|hours?|weeks?|months?|minutes|moment|storm|feeling|pain|danger)(?:'ll| will| has| have| had| must| is)? pass(?:es|ed|ing)?\b|\bpass(?:ed|es|ing)? (?:by|through)\b|\bpass(?:ed|es|ing)? ${DET}(?:exit|house|store|turn|sign|street|corner|church|gas station|car|truck)\b`, 'geçmek']
    ],
    turn: [
      [rule`\bturn(?:s|ed|ing)? (?:the|that|this|it|them|your|my|his|her|those|these|all|every|everything)(?: [a-z]+){0,2} off\b`, 'kapatmak'], [rule`\bturn(?:s|ed|ing)? (?:the|that|this|it|them|your|my|his|her|those|these|all|some)(?: [a-z]+){0,2} on\b(?! (?:me|him|her|us|you)\b)`, 'açmak'],
      [rule`\b(?:my|your|his|her|our|their|whose|next|(?!let's)[a-z]+'s) turn\b(?! (?:to stone|around|into|out|off|on|it|back|blind|against|away|the|left|right)\b)|\b(?:take|took|taking|taken|wait) (?:(?:your|my|his|her|our|their) )?turns?\b|\b(?:it's|is it) ${DET}turn\b`, 'sıra'],
      [rule`\bturn(?:s|ed|ing)? (?:thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty(?:-?one)?|thirty|forty|fifty|sixty|seventy|eighty|ninety|\d{1,3})\b(?! (?:degrees|times|dollars|percent|people|miles)\b)`, 'yaşına basmak'],
      [rule`\bturn(?:s|ed|ing)? (?:${OBJ} )?(?:into|red|green|blue|white|pale|black|gr[ae]y|purple|pink|orange|yellow|cold|ugly|violent|sour|bad|nasty|evil|human)\b`, 'dönüşmek / olmak'], [rule`\b(?:wrong|left|right|sharp|u-?) turn\b`, 'dönüş'],
      [rule`\bturn(?:s|ed|ing)? (?:around|left|right|back|over|here|to (?:me|face|look)|the (?:page|key|knob|wheel|handle|corner)|your (?:head|back))\b|\bturned and\b`, 'dönmek / çevirmek']
    ],
    beat: [
      [rule`\bheart(?:'s|s)? (?:${BE} |keeps? |stopped |started |just |still |will |skipped (?:a )?)*(?:not |still )?beat(?:s|ing)?\b|\bstopped beating\b`, 'atmak (kalp)'],
      [rule`\bbeat(?:s|en|ing)? (?:the (?:crap|hell|shit)|(?:me|him|her|them|you|us) (?:with|to death|half|senseless|so|badly|black)|(?:his|her|my) (?:wife|kids|children|son|head))\b|\b(?:got|get|getting|was|been|were|being|badly) beaten\b(?! by\b)|\bused to beat (?:me|us|her|him|my|his)\b`, 'dövmek'],
      [rule`\b(?:can't|couldn't|nobody|no one|never|we|we'll|who|finally) beats? (?:me|him|her|them|us|you|that|this|it|the|my|your)\b|\bbeat (?:me|him|her|them|us|you) (?:at|by|in|again|last|fair|every)\b|\bbeats? the (?:odds|system|champion|champ|record|competition|clock)\b|\bbeaten by\b|\bto beat\b`, 'yenmek / geçmek'],
      [rule`\b(?:to the|drum|hip-?hop|great|good|sick|funky|new|techno|steady|own|the) beat(?=\s*(?:[^\w\s'-]|$)| (?:of|is|was|goes|and|on)\b)`, 'ritim / tempo']
    ],
    fire: [
      [rule`\b(?:shots?|gun|weapon|bullets?|missiles?|rounds?|rifle|cannon)\b[^.!?]{0,20} fired\b|\bfir(?:e|ed|es|ing) (?:at|on|upon|back|into|when|until|again|${DET}${ANY}(?:guns?|weapons?|missiles?|cannons?|torpedo(?:es)?|rifle|pistol|shots?|rounds?|bullets?|first))\b|\b(?:hold (?:your )?fire|open(?:ed)? fire|cease ?-?fire|return(?:ed|ing)? fire|under fire|line of fire|aim,? fire|don't fire|prepare to fire|permission to fire|gun ?fire)\b`, 'ateş etmek / ateş'],
      [rule`\b(?:${BE}|getting|got|get|gets|you are|i am) (?:all |so |just |already )?fired\b(?! (?:up|from)\b)|\bfir(?:e|ed|ing) (?:me|him|her|you|us|them|somebody|someone|people|everyone|everybody|(?:the|my|your|his|her|that|our) (?:nanny|maid|cook|chef|manager|secretary|guy|coach|staff|lawyer|assistant|boss|agent))\b|\byou can't fire\b`, 'işten kovmak'],
      [rule`\b(?:on|set|catch|caught|forest|house|the|a|camp|big|huge|kitchen|start|started|put out) fire\b(?! (?:your|his|at|away)\b)|\bfire (?:department|truck|station|extinguisher|alarm|drill|escape|exit|marshal|hydrant|chief|engine|spread|started|is|was)\b`, 'yangın / ateş']
    ],
    drop: [
      [rule`\bdrops? of\b|\b(?:single|last|every|each|tiny|little|eye|rain|tear|blood|one|spill a) drops?\b(?! (?:in|off|out|by|dead|it)\b)`, 'damla'],
      [rule`\bdropp?(?:ed|ing)? ${DET}(?:charges|act|attitude|subject|case)\b|(?:^|[^\w\s'-]\s*|\b(?:just|please|let's|can we|would you) )drop it\b`, 'bırakmak / vazgeçmek'],
      [rule`\bdropp?(?:ed|ing|s)? (?:(?:the|your|my|his|her|that|this|a|those) )+(?:[a-z]+ )?(?:guns?|weapons?|knife|phone|keys|bag|glass|ball|plate|ring|tray|bombs?|cup|box|rope|wallet|baby)\b`, 'düşürmek / elinden bırakmak'],
      [rule`\b(?:temperature|prices?|numbers|ratings|sales|pressure|pulse|stock|market|levels?)(?:'s)? (?:${BE} |has |have |just |keeps? )?dropp?(?:s|ed|ing)?\b`, 'düşmek / azalmak']
    ],
    stick: [
      [rule`\bstick(?:s|ing)? (?:to (?:the|your|my|our|a|what|it|this|that|his|her)|with|by (?:me|you|him|her|us|them|my|your|each)|together)\b`, 'bağlı kalmak / ayrılmamak'], [rule`\bstick(?:s|ing)? (?:out )?${DET}(?:tongue|head|neck|hand|arm|finger|nose)\b`, 'uzatmak / sokmak'],
      [rule`\bst(?:ick|icking|uck) (?:it|this|that|him|her|them|a|the) (?:[a-z]+ )?(?:in|into|on|under|where|up)\b`, 'sokmak / koymak'], [rule`\b(?:walking|hockey|drum|wooden|a|the|that|this|big|long|pointy|cinnamon|incense|glow|sharp) sticks?\b|\bsticks and stones\b`, 'sopa / çubuk']
    ],
    matter: [
      [rule`\bno matter (?:what|how|who|where|when|which|if)\b`, 'ne / nasıl / kim … olursa olsun (no matter)'],
      [rule`\bwhat(?:'s| is| was) (?:even )?the matter\b|\b(?:something|anything|nothing)(?:'s| is)? the matter\b|\bthe matter with (?:you|me|him|her|us|them|that|this|my|your)\b`, 'sorun / dert'], [rule`\b(?:dark|gr[ae]y|organic|fecal|foreign|brain|printed) matter\b`, 'madde'],
      [rule`\b(?:doesn't|don't|didn't|won't|wouldn't|does|do|did|will|would|may|might|really|still|what|nothing else|nothing|it|you|we|they|actually|longer) (?:(?:it|that|this|they|really|even|actually|ever|not|i|we|you|the [a-z]+|any of (?:this|it|that)) )?matter(?:s|ed)?\b(?! (?:of|with|is|was)\b)|\b(?:things?|ones?|people|person|all|everything) that (?:really )?matters?\b|\bmatter(?:s|ed)? to (?:me|you|him|her|us|them|my|your)\b|\bno matter (?:what|how|who|where|when)\b`, 'önemli olmak / fark etmek'],
      [rule`\b(?:a|the|this|that|these|those|personal|serious|private|family|important|urgent|another|legal|business|police|delicate|whole|simple|such|other) ${ANY}matters?\b|\bmatters? of\b`, 'mesele / konu']
    ],
    point: [
      [rule`\b(?:at|from|to|up to|until) (?:this|that|some|one|what|which|a certain|any) point\b`, 'nokta / an'],
      [rule`\bwhat(?:'s| is| was|'d be) (?:even )?the point\b|\b(?:no|any|much|little|see the|see any|is there a) point (?:in|of|to)\b|\b(?:there's|there is|i see) no point\b|\b(?:see|understand) (?:the|any) point${END}`, 'anlam / amaç'],
      [rule`\b(?:good|valid|fair|excellent|great|interesting) point\b|\bpoint taken\b|\b(?:have|has|had|got) a point(?:${END}| there\b)`, 'haklı nokta / doğru söz'],
      [rule`\bpoint(?:s|ed|ing)? (?:(?:it|them|${DET}(?:fingers?|guns?|weapon|rifle|pistol|camera|light|flashlight|thing)) )?(?:at|toward|towards)\b|\bpoint(?:s|ed|ing)? to (?:the|a|my|your|his|her|where|me|him|that)\b|\b(?:stop|quit|${BE}) pointing\b`, 'göstermek / doğrultmak'],
      [rule`\b(?:that's|it's|which is|not|beside|besides|get to|gets to|got to|miss|missed|missing|misses) (?:exactly |precisely |kind of |just |not |hardly |really )*(?:the|my|your) (?:whole |entire |main )?point\b|\bthe point is\b|\bto the point\b|\bmy point\b|\b(?:make|made|makes|making|prove|proved|proving|get|got|see|take|saw|have|has|had) (?:(?:my|your|his|her|the|a) )+point\b`, 'asıl nokta / söylemek istenen'],
      [rule`\b(?:\d+|two|three|five|ten|six|seven|extra|bonus|brownie|game|match|more|hundred|percentage|by) points?\b|\bpoints (?:for|ahead|behind)\b|\bscor(?:e|ed|ing)\b[^.!?]*\bpoints?\b`, 'puan']
    ],
    play: [
      [rule`\bplay(?:s|ed|ing)? (?:(?:me|us|it|on) )?${DET}${ANY}(?:piano|guitar|violin|drums?|bass|trumpet|flute|cello|sax|saxophone|harmonica|banjo|clarinet|music|songs?|tune|instrument|record|tape|cd|album|organ|jazz|chopin|mozart|bach|beethoven)\b|\b(?:band|music|orchestra|radio|dj|pianist|song)\b[^.!?]{0,15}\bplay(?:s|ed|ing)?\b`, 'çalmak (müzik)'],
      [rule`\b(?:school|stage|broadway|shakespeare|christmas) play\b|\b(?:write|wrote|writing|written|direct|directed|directing|see|saw|seen|watch) (?:a|the|his|her|my|your|this|that) ${ANY}plays?\b|\b(?:the|a|this|that) play(?=\s*(?:[^\w\s'-]|$)| (?:about|called|is|was|at|by|opens|tonight)\b)`, 'tiyatro oyunu'],
      [rule`\bplay(?:s|ed|ing)? ${DET}${ANY}(?:cop|doctor|role|part|character|villain|king|queen|hamlet|romeo|juliet|nurse|lawyer|detective|killer|ghost|lead|hero|mother|father|wife|husband|teacher|priest)\b`, 'canlandırmak / oynamak (rol)'],
      [rule`\bplay(?:s|ed|ing)? (?:with |in )?${DET}${ANY}(?:games?|cards?|poker|chess|checkers|football|baseball|basketball|soccer|tennis|golf|hockey|ball|pool|darts|catch|tag|hide|outside|dolls|toys|monopoly|bridge|blackjack|scrabble|charades|hooky|bingo|fetch)\b|\bplay(?:ing|ed)? with (?:me|him|her|us|them|the|your|my|his)\b|\b(?:kids|children|boys|girls|let's|wanna|want to|come|go|come and|go and) play(?=\s*(?:[^\w\s'-]|$)| (?:with|outside|in|now|again|together|here)\b)`, 'oynamak']
    ],
    kid: [
      [rule`\bkidd(?:ing|ed)\b|\bkid you not\b|\bkid (?:myself|yourself|ourselves|around)\b|\b(?:wouldn't|don't|i) kid(?= (?:about|you)\b|\s*(?:[^\w\s'-]|$))`, 'şaka yapmak'],
      [rule`\bkids\b|\b(?:a|the|this|that|my|your|his|her|our|their|little|good|smart|new|some|poor|another|other|one|every|only|any|hey|rich|skinny|cute|tough|great|sweet|dead|missing|nice|stupid|which) kid\b|,\s*kid\b|\bkid (?:sister|brother)\b`, 'çocuk']
    ],
    set: [
      [rule`\b(?:all|we're|i'm|you're|they're|get|is everything|everything's|he's|she's) set(?=\s*(?:[^\w\s'-]|$)| (?:to go|for)\b)`, 'hazır'], [rule`\bset(?:s|ting)? (?:me|him|her|them|us|you|it|the [a-z]+|my [a-z]+|your [a-z]+) free\b`, 'serbest bırakmak'],
      [rule`\bsun(?:'s)? (?:${BE} |has |about to |going to )*set(?:s|ting)?\b|\bsetting sun\b`, 'batmak (güneş)'],
      [rule`\bset(?:s|ting)? ${DET}${ANY}(?:alarm|clock|timer|traps?|date|time|table|record|price|rules|example|goals?|limits|boundaries|standard|thermostat|temperature|trial|course|bail)\b`, 'kurmak / ayarlamak / belirlemek'],
      [rule`\bset (?:it|them|that|this|him|her|those|the (?:box|bag|gun|glass|tray|phone|weapon|baby)|your (?:weapon|gun|bags?)) (?:down|on|here|there|over|aside)\b`, 'koymak / bırakmak'],
      [rule`\b(?:on|off|to) (?:the )?set${END}|\b(?:movie|film|tv|television) set\b`, 'set'], [rule`\bsets? of\b|\b(?:chess|tea|dinner|train|drum|complete|full|matching|whole) sets?\b`, 'takım / set']
    ],
    catch: [
      [rule`\bwhat's the catch\b|\b(?:there's|there is|there has to be|there's gotta be|there's always|is there|there must be) (?:a|the|one|no|always a) catch\b|\bthe catch(?: is\b|\?)|\bno catch${END}`, 'bit yeniği / püf noktası'],
      [rule`\bc(?:atch|atches|aught|atching) ${DET}(?:\d[\d:]* )?(?:bus|train|flight|plane|ferry|boat|cab|taxi|ride|subway)\b|\b(?:plane|train|bus|flight|ferry|boat|cab) to catch\b`, 'yetişmek / binmek'],
      [rule`\bc(?:atch|aught|atching) ${DET}${ANY}(?:cold|flu|pneumonia|disease|bug|virus|death|chill)\b`, 'hastalık kapmak'],
      [rule`\b(?:didn't|did not|did you|couldn't|don't think i|never|sorry|if you) (?:quite |even |really )?catch (?:that|your|the|his|her|what|a) (?:(?:last |first )?(?:name|part|word|number|bit)|he|she|you|they)\b|\b(?:didn't|did not|couldn't) (?:quite |really )?catch that${END}`, 'duymak / anlamak'],
      [rule`\bc(?:atch|atches|aught|atching) (?:me|him|her|them|us|you|somebody|someone|${DET}${ANY}(?:guys?|killer|man|thief|murderer|ball|criminals?|bastard|shooter|bomber|fish|rabbit|mouse|spy|rat))\b(?! (?:up|later|off guard)\b)|(?:^|[^\w\s'-]\s*)catch!`, 'yakalamak']
    ],
    hold: [
      [rule`\b(?:please|can you|could you|will you|would you|can i) hold(?=\s*(?:[^\w\s'-]|$)| (?:please|for (?:a|one|the|just)|one)\b)|\b(?:on|put (?:you|me|him|her|them|it) on) hold\b|\bholding for\b`, 'hatta beklemek / beklemede'],
      [rule`\b(?:meetings?|funeral|service|ceremony|wedding|party|elections?|trial|hearing|events?|auction|conference|memorial|contest|competition|reception|races?|games)(?: (?:will|would|to|can|could|should))? (?:be|is|was|are|were|has been|have been) (?:being )?held\b|\bh(?:old|olds|olding|eld) ${DET}${ANY}(?:meetings?|funeral|service|ceremony|elections?|hearing|event|auction|conference|memorial|contest|competition|reception|s[ée]ance|vote)\b`, 'düzenlemek / yapmak'],
      [rule`\b(?:won't|can't|not|will|it'll) (?:[a-z]+ )?hold (?:much longer|forever|for long|that long)\b`, 'dayanmak'], [rule`\bhold (?:me|you|him|us)${END}|\bhold (?:me|you) (?:tight|close)\b`, 'sarılmak / tutmak'],
      [rule`\bh(?:old|olds|olding|eld) (?:my|your|his|her|their|our|this|that|it|these|hands|still|the (?:baby|door|gun|phone|rope|bag|elevator|ladder|flashlight|light|knife|wheel|line)|a (?:gun|knife|baby|sign|candle))\b`, 'tutmak']
    ],
    pick: [
      [rule`\bpick(?:s|ed|ing)? ${DET}nose\b`, 'karıştırmak (burun)'], [rule`\bpick(?:s|ed|ing)? ${DET}locks?\b`, 'maymuncukla açmak'],
      [rule`\bpick(?:s|ed|ing)? (?:${OBJ} )?${DET}${ANY}(?:flowers?|apples?|berries|cherries|grapes|strawberries|blueberries|fruit|cotton|mushrooms|daisies|oranges|tomatoes|roses|lemons)\b|\b(?:apple|berry|cherry|cotton|grape|strawberry|fruit) picking\b`, 'toplamak / koparmak'],
      [rule`\bpick(?:s|ed|ing)? (?:a (?:card|number|color|colour|name|side|winner|date|spot|place|movie|song|day|time)|one|the (?:right|wrong|best|winner|next|first|one)|any|another|someone|somebody|sides|which|between|whichever|whatever|you|me|him|them|us)\b(?! (?:up|on|off|out|a|guy)\b)|\bpicked the wrong guy\b|\b(?:take|took|taking|had|have) (?:your|my|his|her|our) pick\b`, 'seçmek']
    ],
    cover: [
      [rule`\bcover(?:s|ed|ing)? for (?:me|him|her|us|them|you|my|your|his|somebody|someone|each)\b`, 'idare etmek / yerine bakmak'], [rule`\b(?:blow|blows|blew|blown|blowing|keep|maintain|deep) ${DET}cover\b|\b(?:deep|go|goes|went|gone|going|work|working|cop|agent) under cover\b|\bcover(?:'s| is| was| has been) blown\b`, 'sahte kimlik'],
      [rule`\b(?:take|took|taking|run for|dive for|ran for|need|get to|give (?:me|us|him|them)) cover\b|(?:^|[^\w\s'-]\s*)cover (?:me|us|him|her)\b(?! (?:up|with|in)\b)|\b(?:i'll|we'll|i'm|we're|you|i) cover(?:ed|ing)? (?:you|me|us|him|her|them)\b(?! (?:up|with|in|for)\b)|\b(?:got|have|had) (?:you|me|us|him|her|them) covered\b`, 'korumak / siper'],
      [rule`\b(?:book|album|magazine|front|back|hard|soft) covers?\b|\bon the cover\b|\bby (?:its|the) cover\b|\bcover (?:of|girl|page|photo)\b`, 'kapak'],
      [rule`\bcover(?:s|ed)? ${DET}${ANY}(?:costs?|expenses?|bills?|rent|damages?|repairs?|tuition|losses|tab)\b|\b(?:insurance|policy|warranty)\b[^.!?]*\bcover(?:s|ed)?\b`, 'karşılamak (masrafı)'],
      [rule`\bcover(?:s|ed|ing)? ${DET}(?:eyes|ears|mouth|face|nose|head|body|hands|floor|windows?|mirrors)\b|\bcover(?:s|ed|ing)? (?:(?:him|her|it|me|them|you|us|up) )*(?:with|in)\b`, 'örtmek / kaplamak']
    ],
    blow: [
      [rule`\bbl(?:ow|ew|owing) (?:your|his|her|my) nose\b`, 'sümkürmek'],
      [rule`\b(?:going to|gonna|about to|it'll|ready to|will|to) blow(?=\s*(?:[^\w\s'-]|$)| (?:any|in|soon|at any)\b)|\bbl(?:ow|own|ew|owing) (?:us|him|her|them|you|me|it|the [a-z]+|this [a-z]+|his [a-z]+) (?:[a-z]+ )?(?:up|to pieces|sky high|apart|to bits|to hell)\b|\bbl(?:ow|ew) ${DET}(?:safe|door|bridge|building|brains|tire|fuse|charges)\b`, 'patlamak / havaya uçurmak'],
      [rule`\bbl(?:ow|ew|own|owing) (?:it|this|that|${DET}(?:chances?|shot|case|deal|interview|audition|thing|opportunity|lines?))\b(?! (?:up|out|off|on|away|to|down|over|[a-z]+ (?:up|out))\b)`, 'berbat etmek / kaçırmak (fırsatı)'],
      [rule`\b(?:wind|winds|breeze|storm|air|snow)(?:'s)? (?:${BE} |keeps? |just )?(?:[a-z]+ )?bl(?:ow|ows|ew|owing)\b`, 'esmek'],
      [rule`\bbl(?:ow|ew|owing) (?:out )?${DET}candles?\b|\bblow (?:on|into) (?:it|this|the|your|my|that)\b|\bblow ${DET}(?:horn|trumpet|whistle|bubbles)\b|\bblowing (?:bubbles|smoke)\b`, 'üflemek'],
      [rule`\b(?:a|the|one|hard|heavy|fatal|terrible|huge|final|low|single|severe|crushing|devastating|major|death) blows?\b(?! (?:job|up|it|out|me|him|us|off|dryer|your)\b)|\bblows? to (?:the|his|her|my|your)\b`, 'darbe']
    ],
    spot: [
      [rule`\bon the spot\b`, 'oracıkta / zor durumda'], [rule`(?<!\b(?:the|a|this|that|my|your|same|right|soft|good|perfect|exact|parking) )\bspot(?:s|ted|ting)? (?:him|her|them|me|you|us|it|the|a|anyone|anybody|anything|one|someone)\b`, 'fark etmek / görmek'],
      [rule`\bspots? on (?:your|my|his|her|the|their) (?:shirt|tie|dress|carpet|rug|skin|lungs?|face|back|chest|brain|sleeve|sofa|couch|wall|floor|x-?ray|jacket|pants|suit)\b|\b(?:get|got|getting|clean|rub|scrub) (?:this|that|the|those|these) (?:[a-z]+ )?spots? (?:out|off)\b|\b(?:blood|grease|coffee|sun|age|liver|wine) spots?\b`, 'leke'],
      [rule`\b(?:a|the|this|that|parking|same|perfect|exact|right|good|nice|favorite|top|safe|secret|empty|your|my|his|her|our|hot|tight|soft|weak|blind|sweet|tough|first) spots?\b`, 'yer / nokta']
    ],
    move: [
      [/\b[Mm]ov(?:e|es|ed|ing) (?:back |away |out |here |down |up |over )*(?:to|from) [A-Z][a-z]+/, 'taşınmak'],
      [rule`\bmov(?:e|ed|ing) (?:here|in with|in together|out of ${DET}(?:house|apartment|place|building)|houses?|next door|to (?:a (?:new|bigger|smaller|better|nice|different)|another|the (?:city|suburbs|country|coast)))\b|\b(?:when|since|after|before|until|just|recently) (?:did )?(?:i|we|you|he|she|they) (?:first |just |all )?mov(?:e|ed) (?:here|in|out|away|back|there)\b|\bmoved (?:last|two|three|a few|five|ten|around a lot|there|away)\b|\bmoving (?:van|truck|company|day)\b|\b(?:we're|i'm|they're|he's|she's|you're) moving (?:tomorrow|next|out|away|back)\b`, 'taşınmak'],
      [rule`\b(?:deeply|so|very|really|truly|profoundly|genuinely) mov(?:ed|ing)(?=\s*(?:[^\w\s'-]|$)| (?:by|to)\b)|\bmoved (?:me|us|him|her) (?:to tears|deeply)\b|\bmoved by\b|\bmoving (?:speech|story|song)\b`, 'duygulandırmak'],
      [rule`\b(?:your|my|his|her|our|their|next|first|smart|good|nice|bold|false|wrong|bad|great|big|a|the|one|career|right|best|dance|stupid|sudden|any) moves?(?=\s*(?:[^\w\s'-]|$)| (?:and|on (?:me|him|her|my|your)|is|was|that|to make|for|of|here|now)\b)`, 'hamle / hareket'],
      [rule`\b(?:don't|nobody|no one|can't|couldn't|didn't|doesn't|isn't|stop|won't|not|hardly|barely) (?:[a-z]+ )?mov(?:e|es|ing|ed)\b|(?:^|[^\w\s'-]\s*)move(?=\s*(?:[!.,]|$)| (?:it|over|aside|along|faster|back|away|your (?:ass|butt|car|hand|feet|head))\b)|\bmove (?:my|your|his|her) (?:legs?|arms?|hand|feet|head|fingers?|toes|car)\b`, 'kımıldamak / hareket etmek']
    ],
    hit: [
      [rule`\bit (?:just |suddenly |finally |really |still )?hits? (?:me|him|her|you|us)(?=\s*(?:[^\w\s'-]|$)| (?:that|like|how|what|last|then)\b)`, 'birden farkına varmak'], [rule`\b(?:order(?:ed)?|put out|carried out|pay for|paid for|put) (?:a|the) hit\b|\bhit ?m[ae]n\b|\bhit list\b`, 'suikast'],
      [rule`\b(?:big|huge|smash|number one|monster|biggest|greatest|instant|only|top ten) hits?\b|\bhit (?:song|single|record|show|movie|play|musical|series|tv)\b|\b(?:be|was|is|were|are|became) (?:a|such a) hit\b`, 'büyük başarı / çok tutan'],
      [rule`\bhit(?:s|ting)? (?:(?:by|the|a|an|his|her|my|your|that|parked|another|some) )*(?:car|truck|bus|tree|wall|pole|deer|iceberg|train|rock|fence|van|cab|taxi|ice|bump|lightning|motorcycle)\b`, 'çarpmak'],
      [rule`\bhit(?:s|ting)? (?:me|him|her|you|them|us|my|your|his|people|women|girls|kids|somebody|someone|anyone|back|first|a (?:man|woman|girl|kid|lady|cop)|the (?:guy|man|kid|ball|deck|floor|ground|target|brakes|gas|button|lights))\b`, 'vurmak / çarpmak']
    ],
    cut: [
      [rule`(?:^|[^\w\s'-]\s*)cut!`, 'kestik! (film çekimi)'], [rule`\b(?:budget|tax|pay|spending|job|price|salary|wage|staff) cuts?\b|\bcuts? in (?:pay|spending|the budget)\b`, 'kesinti'],
      [rule`\b(?:my|your|his|her|our|their|percent|[0-9]+%|usual|bigger|fair) cut(?=\s*(?:[^\w\s'-]|$)| (?:of|from|is)\b)`, 'pay / hisse'],
      [rule`\bcuts? (?:on|above|under|across|below) (?:the|my|your|his|her|that)\b|\bcuts and (?:bruises|scrapes)\b|\b(?:a|the|this|that|small|little|deep|nasty|bad|clean|tiny|paper|these|those|several|some|multiple) cuts?${END}`, 'kesik / yara'],
      [rule`\bcut(?:s|ting)? (?:(?:off|open|through|me|him|us|up) )?${DET}${ANY}(?:wires?|rope|cake|hair|finger|hand|grass|lawn|paper|bread|meat|cord|cable|trees?|throat|wrists?|vegetables|onions?|tape|steak|power|lines?|himself|herself|myself|yourself|piece|pizza|cheese|lock|chain|ribbon|fabric|leg|arm|face|skin|heart)\b`, 'kesmek']
    ],
    clear: [
      [rule`\b(?:coast is|coast's|all|we're|area's|area is|room's|room is|road's|road is|hallway's|building's|way is|way's|path is|airway's|airway is|street's) (?:all )?clear(?=\s*(?:[^\w\s'-]|$)| (?:now|to)\b)|(?:^|[^\w\s'-]\s*)clear(?=[.!]|$)`, 'temiz / güvenli'], [rule`\b(?:stand|steer|stay|keep) clear\b`, 'uzak / mesafeli'],
      [rule`\bclear(?:s|ed|ing)? ${DET}(?:family )?name\b|\bcleared (?:me |him |her )?of\b|\b(?:been|was|were|he's|she's|i'm|you're|be) cleared${END}`, 'aklamak / temize çıkarmak'],
      [rule`\bclear(?:s|ed|ing)? ${DET}(?:room|area|building|table|way|path|desk|streets?|house|floor|road|airway|schedule|plates|courtroom|snow|driveway|throat|decks?|set|hallway|site)\b`, 'boşaltmak / temizlemek'],
      [rule`\b(?:sky|skies|night|day|weather|water|glass|blue)(?:'s)? (?:${BE} )?(?:so |very |really |perfectly )?clear\b|\bclear (?:sky|skies|night|day|blue|water|weather|glass)\b`, 'açık / berrak'],
      [rule`\b(?:crystal|perfectly|very|pretty|abundantly|painfully|quite|loud and|make (?:it|myself|this|that|one thing)|made (?:it|myself|that)|makes it|is (?:that|this|it)|am i|that's|be|become|became|not|still|so|more|absolutely) (?:very |perfectly |quite |pretty |so |abundantly |crystal )*clear\b(?! (?:of|the|out|up|this|my|your|his|her)\b)|\bit's (?:very |pretty |quite )?clear (?:that|he|she|you|they|we|i|to me|now|from|what|why|how|who)\b|\bclear (?:that|about|enough|evidence|signs?|idea|picture|message|answer|instructions|as)\b`, 'açık / net']
    ],
    sharp: [
      [rule`\b(?:o'clock|\d{1,2}(?::\d\d)?|[ap]\.?m\.?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midnight|thirty|fifteen|forty-five|hundred|hours) sharp\b`, 'tam vaktinde'],
      [rule`\bsharp (?:knife|knives|teeth|edges?|objects?|blade|claws|razor|sword|needle|pencil|stick|corners?|rocks?|nails|instrument|point|pain)\b|\b(?:knife|blade|edge|teeth|sword|axe|needle|razor|claws|knives)(?:'s)? (?:${BE} )?(?:very |really |so |pretty |too |still |not )*sharp\b|\bsomething sharp\b`, 'keskin / sivri'],
      [rule`\b(?:stay|keep) sharp\b|\bsharp (?:mind|kid|guy|girl|eyes?|woman|as a tack|lady)\b|\b(?:you're|he's|she's) (?:a |very |pretty |so |still |really )*sharp\b`, 'zeki / uyanık']
    ],
    dead: [
      [rule`\bdead (?:serious|tired|wrong|sure|certain|right|set|center|ahead|last|quiet|silent|drunk|broke|honest|against|even|asleep|easy|slow|calm|famous|gorgeous|on(?! arrival))\b`, 'tamamen / son derece'],
      [rule`\b(?:phones?|lines?|battery|batteries|radio|engine|car|power|cell|mic)(?:'s)? (?:${BE} |went |goes |gone |just went )?(?:completely |totally )?dead\b|\bdead (?:battery|batteries|phone|line)\b`, 'çalışmıyor / bitmiş'],
      [rule`\b(?:${BE}|already|found|shot|drop|dropped|left for|the|presumed|pronounced|declared|better off|brain|half|over my|wanted|all|if|stone|not|play|playing) dead\b|\bdead (?:body|bodies|man|men|woman|girl|boy|guy|people|person|wife|husband|brother|sister|father|mother|son|kids?|dog|cat|animals?|or alive|meat|already)\b`, 'ölü / ölmüş']
    ],
    flat: [
      [rule`\bflat (?:tires?|tyres?|batter(?:y|ies))\b|\b(?:got|have|had|get|getting|changing|fix|change|fixing) (?:a|the|your|that) flat(?:${END}| on (?:the (?:highway|road|way|freeway|interstate|bridge)|my way|route)\b)|\b(?:tires?|tyres?)(?:'s)? (?:${BE} |went )?flat\b`, 'patlak / inik'],
      [rule`\b(?:rents?|rented|renting|buy|bought|shared?|sharing|small|my|your|his|her|our|their|council|london|empty|new|entire) ${DET}flats?\b(?! (?:on|out|feet|foot|stomach)\b)|\bflat (?:mate|hunting)\b|\b(?:a|the|this|that) flat in\b|\b(?:to|at|in|from|of) (?:the|a) flat${END}`, 'apartman dairesi'],
      [rule`\b(?:beer|soda|champagne|coke|pop|drink)(?:'s)? (?:${BE} |has gone |went |goes |gone )?flat\b|\bgone flat\b|\bflat (?:beer|soda|champagne)\b`, 'gazı kaçmış'], [rule`\bflat (?:no|refusal|denial)\b|\bdown flat\b|\bflat out\b`, 'kesin / düpedüz'], [rule`\b(?:seconds|minutes|hours) flat\b`, 'topu topu'],
      [rule`\b(?:lie|lay|lying|land|stomach|chest|surface|ground|roof|earth|belly) (?:${BE} )?(?:down )?flat\b|\bflat (?:on (?:my|your|his|her|the (?:ground|floor|table|bed))|against|screen|surface|stomach|earth|feet|land|rock|shoes|nose|chest)\b`, 'düz']
    ],
    rough: [
      [rule`\brough (?:draft|estimate|idea|sketch|guess|cut|copy|plan|outline|translation|count|version)\b`, 'kabataslak / tahmini'], [rule`\b(?:seas?|ocean|waters?|waves)(?:'s)? (?:${BE} |gets? |got )?(?:really |pretty |very |so |a little |too )*rough\b|\brough (?:seas?|waters?)\b`, 'dalgalı (deniz)'],
      [rule`\b(?:hands?|skin|surface|wood|edges?|beard|fabric|wall|bark|tongue)(?:'s)? (?:${BE} |feels? )?(?:really |pretty |very |so |a little |too )*rough\b|\brough (?:hands|skin|surface|edges|wood|bark|fabric|terrain)\b`, 'pürüzlü'],
      [rule`\brough with\b|\bplay(?:s|ing|ed)? (?:too |so |a little )?rough\b|\brough (?:sex|play|him up|her up|me up)\b`, 'sert / kaba'],
      [rule`\brough (?:day|night|week|month|year|time|times|patch|start|morning|couple of|few|going|spot|road|stretch|shift|childhood|life|trip|ride|game|one|break|breakup|divorce|end)\b|\b(?:it's|it's been|that's|been|must be|must have been|sounds|things (?:are|got|get)|it was) (?:really |pretty |very |so |kinda |a little |kind of |too )*rough\b(?! (?:idea|estimate|draft|on|edges|hands|surface)\b)`, 'zorlu / çetin']
    ],
    tight: [
      [rule`\btight (?:schedule|budget|deadline|spot|race|corner|money|quarters)\b|\b(?:money|time|budget|cash|things|schedule|funds)(?:'s)? (?:${BE} |got |gets )?(?:really |pretty |very |so |a little |too |kind of |kinda )*tight\b`, 'sıkışık / kısıtlı'],
      [rule`\b(?:jeans|pants|dress|shirt|shoes|skirt|suit|clothes|collar|tie|waist|sweater|t-shirt|boots|belt)(?:'s)? (?:${BE} |feels? |looks? )?(?:a little |a bit |way |too |so |really |very |pretty |kind of )*tight\b|\btight (?:jeans|pants|dress|shirt|shoes|skirt|clothes|sweater|t-shirt|fit|space|squeeze)\b|\btoo tight\b`, 'dar / sıkı'],
      [rule`\b(?:hold|hang|hold on|hang on|sit|sleep|shut|closed|squeeze|buckle up|real|eyes|(?:hold|tie|hug|squeeze) ${OBJ}) (?:real |really |so |very |nice and )?tight(?:er)?\b|\btight (?:grip|hug|knot|group|family|friends|security|leash)\b`, 'sıkı / sıkıca']
    ],
    wild: [
      [rule`\bwild (?:animals?|dogs?|horses?|boars?|cats?|beasts?|flowers?|mushrooms?|pigs?|turkeys?|birds?|wolves|rice|berries|bears?|creatures?|west)\b|\b(?:in|into) the wild\b`, 'vahşi / yabani'], [rule`\bwild (?:guess|stab)\b`, 'rastgele / kafadan'],
      [rule`\b(?:go|goes|going|went|gone|crowd|drive|drives|driving|drove) (?:${OBJ} )?wild\b|\bwild (?:party|parties|nights?|ideas?|ride|child|imagination|weekend|time|thing|story|stories|sex|side|crowd|kid|theory|accusations?|about)\b|\b(?:${BE}|so|pretty|really|too|run|running|ran|being|get|got) wild\b`, 'çılgın / kontrolsüz']
    ],
    lost: [
      [rule`(?:^|[^\w\s'-]\s*|\b(?:to|and|just) )get lost(?=\s*(?:[!.]|$))`, 'defolmak / kaybolmak'],
      [rule`\blost ${DET}(?:dog|cat|child|boy|girl|kid|souls?|sheep|luggage|city|ark|world|property|puppy|art|generation|tribe|civilization|treasure)\b(?<=\b(?:a|the|our|my|your|his|her|their|this|that|of|some) lost [a-z]+)|\blost and found\b`, 'kayıp'],
      [rule`\b(?:${BE}|gets?|got|getting|completely|totally|hopelessly|so|seem|look|looked|looks|feel|feeling|felt) (?:(?:a little|all|so|completely|totally|just|hopelessly|really|still|not|you|we|i|they|he|she) )*lost(?=\s*(?:[^\w\s'-]|$)| (?:in|on|without|and|here|out|again|at|for|or|because|when|if)\b)`, 'kaybolmuş / yolunu şaşırmış'],
      [rule`\blost (?:my|your|his|her|the|a|it|him|them|our|their|some|all|that|this|so|too|control|touch|track|consciousness|weight|power|contact|count|interest|sight|\d+|two|three|five|ten|everything|something|someone|everyone|both|another|every|much|many)\b`, 'kaybetmek']
    ],
    pull: [
      [rule`\bpull(?:s|ed|ing)? (?:me |him |her |us |you |them )?over\b`, 'kenara çekmek (arabayı)'], [rule`\bpull(?:s|ed|ing)? ${DET}(?:guns?|knife|weapon|pistol|blade)\b`, 'çekmek / çıkarmak (silah)'],
      [rule`\bpull(?:s|ed|ing)? ${DET}(?:stunts?|pranks?|tricks?|crap|stuff|something|anything|fast one|job)\b`, 'çevirmek (numara, iş)'], [rule`\b(?:gravitational|magnetic) pull\b`, 'çekim gücü']
    ],
    push: [
      [rule`\bpush(?:es|ed|ing)? (?:(?:the|that|this|any|a|those|all|right|wrong|red|panic) )*(?:buttons?|doorbell|bell|switch|start|play|reset)\b`, 'basmak (düğmeye)'],
      [rule`\bdon't push (?:it|your luck)\b|\bpush(?:es|ed|ing)? (?:yourself|myself|himself|herself|too (?:hard|far)|(?:me|him|her|you|us|them) (?:to|too|into (?!the|a)))\b`, 'zorlamak / üstüne gitmek'],
      [rule`\bpush\b[^.!?]*[.!]\s*(?:push|breathe|i can see the head)|\b(?:breathe|baby|contraction|head)\b[^.!?]*[.!,]\s*push\b|\bone (?:more|big|last) push\b`, 'ıkınmak / son gayret']
    ],
    throw: [
      [rule`\bthr(?:ow|ows|ew|owing|own) (?:${OBJ} )?${DET}(?:(?:surprise|birthday|dinner|baby|bridal|costume|wild|best) )*(?:party|parties|bash|shower|reception)\b`, 'düzenlemek / vermek (parti)'], [rule`\bthr(?:ow|ows|ew|owing) ${DET}(?:fit|tantrum)\b`, 'kriz geçirmek / tepinmek']
    ],
    hang: [
      [rule`\bhang(?:ed)? (?:him|her|them|me|you|himself|herself)\b(?! (?:up|out)\b)|\bhanged\b`, 'asmak (idam)'],
      [rule`\bh(?:ang|angs|anging|ung) (?:up )?${DET}(?:coats?|jacket|pictures?|painting|lights|clothes|laundry|hat|sign|curtains|stockings|wreath|ornament|shirt|poster|portrait)\b|\b(?:hanging|hung|hangs) (?:on|over|from|in|above|upside down|there|off|by)\b`, 'asmak / asılı durmak'],
      [rule`\bhang(?:s|ing)? (?:with|around|here|together)\b`, 'takılmak / vakit geçirmek']
    ],
    count: [
      [/\bCount (?=[A-Z][a-z]{2})/, 'Kont'],
      [rule`\b(?:every|it|that|this|what|who|really|doesn't|does|don't|didn't|he|she|minute|second|day|moment|vote|still|hardly|they) (?:(?:that|really|even|it|this|still|all|only) )?counts?(?=\s*(?:[^\w\s'-]|$)| (?:as|for|now|most|is|when|if)\b)`, 'geçerli olmak / önemli olmak'],
      [rule`\bcounts? of (?:murder|assault|robbery|fraud|theft|manslaughter|perjury|kidnapping|rape|[a-z]+ing)\b`, 'suçlama (maddesi)'], [rule`\b(?:body|blood|head|white|cell|sperm|pollen|platelet|final|vote|calorie) counts?\b|\bon the count of\b`, 'sayım / sayı'],
      [rule`\bcount(?:s|ed|ing)? (?:to|the|your|my|his|her|them|it|backwards?|down|sheep|up|with me|from|all|money|cards|votes|how many|every|heads|again|out loud)\b|\b(?:i|we|you) counted\b`, 'saymak']
    ],
    spare: [
      [rule`\bspare (?:keys?|tires?|parts?|bedroom|rooms?|set|pair|batter(?:y|ies)|clothes|bed|blanket|bulbs?|cell|phone|uniform|glasses)\b|\b(?:a|the) spare${END}`, 'yedek / fazladan'], [rule`\bspare time\b`, 'boş (zaman)'], [rule`\bspare (?:change|cash)\b`, 'bozuk (para)'],
      [rule`\bspare (?:me|us) (?:the|your|all)\b`, 'esirgemek / anlatmamak'], [rule`\bspar(?:e|es|ed|ing) (?:${OBJ} )?(?:(?:my|your|his|her|their|our|the) )*(?:life|lives|children|child|family|people|feelings|embarrassment|pain|humiliation)\b|\bspared? (?:me|us|him|her|them)${END}`, 'canını bağışlamak / esirgemek'],
      [rule`\b(?:can|could|can't|couldn't) (?:you |i |we |they |he |she )?(?:even |possibly )?spare\b|\bto spare\b|\bspare (?:me|us) (?:a|some|five|ten|two)\b`, 'ayırmak / vermek']
    ],
    afford: [
      [rule`\bafford to (?!(?:buy|pay|rent|eat|send|live|keep|hire|fix|feed|go|move|travel|stay|heat|repair|retire|put|get|own|have|give|see|support|drive|fly|build|do (?:it|that|this)|take (?:him|her|them|you|us|care|a (?:vacation|trip|cab|taxi)))\b)[a-z]|\bafford (?:(?:a|an|any|another|more|the|that|to have) )*(?:mistakes?|scandals?|delays?|leaks?|risks?|wars?|distractions?|enemies|trouble|slip-?ups?)\b`, 'göze alabilmek'],
      [rule`\bafford (?:a|an|the|my|your|this|that|these|those|his|her|their|our|one|two) ${ANY}(?:lawyers?|cars?|house|apartment|place|rent|doctors?|medicine|flat|hotel|tickets?|ring|dress|suit|college|school|tuition|food|babysitter|nanny|vacation|bike|phone|shoes|bills?|treatment|surgery|drinks?|dinner|meal|room|one|trip|gifts?|presents?|insurance)\b|\bafford (?:rent|food|medicine|college|it|to (?:buy|pay|rent|eat|hire|send|feed|live))\b`, 'parası yetmek / maddi gücü yetmek'],
      [rule`\bafford(?:s|ed|ing)?\b`, 'parası yetmek / göze alabilmek']
    ],
    bother: [
      [rule`\b(?:don't|didn't|not|why|never|doesn't|wouldn't|won't|even|no need to|shouldn't) (?:even |you |he |they |i |we )?bother(?:ed)?(?=\s*(?:[^\w\s'-]|$)| (?:to|with|[a-z]+ing|about|at all)\b)|\bcan't be bothered\b|\bbother(?:ed)? to\b`, 'zahmet etmek / uğraşmak'],
      [rule`\bbother(?:s|ed|ing)? (?:you|me|him|her|us|them|my|your|his|people|anyone|anybody|someone|the|that|a)\b|\b(?:sorry|hate|mean|don't want|didn't mean) to bother\b|\bbothering\b`, 'rahatsız etmek']
    ],
    figure: [
      [rule`\bfigur(?:e|es|ed|ing) (?:(?:it|that|this|something|things|him|her|them|everything|you|me|us) )?(?:all )?out\b`, 'çözmek / anlamak'],
      [rule`\b(?:i|we|you|he|she|they|just|always|i'd|never|must have|had) (?:just |kind of |sort of |always |have )?figured?(?= (?:you|he|she|it|we|they|i|that|if|the|this|there|maybe|since|as much|(?:you|he|she|it|we|they)'(?:d|s|re)|someone|somebody|what|why|on|your|my)\b|\s*(?:[^\w\s'-]|$))`, 'düşünmek / tahmin etmek'],
      [rule`\b(?:that|it) figures\b|(?:^|[^\w\s'-]\s*)figures(?=[.!])`, 'belliydi / şaşırmadım'], [rule`\b(?:great|nice|perfect|her|full|beautiful|slim|your|hourglass|girlish|gorgeous|my) figure(?=\s*(?:[^\w\s'-]|$)| (?:for|like)\b)`, 'vücut / endam'],
      [rule`\b(?:six|five|seven|four|eight|sales|these|those|exact|ballpark|double|official|round) figures?\b`, 'rakam / sayı'], [rule`\b(?:father|mother|public|authority|historical|political|parental|tragic|key|important|central|religious|leading) figures?\b`, 'kişi / önemli kimse'],
      [rule`\b(?:dark|shadowy|lone|tall|hooded|mysterious|cloaked|masked) figures?\b`, 'karaltı / siluet']
    ],
    bet: [
      [rule`\byou bet(?=\s*(?:[.!,]|$)| (?:i|we|he|she|it|they|your)\b)`, 'elbette / kesinlikle'], [rule`\bbet(?:s|ting)? (?:on|against|it all|everything|\$|\d+|a (?:dollar|hundred|thousand|million)|ten|twenty|fifty)\b`, 'bahis oynamak'], [rule`\b(?:best|safe|safest|better|good) bet\b`, 'en iyi seçenek'],
      [rule`\bi(?:'ll|'d| would|'m willing to)? bet\b`, 'eminim / bahse girerim'], [rule`\b(?:a|the|this|that|lost|won|win|lose|place|placed|make|made|our|your|my|his|take|taking|any|all|no more|side) bets?\b|\bbets are off\b|\b(?:wanna|want to) bet\b`, 'bahis / iddia']
    ],
    case: [
      [rule`\bin case (?:of|you|he|she|i|we|they|it|something|anything|there|the|anyone|someone)\b|\bjust in case\b`, 'ihtimaline karşı / olursa'], [rule`\bin (?:that|any|either|which|my|your|his|each|most|some) cases?\b|\b(?:that's|if that's|is that|that is|it's|be|such is|not) (?:not )?the case\b`, 'durum'],
      [rule`\bcases? of (?:beer|wine|champagne|scotch|whiske?y|vodka|soda|water|bourbon)\b`, 'kasa (içki)'], [rule`\b(?:violin|guitar|cigarette|display|pillow|glass|gun|jewelry|carrying|trophy|cello|trumpet|phone|glasses|makeup|pencil|metal|leather) cases?\b`, 'kutu / kılıf'], [rule`\b(?:worst|best)[- ]case\b`, 'ihtimal'],
      [rule`\b(?:murder|court|cold|criminal|homicide|missing persons?|open-and-shut|custody|kidnapping|rape|robbery|open|solve|solved|solving|crack|cracked|close|closed|closing|reopen|reopened|win|won|lose|lost|working|work|on the|on this|on that|on a|handle|handling|off the|off this|big|biggest|federal|strong|have a|have no|got a|make a|build a|building a|against|first|this|my|our) ${DET}cases?\b(?! (?:of|scenario)\b)|\bcase (?:is closed|closed|dismissed|against|files?|number|is dismissed)\b|\b(?:detective|lawyer|attorney|judge|jury|prosecutor|trial|evidence|witness|suspect|murder)\b[^.!?]*\bcases?\b`, 'dava / vaka / dosya'],
      [rule`\b(?:a|another|the|one|serious|bad|rare|severe|mild|first|known|classic|clear) ${ANY}cases? of\b`, 'vaka / örnek']
    ],
    court: [
      [rule`\b(?:tennis|basketball|squash|volleyball|badminton|racquetball|handball) courts?\b|\bcourtside\b|\bon the court\b`, 'kort / saha'], [rule`\bfood court\b`, 'yemek katı'], [rule`\b(?:king's|queen's|royal|emperor's) court\b|\bcourt jester\b`, 'saray'],
      [rule`\b(?:in|to|out of|supreme|federal|district|family|traffic|criminal|civil|juvenile|high|small claims|the|this|open|appeals|superior|night|county) courts?\b|\bcourt (?:order|date|house|case|hearing|room|martial|appointed|of law|finds|is now|will|records|reporter|appearance|orders|costs|clerk|tomorrow)\b`, 'mahkeme']
    ],
    order: [
      [rule`\bin order (?:to|for|that)\b`, '-mek için / amacıyla'], [rule`\bout of order\b`, 'bozuk / arızalı'], [rule`\b(?:restraining|court|protection|protective|deportation|gag|eviction|extradition) orders?\b`, 'mahkeme kararı'],
      [rule`\b(?:alphabetical|chronological|numerical|reverse|proper|random) order\b|\bin (?:that|this|any|what|the right|the wrong) order\b|\border of (?:business|events|the day)\b|\bin order${END}`, 'sıra / düzen'],
      [rule`\blaw and order\b|\b(?:public|social|new world|natural|restore|restored|maintain) order\b|\border in (?:the|this|my) court\b|\border[,!] order\b`, 'düzen / asayiş'],
      [rule`\border(?:s|ed|ing)? (?:(?:us|me|you|him|her|for|in) )?${DET}${ANY}(?:pizza|food|room service|service|drinks?|coffee|beers?|wine|dessert|chinese|thai|takeout|take-out|breakfast|lunch|dinner|steak|burgers?|fries|salad|soup|fish|chicken|sandwich|books?|champagne|cake|flowers|something|online)\b|\b(?:ready|like|want|going|wanna|care) to order\b|\b(?:take|took|taking|place|placed|cancel|cancelled|canceled) (?:(?:your|my|an|the|our|his|that|their) )+orders?\b|\bwhat (?:did|would|will|are) (?:you|we|they|he|she) (?:like to |want to )?order\b|\b(?:side|rush|mail) order\b|\border(?:'s| is) (?:up|ready|coming)\b`, 'sipariş (vermek)'],
      [rule`\border(?:s|ed|ing)? (?:me|you|him|her|us|them|my|your|his|the (?:men|attack|evacuation|execution|hit|strike|troops|police)|an (?:attack|evacuation|investigation|autopsy))\b|\b(?:under|follow|following|followed|take|takes|taking|give|gives|giving|gave|given|doctor's|disobey|disobeyed|disobeying|obey|obeying|have|had|got|strict|direct|my|your|his|her|their|marching|standing|those|these) orders\b|\b(?:that's|it's|is that|was|is|a direct) (?:an )?order\b|\bby order of\b|\border to (?:fire|shoot|attack|kill|evacuate|withdraw|execute|retreat)\b`, 'emir / emretmek']
    ],
    sentence: [
      [rule`\b(?:finish|finished|finishing|complete|completing|read|write|wrote|written|say|said|last|next|first|second|whole|entire|full|middle of a|start(?:ed|ing)? a|end(?:ed|ing)? a|same|opening|run-on|in a) ${DET}(?:of )?${DET}sentences?\b`, 'cümle'],
      [rule`\b(?:life|death|prison|jail|light|years?|month|reduced|suspended|serv(?:e|ing|ed)|maximum|minimum|mandatory|harsh|lenient|stiff|carry out) ${DET}sentences?\b|\bsentenc(?:ed|ing)\b|\bsentence (?:him|her|you|them|me|of \d)\b|\b(?:judge|jury|court)\b[^.!?]*\bsentences?\b`, 'ceza / hüküm']
    ],
    term: [
      [rule`\b(?:speaking|good|bad|friendly|intimate|first-name|better|best of) terms\b`, 'ara / ilişki'], [rule`\bc(?:ome|omes|ame|oming) to terms\b`, 'kabullenmek'],
      [rule`\b(?:medical|legal|technical|scientific|clinical|correct|proper|latin|preferred|derogatory|slang|military) terms?\b|\bterm for\b|\bin (?:layman's|simple|simpler|plain|other) terms\b`, 'terim / ifade'], [rule`\b(?:long|short)[- ]term\b`, 'vade / süre'],
      [rule`\b(?:my|your|his|her|our|their|these|those|the|new|surrender) terms${END}`, 'şart / koşul'],
      [rule`\b(?:second|first|third|school|spring|fall|autumn|summer|presidential|full|next|jail|prison|end of|another|four-year|six-year) term\b|\bterm (?:starts|ends|paper|in office|limits|is over)\b`, 'dönem / süre']
    ],
    board: [
      [rule`\b(?:school|review|parole|executive|advisory|medical|zoning|co-op|disciplinary|editorial) board\b|\bboard (?:of (?:directors|trustees|education|health|governors)|meetings?|members?|room|voted|decided|approved)\b`, 'yönetim kurulu / kurul'],
      [rule`\b(?:(?:write|wrote|written|look|looking|draw|put|erase|wipe|pin|pinned)\b[^.!?]*\bboard|(?:bulletin|chalk|score|message|notice|drawing|chess|cutting|diving|circuit|ironing|game|dart) ?boards?)\b`, 'tahta / pano'],
      [rule`\b(?:on|welcome on|back on|people on|everybody on|everyone on) board\b(?! (?:games?|with)\b)`, 'içinde (gemi, uçak, araç)'], [rule`\bon board with\b`, 'hemfikir'],
      [rule`\bboard(?:ed|ing)? ${DET}(?:plane|ship|train|bus|flight|aircraft|shuttle|vessel|boat)\b|\b(?:now|start|started|passengers|are|we're|is|may now|begin) board(?:ing)?\b`, 'binmek (uçağa, gemiye)']
    ],
    line: [
      [rule`\biv line\b`, 'damar yolu'],
      [rule`\b(?:cross|crossed|crosses|crossing|over|draw|drew|drawn) (?:a|the|that|this) line\b|\bout of line\b|\b(?:fine|thin) line\b`, 'sınır'],
      [rule`\b(?:wait|waiting|waited|stand|standing|stood|back|front|end|next|first|get|cut|cutting) (?:in|of the) line\b|\blong line${END}|\bline (?:outside|around the block)\b`, 'sıra / kuyruk'],
      [rule`\b(?:phone|telephone|other|land|private|secure) lines?\b|\bon line (?:one|two|three|four|five|\d)\b|\bhold the line\b|\bon the line${END}|\bline(?:'s| is| was| went) (?:dead|busy|secure|open)\b`, 'telefon hattı'],
      [rule`\b(?:forgot|forget|forgets|learn|learned|learning|know|knows|knew|remember|memorize|memorized|run|read|rehearse|say|practice) (?:my|your|his|her|the|their|our|these) lines\b`, 'replik'],
      [rule`\b(?:pick-?up|chat-?up|cheesy|corny) lines?\b`, 'tanışma lafı'], [rule`\b(?:bus|subway|train|red|blue|green|metro|tram|railway) line\b`, 'hat (ulaşım)'], [rule`\b(?:finish|finishing|starting|goal|foul) line\b`, 'çizgi'],
      [rule`\bdrop (?:me|us|him|her) a line\b`, 'kısa mesaj'], [rule`\b(?:front|enemy|battle) lines?\b`, 'cephe'], [rule`\blines? of (?:work|business)\b`, 'iş kolu / meslek']
    ],
    ground: [
      [rule`\b(?:flights?|planes?|aircraft|fleet|pilots?|helicopters?|choppers?|jets?)\b[^.!?]*\bgrounded\b|\bground(?:ed|ing)? ${DET}(?:flights?|planes?|aircraft|fleet)\b`, 'uçuşu yasaklamak'],
      [rule`\b(?:${BE}|get|got|gets) (?:so |still |both |totally )?grounded\b|\bgrounded for\b|\bground (?:him|her|you|me|them) for\b`, 'cezalı (dışarı çıkması yasak)'],
      [rule`\bgrounds? for\b|\bon ${DET}(?:medical |legal |moral |religious |humanitarian |what |compassionate )?grounds\b|\b(?:no|any|sufficient|legal|enough) grounds\b`, 'gerekçe / dayanak'],
      [rule`\b(?:hunting|burial|school|palace|fair|hospital|castle|training|stomping|camp|breeding|neutral|the) grounds\b`, 'arazi / alan'], [rule`\bcommon ground\b`, 'ortak nokta'], [rule`\bground (?:floor|level)\b`, 'zemin'],
      [rule`\bground (?:beef|meat|chuck|turkey|pork|lamb|coffee|pepper|cinnamon|glass)\b|\bfreshly ground\b`, 'çekilmiş / öğütülmüş'], [rule`\b(?:stand|stood|hold|held|holding|standing) (?:your|my|his|her|our|their) ground\b`, 'yer (geri adım atmamak)'],
      [rule`\b(?:on|to|off|from|under|into|in|hit|hits|hitting|above|below|touch|cover|frozen|cold|holy|wet|sacred|higher|high|solid|dry) (?:the |this |that )?ground\b(?! (?:rules|floor|beef|zero|control|crew|troops|forces|team)\b)`, 'yer / toprak']
    ],
    field: [
      [rule`\bfield trips?\b`, 'okul gezisi'], [rule`\b(?:magnetic|gravitational|force|electric|energy|electromagnetic) fields?\b|\bfield of (?:vision|view)\b`, 'alan'],
      [rule`\b(?:football|soccer|baseball|playing|ball|sports|athletic|practice|hockey|level playing) fields?\b|\b(?:on|off) the field\b|\bfield goal\b`, 'saha'],
      [rule`\b(?:corn|wheat|potato|cotton|rice|oil|poppy|muddy|farmer's|mine|green|barley|tobacco|empty) ?fields?\b|\bfields? of (?:flowers|wheat|corn|grass|poppies|daisies|barley|clover|hay|sunflowers)\b|\b(?:cows?|horses?|sheep|tractor|crops?|farm|farmers?|harvest|plow|plowing|goats?)\b[^.!?]*\bfields?\b|\bin the fields\b`, 'tarla / kır'],
      [rule`\bfield (?:agents?|office|work|tests?|experience|operatives?|team|medic|hospital|reports?|training|surgeon|commander)\b|\b(?:agents?|operatives?|officers?|men|years|experience|time|back|soldiers|working) in the field\b`, 'saha (görev yeri)'],
      [rule`\bin (?:my|your|his|her|our|their|this) (?:own |chosen |particular )?field\b|\b(?:medical|legal|scientific|academic|chosen) field\b|\bfield of (?:medicine|study|expertise|science|law|research|work|psychology|physics|genetics)\b|\b(?:expert|leader|pioneer|best|top|others?|people) in (?:the|his|her|your|my|their|this) field\b`, 'alan / uzmanlık']
    ],
    plant: [
      [rule`\bplant(?:ed|ing|s)? ${DET}${ANY}(?:evidence|guns?|bugs?|bombs?|drugs|weapon|knife|explosives?|devices?|dope|microphones?|camera|money|stuff)\b|\b(?:was|were|been|being|be|got) planted\b(?! (?:by|here|there|in the (?:garden|yard|ground|spring|fall))\b)|\b(?:somebody|someone|who|cops?|they|you) planted (?:it|that|this|them)\b`, 'gizlice yerleştirmek'],
      [rule`\bplant(?:ed|ing|s)? ${DET}${ANY}(?:trees?|flowers?|roses|seeds?|garden|corn|vegetables|potatoes|crops?|bulbs|beans|tomatoes|grass|wheat|bush(?:es)?|tulips|daisies|herbs|rice|cotton)\b`, 'dikmek / ekmek'],
      [rule`\b(?:power|nuclear|chemical|manufacturing|car|steel|processing|treatment|assembly|auto|packing|sewage|bottling|cement|munitions|aircraft) plants?\b|\bplant (?:manager|closed|workers?|foreman|closing|shut|is (?:closing|shutting))\b|\bwork(?:s|ed|ing)? (?:at|in|for|down at) (?:a|the) plant\b`, 'fabrika / santral'],
      [rule`\b(?:house|potted|poisonous|exotic|rare|plastic|tropical|medicinal|indoor|flowering|marijuana|pot|tomato) plants?\b|\bwater(?:s|ed|ing)? ${DET}plants?\b|\b(?:my|your|her|his|the|these|those|some|of|and) plants\b(?! (?:evidence|manager)\b)|\bplants (?:and|are|need|grow|die)\b`, 'bitki / çiçek']
    ],
    issue: [
      [/\bissues? of (?:the |this |that |your )?(?:[A-Z][a-z]+|magazine|paper|journal)/, 'sayı (dergi)'], [rule`\b(?:latest|current|back|swimsuit|anniversary|collector's|[a-z]+'s|january|february|march|april|may|june|july|august|september|october|november|december) issues?${END}`, 'sayı (dergi)'],
      [rule`\b(?:standard|army|police|government|military|gi)[- ]issue\b`, 'standart (donanım)'],
      [rule`\bissu(?:ed|ing)\b|\bissues? (?:a|an|the|you|him|her|them|any|new) ${ANY}(?:warrants?|statements?|apology|orders?|warnings?|tickets?|press|badge|weapons?|challenge|passports?|permits?|licen[sc]es?|refund|checks?|recall|alert|subpoenas?|bulletin|summons)\b`, 'çıkarmak / vermek (resmî)'],
      [rule`\b(?:big|bigger|real|trust|health|major|main|family|anger|daddy|commitment|personal|an|the|this|that|another|only|serious|abandonment|legal|technical|medical|no|at|control|political|sensitive|moral|security|body|have|has|had|got|these|those|some|any|your|my|his|her|our|their|side|important|mental|money|intimacy|separate|whole|with|of|other|few) issues?\b`, 'sorun / mesele']
    ],
    state: [
      [rule`\bstate (?:your|his|her|the|my) (?:name|business|purpose|full|case|nature|reasons?|occupation|emergency|terms|obvious|facts)\b|\bstated (?:that|in|clearly|he|she|earlier|for|your|his|her)\b|\bstates (?:that|clearly|here)\b|\b(?:as|clearly|just|already|previously|i|he|she|you) stated\b|\bthe (?:law|contract|report|will|letter|rules?|policy|constitution) states\b`, 'belirtmek / söylemek'],
      [rule`\bstate of (?:mind|shock|affairs|emergency|panic|war|grace|confusion|denial|the|being|play|consciousness|things|undress|euphoria|readiness|alert|siege|decay|bliss|health|nature)\b|\b(?:mental|emotional|present|natural|fragile|vegetative|solid|liquid|physical|sorry|terrible|weakened|unconscious|altered|catatonic|dreamlike|drunken|delicate|agitated|critical|bad|constant) state\b|\bin (?:his|her|my|your|no|such a|quite a|their) state${END}|\bin no state\b`, 'hâl / durum'],
      [rule`\b(?:head|heads|secretary|enemy|ward|matters?|affairs|secrets|church and|separation of church and) (?:of )?(?:the )?state\b|\b(?:police|welfare|islamic|deep|rogue|nation) state\b|\bstate (?:secrets?|department|visit|funeral|banquet|dinner|security|property)\b|\bthe state (?:vs?\.?|versus|against|calls|rests|pays|wants)\b`, 'devlet'],
      [rule`\bstates\b|\b(?:another|home|every|each|neighboring|golden|different|sunshine|which|any|(?:leave|leaving|left|flee|fled|fleeing|skip|skipped|out of|across|around|throughout|enter|entered|cross|crossed) (?:the|this|that)|(?:the|this) (?:entire|whole)) state\b(?! of\b)|\bstate (?:police|troopers?|lines?|prison|pen|penitentiary|capital|fair|senators?|university|championships?|college|school|parks?|laws?|tax|taxes|attorney|attorney's|hospital|legislature|highway|border|champions?|champs|budget|courts?|supreme|governor|representative|finals|senate|licen[sc]e|patrol|lottery|board|bird|flower)\b`, 'eyalet']
    ],
    party: [
      [rule`\b(?:search|rescue|hunting|landing|boarding|scouting|war|raiding|shore|away) part(?:y|ies)\b|\bpart(?:y|ies) of (?:one|two|three|four|five|six|seven|eight|ten|twelve|\d+)\b|\b(?:in|rest of) (?:your|our|the|their) party\b(?= (?:tonight|is|are|will|has|have|was|were)\b|\s*\?)`, 'grup / ekip'],
      [rule`\b(?:third|guilty|injured|interested|offended|responsible|innocent|wronged|both|either|neither|opposing|aggrieved) part(?:y|ies)\b|\ball parties\b|\bpart(?:y|ies) (?:involved|concerned)\b|\b(?:a|be|no|not) party to (?:this|that|it|the|any)\b`, 'taraf'],
      [rule`\b(?:political|republican|democratic|communist|nazi|socialist|labou?r|conservative|liberal|opposition|ruling|workers'?|fascist|nationalist) part(?:y|ies)\b|\bparty (?:leaders?|members?|politics|headquarters|chairman|convention|nomination|candidate)\b`, 'parti (siyasi)'],
      [rule`\b(?:let's|gonna|wanna|going to|want to|ready to|here to|like to|love to|we|they|and) party(?=\s*(?:[^\w\s'-]|$)| (?:hard|all|like|with|tonight|every|together|until|till)\b)|\bpart(?:ying|ied)\b|\bparty (?:hard|on)${END}`, 'parti yapmak / eğlenmek'],
      [rule`\bpart(?:y|ies)\b`, 'parti / eğlence']
    ],
    company: [
      [rule`\b(?:theat(?:er|re)|ballet|dance|opera|touring) company\b`, 'topluluk (tiyatro, dans)'],
      [/\b[B-HK] [Cc]ompany\b|\b(?:Able|Baker|Charlie|Easy|Fox|Bravo|Alpha|Delta|Echo) [Cc]ompany\b|\b[Cc]ompany (?:commander|sergeant)\b/, 'bölük (askerî)'],
      [rule`\b(?:got|have|having|had|has|expecting|expect) company${END}|\b(?:got|have|having|expecting) company (?:tonight|coming|over|for dinner|tomorrow|soon)\b`, 'misafir'],
      [rule`\bkeep(?:s|ing)? [a-z]+ company\b|\bkept [a-z]+ company\b|\b(?:enjoy|enjoyed|enjoying|enjoys|like|liked|love|loved|prefer|appreciate|appreciated|miss|missed|crave) (?:(?:your|his|her|my|their|the|our|some|each other's) )*company${END}|\bthank(?:s| you)(?: so much| very much)? for (?:the|your|keeping me) company\b|\b(?:need|want|wanted|use|like|for|having) (?:some|the|a little) company${END}|\bin the company of\b|(?<!\b(?:a|the|this|that|very|an) )\b(?:good|bad|terrible|great|excellent|better|poor|charming|pleasant|delightful|lousy|polite|mixed|present) company\b|\bpart(?:ed|ing)? company\b|\bloves company\b|\btwo's company\b`, 'eşlik / arkadaşlık'],
      [rule`\bcompanies\b|\b(?:tech|shipping|insurance|phone|oil|record|pharmaceutical|publishing|production|construction|family|gas|power|electric|cable|moving|trucking|film|security|big|huge|whole|entire|new|own|a|an|the|this|that|our|my|his|her|their|parent|rival|software|drug|management|holding|shell|another|any|every|same|which|what|old|good|father's) company\b|\bcompany (?:policy|cars?|money|business|property|man|men|rules|picnic|records|meetings?|party|president|is|was|has|will|that|called|town|stock|shares|funds|name|logo|director)\b`, 'şirket']
    ],
    track: [
      [rule`\b(?:keep|keeps|keeping|kept|lose|loses|losing|lost) (?:good |better |close |all )?track\b`, 'takip'], [rule`\bin (?:his|her|my|your|their|its) tracks\b`, 'olduğu yer'],
      [rule`\b(?:on|off|right|wrong|back on|fast|same|inside) track\b(?! (?:team|meet|and|\d|one|two|three|four|five)\b)`, 'yol / gidişat'],
      [rule`\b(?:train|railroad|railway|rail|subway|tram) tracks?\b|\b(?:on|off|across|along|under|over|cross|crossed|crossing|side of) the tracks\b|\btrain\b[^.!?]*\btracks?\b`, 'ray (tren)'],
      [rule`\btrack (?:and field|team|meet|star|coach|practice|scholarship)\b|\b(?:race|running|dog) track\b|\bat the track\b|\blaps?\b[^.!?]*\btrack\b|\b(?:run|ran|runs) track\b`, 'atletizm / koşu pisti'],
      [rule`\b(?:bonus|title|backing|rhythm|vocal|favorite) tracks?\b|\b(?:album|record|song|songs|cd|band|recorded|mixtape)\b[^.!?]*\btracks?\b|\btracks? (?:on|off|from) (?:the|this|that|their|his|her|my|your) (?:[a-z]+ )?(?:album|record|cd|mixtape|tape)\b`, 'parça (müzik)'],
      [rule`\b(?:cover|covers|covered|covering|hide|hiding|animal|tire|tyre|deer|bear|wolf|fresh|needle|muddy|follow|followed|following) (?:(?:up|your|my|his|her|our|their|the|its|these|those|some) )*tracks?\b|\btracks (?:in the (?:snow|mud|sand|dirt)|lead|leading)\b`, 'iz'],
      [rule`\btracking\b|\btrack(?:ed|s)? (?:him|her|them|us|me|you|it|his|her|their|your|my|down|every|the (?:car|phone|signal|killer|suspect|money|call|package|shipment|truck))\b`, 'takip etmek / izini sürmek']
    ],
    course: [
      [rule`\bof course\b`, 'elbette / tabii ki'], [rule`\b(?:golf|race|obstacle) course\b`, 'saha / parkur'], [rule`\b(?:main|first|second|third|next|dessert|fish|three|four|five|seven)[- ]course\b`, 'tabak (yemek sırası)'],
      [rule`\b(?:on|off|change|changed|changing|set|stay the|steer|plot|plotted|reverse|alter|new|collision) (?:a |the |our )?course\b(?! (?:in|at|on|for)\b)`, 'rota / yön'],
      [rule`\b(?:take|took|taking|teach|teaches|teaching|taught|crash|college|online|english|cooking|training|history|art|evening|summer) (?:a |an |the |this |that |some )?(?:[a-z]+ )?courses?\b`, 'kurs / ders']
    ],
    about: [
      [rule`\b(?:what|how) about\b`, 'peki ya / ne dersin'], [rule`\b(?:${BE}|just|not) (?:just |all |only )?about to\b|\b(?:am|is|are|was|were) (?:i|you|we|they|he|she|it) about to\b`, '-mek üzere'],
      [rule`\babout (?:\d[\d,.]*|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|half|a hundred|a thousand|a million|a dozen|a couple of) (?:more |of |a |an )?(?:hours?|minutes?|seconds?|days?|weeks?|months?|years?|miles?|feet|foot|inches|dollars|bucks|times|pounds|o'clock|percent|blocks|kilometers|meters|p\.?m|a\.?m)\b`, 'yaklaşık / civarında']
    ],
    lot: [[rule`\ba (?:whole )?lot of\b|\blots(?: and lots)? of\b`, 'çok / bir sürü'], [rule`\b(?:parking|car|vacant|empty|trailer|abandoned) lots?\b|\b(?:in|across|behind) the lot${END}`, 'otopark / boş arsa'], [rule`\ba (?:whole )?lot\b|\b(?:thanks|quite a) lot\b`, 'çok']],
    copy: [[rule`(?:^|[^\w\s'-]\s*|-\s*|\b(?:i|we|do you|you|roger|that's a|solid|good) )copy(?: that| you)?(?=\s*(?:[^\w\s'-]|$))`, 'anlaşıldı / duyuyorum (telsiz)']],
    freeze: [[rule`(?:^|[^\w\s'-]\s*|-\s*|\bnobody )freeze(?=\s*(?:[!.,]|$)| or\b)`, 'kıpırdama!'], [rule`\bfr(?:eeze|oze|ozen|eezing) ${DET}(?:accounts?|assets|funds|cards?)\b|\b(?:accounts?|assets|funds)\b[^.!?]{0,15}\bfrozen\b`, 'dondurmak (hesabı)']],
    hand: [
      [rule`\bg(?:i|a)v(?:e|ing) (?:me|us|him|her|them|you) a hand\b|\b(?:lend|lent|lending|need|want|use) (?:me |us |him |her |them |you )?a hand\b`, 'yardım'], [rule`\ba (?:big|warm|nice) hand\b`, 'alkış'],
      [rule`\bhand(?:ed|ing|s)? (?:me|him|us|them|you|it|(?:her|over|out|in|back) (?:the|a|my|your|his|that|this|it))\b|\bhand(?:ed|ing)? over\b`, 'uzatmak / vermek']
    ],

    // Sık geçen küçük sözcükler: tek başına sözlük karşılığı yanıltır ("at all" hepsi, "have to" sahip olmak değildir)
    all: [
      [rule`${AT_ALL}`, 'hiç (at all)'],
      [rule`\ball right\b(?! angles)`, 'tamam / peki / iyi (all right)'],
      [rule`\ball over again\b`, 'baştan / yeniden (all over again)'],
      [rule`${ALL_OVER}`, 'her yerinde / her yerine (all over)'],
      [rule`\ball along\b(?! (?:the|this|that|my|your|his|her|our|their)\b)`, 'başından beri (all along)']
    ],
    at: [
      [rule`${AT_ALL}`, 'hiç (at all)'],
      [rule`${AT_FIRST}`, 'başta / ilk önce (at first)'],
      [rule`${AT_LAST}`, 'sonunda / nihayet (at last)']
    ],
    first: [[rule`${AT_FIRST}`, 'başta / ilk önce (at first)']],
    last: [[rule`${AT_LAST}`, 'sonunda / nihayet (at last)']],
    each: [[rule`\beach other\b`, 'birbirini / birbirine (each other)']],
    other: [
      [rule`\beach other\b`, 'birbirini / birbirine (each other)'],
      [rule`\bthe other (?:day|night|week|morning|evening|afternoon)\b(?! (?:of|was|is)\b)`, 'geçen (gün, gece)']
    ],
    another: [[rule`(?<!\b(?:this|that|the|every|which|no|any|last|first|next|give (?:it|him|her|me|them|us)) )\bone another\b(?! (?:day|time|one|chance|drink|round|way|look|try|shot|go|minute|hour|week|month|year|five|ten|two)\b)`, 'birbirini / birbirine (one another)']],
    up: [
      [rule`(?:\b(?:${BE}|not|rest|all|entirely|completely|totally|always|really|still|now|(?:leave|left|leaving) (?:${OBJ}|this|that|everything|the rest)|(?:is|was|isn't|wasn't) (?:it|this|that)) |(?:^|[.!?,;"-]\s*))up to (?:you|me|him|her|us|them|god|fate|(?:the|your|my|his|her) (?:judge|jury|court|captain|boss|police|doctors?|people|father|mother|parents|dad|mom|husband|wife|president|king|queen|board))\b(?! (?:neck|knees?|waist|ears|eyeballs|room|apartment|place|office|floor)\b)`, 'kararı ona ait / ona kalmış (up to you)'],
      [rule`\bwhat(?:ever|'s|'re|'ve)?\b[^.!?]*(?<!\b(?:adds?|added|adding|lives?|lived|living|looks?|looked|looking|comes?|came|go|goes|going|went|gets?|got|owns?|owned|stands?|stood|counts?|counted|runs?|ran|brings?|brought) )\bup to${END}`, 'bir işler çevirmek / yapmak (up to)'],
      [rule`\btime(?:'s| is| was) (?:almost |nearly |about )?up\b`, 'dolmuş / bitmiş (süre)'],
      [rule`\bsomething(?:'s| is| was) up(?: with\b|${END})`, 'bir terslik var (something is up)'],
      [rule`(?:^|[.!?,"-]\s*)you're up${END}`, "uyanık / sıra sende (you're up)"],
      [rule`\b(?:${BE}|(?:are|is|were|was) (?:you|he|she|they|we)|still|already|kept ${OBJ}|keeps? ${OBJ}|keeping ${OBJ}) (?:already |still )?up (?:all night|all day|late|early|past (?:my|your|his|her|our|midnight)|so late|this late|this early|half the night|since|with the baby|reading|working|waiting|thinking|worrying)\b|(?:^|[.!?,"-]\s*)(?:are you|is (?:he|she|everybody|everyone|anybody|anyone)) (?:still |already )?up${END}`, 'uyanık / ayakta']
    ],
    over: [
      [rule`\bover here\b`, 'bu tarafta / buraya (over here)'],
      [rule`\bover there\b`, 'şurada / oraya (over there)'],
      [rule`\ball over again\b`, 'baştan / yeniden (all over again)'],
      [rule`${ALL_OVER}`, 'her yerinde / her yerine (all over)'],
      [rule`(?:^|[.!?,]\s*)over(?: and out)?[.!]?\s*$`, 'tamam (telsiz konuşmasında)'],
      [rule`(?<!\b(?:come|comes|came|coming|move|moved|fly|flew|drive|drove|went|fell|fall|knocked|passed|pulled|stop|stopped|sleep|slept|stay|stayed|invite|invited) )\bover (?:an? (?:hundred|thousand|million|dozen|year|month|week|decade|century|mile|hour)|half(?: of| the| an?)|${NUM}(?: (?:hundred|thousand|million|and a half))* (?:years?|months?|weeks?|days?|hours?|minutes?|people|men|women|dollars|bucks|miles?|feet|percent|times|grand|pounds|kilos|stories|deaths|victims|kids|children|euros|degrees)|${NUM} (?:hundred|thousand|million))\b`, '-den fazla / aşkın'],
      [rule`\b(?:${BE}|game|finally|almost|nearly|not) (?:all |finally |almost |nearly |not |really |officially |just about |far from )?over(?: now| yet| already| for (?:me|you|him|her|us|them|good)| between us)?${END}|\b(?:is|are|was|were|isn't|wasn't) (?:it|this|that|we|the [a-z]+|your [a-z]+|school|class|christmas|summer) (?:all |really |finally |already |almost )?over(?: now| yet| already| between us)?${END}`, 'bitmiş / sona ermiş'],
      [rule`\bover the (?:years|weekend|summer|winter|holidays|centuries|course of|(?:past|last|next|coming|following) (?:(?:few|couple(?: of)?|several|${NUM}) )*(?:years?|months?|weeks?|days?|hours?|minutes?|decades?|century|summer|winter|weekend|night))\b`, 'boyunca / içinde'],
      [rule`(?<!\b(?:trip|trips|tripped|tripping|fell|step|stepped) )\bover the (?:phone|radio|telephone|intercom|internet)\b`, 'üzerinden (telefon, radyo)']
    ],
    off: [
      [rule`\b(?:days?|nights?|weeks?|months?|mornings?|afternoons?|evenings?|weekends?|years?|time|summers?|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|today|tomorrow|tonight|shift|christmas) off\b(?! (?:the|a|an|my|your|his|her|to|into|with|like|of|limits|duty|course|balance|and on|guard|by)\b)`, 'izinli / tatil (day off)'],
      [rule`\b(?:percent|\$?\d+%?) off\b(?! (?:the (?:road|coast|ground|map|highway)|him|her|me|them|us|you|a|his|her|my|your|duty|course)\b)|(?<!\b(?:top|bottom|other|lower|upper|right|left|back|front|better) )\bhalf off\b(?! (?:the (?:road|coast|ground|map)|him|her|me|them|us|you|a|his|my|your)\b)`, 'indirimli'],
      [rule`\b(?:deal|wedding|party|trip|mission|meeting|plan|bets?|date|engagement|truce|whole thing|operation|marriage|concert|fight|dinner|launch|raid)(?:'s| is| was| are|'re| were) (?:all |now |officially |back )?off${END}`, 'iptal / bozulmuş']
    ],
    on: [
      [rule`\b${DEVICE}(?:'s| is| are| was| were|'re) (?:still |already |always |not |back )?on${END}|\b(?:leave|left|leaving|keep|kept|with) (?:the|your|all the|my|his|her) (?:[a-z]+ )?${DEVICE} on\b|\b(?:is|are|was|were) (?:the|your|that|this|my) (?:[a-z]+ )?${DEVICE} (?:still )?on${END}|\bis (?:this|that|it|this thing|that thing) (?:thing )?(?:even |still )?on${END}`, 'açık / çalışır durumda'],
      [rule`\b(?:drinks?|dinner|lunch|breakfast|coffee|beers?|round|next one|this one|tab|meal|food|pizza|champagne|everything)(?:'s| is| are) (?:all )?on (?:me|us|the house)(?: tonight| today)?${END}`, 'benden / hesap bana ait (on me)'],
      [rule`\b(?:this|that|it)(?:'s| is| was) (?:all )?on (?:me|us|you|him|her|them)${END}`, 'hesabı ya da sorumluluğu (birine) ait'],
      [rule`(?:^|[.!?,"-]\s*)you're on${END}`, "kabul, anlaştık / sıra sende (you're on)"],
      [rule`(?:^|[.!?,"-]\s*)(?:(?:okay|ok|yeah|yes|sure|relax|don't worry),? )?(?:i'm|we're|already|get(?:ting)? right|i'm right|i'll get right) on it${END}`, 'ilgileniyor / hallediyor (on it)'],
      [rule`\bfrom (?:then|here|there|this (?:day|moment|point)|that (?:day|moment|point)) on\b`, 'itibaren / sonra (from … on)']
    ],
    in: [[rule`(?:^|[.!?,;"-]\s*)(?:(?:okay|ok|fine|all right|alright|yes|yeah|hell yeah|so|then|and|well),? )*(?:i'm|we're|you're|are you(?: guys| two| all)?) (?:all |still |so |totally )?in(?: or out)?${END}`, 'var, katılıyor / içeri girmiş (in)'], [rule`\b(?:count|deal) ${OBJ} in\b`, 'dâhil (count me in)']],
    after: [
      [rule`\b(?:i'm|you're|he's|she's|we're|they're|who's|(?:somebody|someone|everybody|everyone|nobody|no one)(?:'s| is)|(?:he|she|who) (?:is|was)|(?:they|we|you|cops|police|men|guys|people|feds|mob) (?:are|were)|(?:is|was) (?:he|she)|(?:are|were) (?:they|you|we)) (?:really |still |always |not |only |just |all |also )?after (?:${OBJ}|something|revenge|blood|(?:my|your|his|her|our|the) (?:money|diamonds?|truth|gold|files?|map|treasure|reward|girl|kid|ring|same thing))${END}|\bwhat(?:ever)? (?:(?:is|are|was|were) )?(?:he|she|they|you|we|he's|she's|they're|you're|we're) (?:really |is |are )?after${END}|\bwhat(?:'s|'re) (?:he|she|they|you) (?:really )?after${END}`, 'peşinde'],
      [rule`(?:^|[.!?"]\s*)(?:no,? |please,? )?after you${END}`, 'önce siz buyurun (after you)']
    ],
    through: [[rule`\b(?:i'm|we're|you're|he's|she's|they're|are (?:we|you|they)|am i|were|are|almost|was) through(?: with (?!the (?:door|window|wall|crowd|roof|other|back)\b)|(?: here)?${END})`, 'bitirmiş / işi bitmiş']],
    down: [
      [rule`\b(?:come|came|coming|went|go|going|${BE}) down with (?:(?:the|a|an|some|some sort of|some kind of) )?(?:[a-z]+ )?(?:flu|cold|fever|pneumonia|something|bug|virus|malaria|chicken pox|measles|food poisoning|sickness|illness|disease)\b`, 'hastalanmış / yatağa düşmüş'],
      [rule`\b(?:i'm|we're|are you|totally|you're) down (?:for|with) (?:that|it|this|whatever|anything|some)\b`, 'var / hazır (down for)']
    ],
    out: [
      [rule`\b(?:${BE}|so|and) out of here\b`, 'buradan gidiyor (out of here)'],
      [rule`(?<!\b(?:fall|falls|fell|fallen|falling) )\bout of (?:love|spite|pity|curiosity|respect|fear|habit|desperation|kindness|guilt|jealousy|boredom|anger|necessity|loyalty|courtesy|politeness)\b`, '-den dolayı / yüzünden (out of)'],
      [rule`\b(?:${BE}|we|i|are we|all|fresh|almost|completely|nearly|totally) out of (?:time|gas|money|ammo|food|water|milk|coffee|air|options|luck|ideas|bullets|sugar|beer|fuel|patience|oxygen|eggs|cash|wine|paper|toilet paper|excuses|chances|bread|power|juice)\b`, 'bitmiş / tükenmiş (out of)']
    ],
    of: [
      [rule`(?<!\b(?:change|matter|changes) )\bof course\b`, 'elbette / tabii ki (of course)'],
      [rule`\bbecause of\b`, 'yüzünden / nedeniyle (because of)'],
      [rule`\binstead of\b`, 'yerine (instead of)'],
      [rule`\b(?:thinks?|thinking|thought|hears?|heard|hearing|dreams?|dreamed|dreamt|dreaming|speak|speaking|talk|talking|aware|accused?|proud|afraid|scared|terrified|ashamed|jealous|tired|fond|capable|guilty|suspicious|convinced|reminds? ${OBJ}|reminded ${OBJ}) of\b`, '-den, -i, ile (önceki söze göre)'],
      [rule`\b(?:one|two|three|four|five|some|any|none|most|many|half|few|several|neither|either|hundreds|thousands|which) of (?:them|us|you|these|those|the|my|your|his|her|our|their|it|that|this)\b`, '-den / içinden (of)']
    ],
    for: [[rule`\bfor (?:(?:an?|about|around|almost|over|the (?:last|past|next|whole|rest of)|more than|less than|nearly|at least|only|just|like|another|many|several|some|few|couple of|couple|all (?:these|those)|so|too|very|quite|that|good|whole|solid|full|(?:my|your|his|her) whole|half an?|${NUM}) )*(?:years?|months?|weeks?|days?|hours?|minutes?|mins?|seconds?|secs?|moments?|while|long|decades?|ages|nights?|century|centuries|life|(?:some|long) time)\b(?! (?:of|old|jacket|savings|insurance|support)\b)`, 'boyunca / -dır / süreyle']],
    by: [
      [rule`\bby (?:my|your|him|her|it|our|them|one)sel(?:f|ves)\b`, 'kendi başına / tek başına (by oneself)'],
      [rule`\bby the time\b`, '-dığında / -e kadar (by the time)'],
      [rule`\bby (?:(?:this|that) time|(?:this time |early |late )?(?:tomorrow|tonight|(?:mon|tues|wednes|thurs|fri|satur|sun)day|noon|midnight|then|now|dawn|morning|sunrise|sunset|sundown|nightfall|christmas|dinner ?time|next (?:week|month|year|summer|spring|fall|winter|[a-z]+day)|the end of)|${NUM}(?::\d\d)?(?: o'clock| ?[ap]\.?m\b| thirty| fifteen))\b|\b(?:back|home|here|there|ready|done|out|up) by ${NUM}(?::\d\d)?${END}`, '-e kadar (en geç)']
    ],
    way: [
      [rule`(?<!\b(?:the|my|your|his|her|our|their|a|this|that|long|only|no|one|any|some|every|which|another|either|best|easy|hard|right|wrong|what|better|same|other|all the|under|make|give) )\bway (?:too|more|better|worse|bigger|older|younger|cooler|easier|harder|faster|past|off|ahead|over|beyond|cheaper|hotter|smarter|stronger|less|out of (?:my|your|his|her|our|their|line|control|hand|proportion))\b`, 'çok / epey (vurgu)'],
      [rule`(?<!\b(?:the|my|your|his|her|our|their|a|this|that|only|no|any|long|all the) )\bway back (?:when|then|in)\b`, 'çok eskiden (way back)']
    ],
    even: [
      [rule`\beven (?:better|worse|more|less|bigger|smaller|older|younger|closer|harder|stronger|faster|deeper|longer|richer|further|higher|lower|easier|cheaper|prettier|crazier|weirder|sadder|happier|hotter|colder)\b`, 'daha da'],
      [rule`\b(?:we're|call it|are we|now we're|makes us|that makes us|we'll be) even(?: now| then)?${END}`, 'ödeşmiş / eşit']
    ],
    see: [
      [rule`(?:^|[.!?,"-]\s*)(?:(?:okay|ok|bye|goodbye|yeah|right|all right|alright|good|great|well|so|then|until then|good night|thanks|cool|fine),? )*(?:i'll |we'll |i will )?see (?:you|ya|y'all)(?: (?:later|soon|around|tomorrow|tonight|then|there|guys|all|both|again|[a-z]+day|next (?:week|month|year|time|summer)|in (?:a (?:minute|bit|few|while|week|month)|the morning|court|hell|an hour|${NUM} [a-z]+)|at (?:home|school|work|the [a-z]+|dinner|lunch|${NUM})|on (?:[a-z]+day|the other side)|back (?:here|there|home)|inside|outside|upstairs|downstairs))*${END}`, 'görüşmek (see you: görüşürüz)'],
      [rule`(?:^|[.!?,"-]\s*)(?:(?:oh|ah|yes|okay|ok|yeah|right|hmm|well|now),? )*i see${END}`, 'anlamak (I see: anlıyorum)'],
      [rule`\b(?:${BE}|are you|is (?:he|she)|am i|you|started|start) (?:not |still |already |currently |really )?seeing (?:anyone|anybody|someone|somebody|other people|each other)\b`, 'çıkmak / flört etmek']
    ],
    know: [
      [rule`\b(?:let|lets|letting) (?:me|us|him|her|them|you|everyone|everybody|someone|somebody|people|the (?:others|police|doctor|nurse|office|boss)|your (?:mom|dad|mother|father|boss|wife|husband)) know\b`, 'haber vermek / bildirmek (let … know)'],
      [rule`(?:^|[.!?,;"-]\s*)you know, (?!(?:don't|do) you\b)|, (?:but |and |like,? )?you know(?=[,.?!]|\s*$)`, 'hani / anlarsın ya (konuşma dolgusu)']
    ],
    help: [
      [rule`\b(?:can't|cannot|couldn't|can not|could not) help (?:it|but|myself|yourself|himself|herself|themselves|ourselves|(?!(?:any|every|some|no)thing\b)[a-z]+ing)\b|\bcan't be helped\b`, 'elinde olmamak / kendini tutamamak'],
      [rule`(?:^|[.!?,"-]\s*)(?:please,? |go ahead,? |just )?help yourself\b`, 'buyurmak / çekinmeden almak (help yourself)']
    ],
    hurt: [[rule`\b(?:get|gets|got|gotten|getting|is (?:he|she|anyone|anybody|someone)|are (?:you|they)|was (?:he|she|anyone|anybody)|were (?:you|they)|${BE}) (?:badly |really |seriously |very |not )?hurt${END}`, 'yaralı, canı yanmış / kırgın']],
    tired: [[rule`\btired of\b`, 'bıkmış / usanmış (tired of)']],
    love: [[rule`\b(?:[a-z]+'d|would|wouldn't) (?:(?:you|he|she|they|i|we|really|also|just|absolutely) )*love (?:to|it if|that|one|some)\b`, 'çok istemek (would love)']],
    hell: [
      [rule`\b(?:a|one|some) hell of an?\b`, 'müthiş / korkunç bir (a hell of a)'],
      [rule`(?:^|[.!?,"-]\s*)(?:oh,? )?hell,? (?:yes|yeah|no)\b`, 'kesinlikle (vurgu)'],
      [rule`\bas hell\b`, 'acayip / çok (vurgu)'],
      [rule`\b(?:who|where|why|how|when|which) the hell\b|\bthe hell (?:out|with|is|are|was|were|do|does|did|am|happened|away|off|up|down|you|it)\b`, 'kahretsin / Allah aşkına (öfke, şaşkınlık vurgusu)']
    ],
    have: [
      [rule`\b(?:have|has|had|having) (?:(?:anything|something|nothing|everything|a lot|much|got) )?to do with\b`, 'ile ilgisi olmak (have to do with)'],
      [rule`\b(?:have|has|had|having) (?:(?:also|only|really|still|just|always|never|got|gotten) )?to\b(?! (?:me|you|him|us|them)\b)`, 'zorunda olmak / -meli, -malı (have to)'],
      [rule`\b(?:have|has|had) got\b(?! to\b)`, 'var / sahip olmak (have got)'],
      [rule`\b(?:have|has|had) ${ADV}${V3}\b|(?<!\b(?:i|we|they|you|he|she|to|will|would|gonna|must|let's|and|could|can|should|might|may|don't|never|nearly|[a-z]+'(?:ll|d)) )(?:have (?:i|you|we|they)|has (?:he|she|it|anyone|anybody|someone|somebody|everyone|everybody|nobody)|had (?:i|you|he|she|we|they)) ${ADV}${V3}\b`, '-di / -miş (geçmiş zaman yardımcı fiili)'],
      [rule`\b(?:have|having|had|has) (?:(?:an?|some|early|late|my|our|your|no|nice|quiet|romantic|family) )*(?:dinner|lunch|breakfast|brunch|supper)\b(?! (?:plans?|reservations?|guests?|part(?:y|ies)|dates?|meetings?|ready|waiting|money|menu|specials?|for (?:you|him|her|them))\b)|(?<!\b(?:we|they|you|i|he|she|don't|doesn't|didn't|do) )(?:have|having|had|has) (?:(?:an?|some|another|the|one|my|your|our|their|more|any|something to) )*(?:(?:cup|glass|bite|piece|slice|bottle) of )?(?:drinks?|coffee|tea|beers?|sandwich|steak|pizza|soup|salad|eat|bite|meal|snack|whiskey|dessert|burger)\b`, 'yemek / içmek (öğün, içecek)'],
      [rule`\b(?:have|having|had|has) (?:(?:so|much|some|too|such|any|more|as much|a lot of|lots of|a little|a bit of|real) )*fun\b(?! (?:facts?|house|story|stories)\b)`, 'eğlenmek (have fun)'],
      [rule`\b(?:have|having|had|has) (?:(?:a|such a|some|quite a|a really|a very|a pretty) )(?:hard|tough|rough|difficult) time\b`, 'zorlanmak (have a hard time)'],
      [rule`\b(?:have|having|had|has) (?:(?:an?|so|much|some|too|such|the|any|more|your|our|my|really|very|pretty) )*(?:(?:good|great|nice|wonderful|lovely|bad|hard|rough|rotten|terrible|long|safe|pleasant|fantastic|amazing|merry|blessed|tough|best|worst) )+(?:time|day|night|evening|weekend|trip|flight|summer|christmas|journey|week|morning|life|holiday|vacation)\b(?! ahead\b)`, 'geçirmek (vakit, gün)']
    ],
    going: [
      [rule`\bgoing to (?:(?:not|just|really|actually|probably|never|always|ever|even|seriously|definitely|finally|also|all|both) )*${VERB}\b|^(?!.*\bwhere\b).*\bgoing to${END}`, '-ecek / -acak (going to)'],
      [rule`\b(?:it|this|that|nothing|something|plan|idea|trick|spell|marriage|thing|things|deal|relationship|never)(?:'s| is| was| isn't| wasn't| are| aren't)? (?:(?:not|never|ever|really|just|actually|still|probably) )*going to work\b|\bgoing to work (?:out|on|for|with|together|things|hard|harder|something|it|as|this|that|all|until|late|my|your|fine|perfectly|great)\b`, '-ecek / -acak (going to)'],
      [/\b[Gg]oing to (?:(?:not|just|really|actually|probably|never|always|ever|even|definitely|finally) )*(?!(?:the|an?|my|your|his|hers?|our|their|its|this|that|these|those|some|any|every|each|another|other|one|two|three|four|five|both|all|no|it|you|me|him|us|them|someone|somebody|anyone|anybody|people|where|wherever|what|whatever|which|who|whoever|work|school|bed|church|jail|prison|hell|heaven|court|college|town|class|classes|war|market|lunch|dinner|breakfast|brunch|supper|hospital|university|camp|rehab|therapy|confession|mass|space|sea|parties|funerals|weddings|concerts|bars|clubs|meetings|trial|waste|pieces|pot|seed|extremes|great|such|different|certain|places|law|med|medical|high|grad|art|summer|boarding|junior|middle|private|public|acting|driving|flight|cooking|north|south|east|west|home|heck|press|mars|and|or|but|if|when|because|with|for|at|in|on|by|from|[a-z]+'s)\b)[a-z]{2,}/, '-ecek / -acak (going to)'],
      [rule`\bhow(?:'s| is| are| was|'re) (?:it|things|everything|that|work|school|business|life|the [a-z]+) going\b|\bgoing (?:well|great|fine|okay|badly|smoothly|according)\b`, 'gitmek / ilerlemek (işler)']
    ],
    got: [
      [rule`\b(?:[a-z]+'(?:ve|s)|have|has|had) (?:(?:anything|something|nothing) )?got (?:(?:anything|something|nothing|a lot) )?to do with\b|\bwhat(?:'s| has| does) [^.!?]*\bgot to do with\b`, 'ile ilgisi olmak (got to do with)'],
      [rule`\b(?:[a-z]+'(?:ve|s)|have|has|had) got to\b(?! know\b)|\b(?:i|you|we|they) got to (?!(?:the|an?|my|your|his|her|our|their|this|that|know|work|school|bed|me|him|them|us|you|it|see|meet|where|[a-z]+ing)\b)[a-z]`, 'zorunda olmak / -meli, -malı (have got to)'],
      [rule`\b(?:i|we|you|he|she|they)(?:'ve|'s)? got this${END}`, 'hallediyor / bende (I got this)'],
      [rule`\b(?:[a-z]+'(?:ve|s)|have|has|had) got (?!(?:to|it|this|${OBJ}|better|worse|married|divorced|lost|hurt|caught|used|away|out|in|off|up|back|through|over|rid|into|ready|started|going|here|there|bigger|older|taller|hotter|colder|darker|closer|stronger|cold|dark|late|very|so|really|too|drunk|tired|sick|bored|killed|shot|fired|arrested)\b)[a-z\d]|\bwhat(?:'ve| have|'s| has) (?:you|we|they|he|she|i) got${END}`, 'var / sahip olmak (have got)']
    ],
    do: [
      [rule`\bso (?:do|does|did) (?:i|you|we|he|she|they)${END}`, '… de öyle (so do I)'],
      [rule`\bneither (?:do|does|did) (?:i|you|we|he|she|they)\b`, '… de değil (neither do I)'],
      [rule`\b(?:have|has|had|having|got|nothing|something|anything|everything|a lot|much|little) (?:got )?to do with\b`, 'ile ilgisi olmak (have to do with)'],
      [rule`(?:^|[.!?,"-]\s*)will do${END}`, 'tamam, yaparım (will do)'],
      [rule`\b(?:that'll|that will|it'll|this'll|this will|that should|this should) do${END}`, 'yeter / iş görür'],
      [rule`(?<!\b(?:what|whatever|everything|all|things|thing|stuff|work) )\b(?:i|we|you|they) do (?:${FEEL})\b|(?<!\b(?:what|whatever|everything|all|things|thing|stuff|work) )\b(?:he|she|it) does (?:${FEEL}|seem|sound|make|happen|work|hurt|matter)\b|(?<!\b(?:what|whatever|everything|all|things|thing|stuff|work) )\b(?:i|we|you|they|he|she|it) did (?:${FEEL}|say|tell|try|promise|warn|ask|notice|hear|kill|find|give|come|go|seem|sound|work|happen)\b`, 'gerçekten (vurgu)'],
      [rule`\b(?:do|does|did) (?:you|i|we|they|he|she|not)\b(?! (?:good|harm|an?|any|no good|justice|wrong|proud|in)\b)|(?:^|[.!?,"-]\s*|\b(?:what|where|when|why|how|and|but|so|much|long|many|far) )(?:does|did) (?:it|this|that|anyone|anybody|someone|somebody|everyone|everybody|nobody|the|your|my|his|her|our|their|these|those) [a-z]+|(?:^|[.!?,"-]\s*|\b(?:what|where|when|why|how|and|but|so|much|long|many|far) )do (?:people|the (?:police|cops|kids|others)|your (?:parents|friends|kids))\b`, 'soru ya da olumsuzluk yardımcısı']
    ],
    done: [
      [rule`\b(?:is|are|was|were|am|isn't|aren't|wasn't|weren't|ain't|[a-z]+'(?:s|re|m)|are (?:you|we|they)|is (?:he|she|it)|almost|nearly) (?:all |almost |nearly |not |about |quite |just |finally )?done(?: (?:with|here|yet|now|for (?:today|the day)|[a-z]+ing)\b|${END})`, 'bitirmiş / işi bitmiş'],
      [rule`(?:^|[.!?,"-]\s*)done${END}`, 'tamam / oldu (bil)']
    ],
    there: [[rule`(?:^|[.!?,"]\s*)(?:there|x{5}), (?:there|x{5})(?=[,.!]|\s*$)`, 'tamam, geçti (teselli)'], [rule`(?<!\b(?:over|out|up|down|in|back|right|from|guys?|man|men|woman|lady|girl|boy|kid|one|ones|people|house|building|car|thing) )\bthere (?:is|are|was|were|isn't|aren't|wasn't|weren't|ain't|(?:will|won't|must|might|could|may|can|can't|should|would|has to|have to|used to|got to|gotta) be|(?:has|have|had|hasn't|haven't) been)\b(?! (?:my|your|his|her|our|their|he|she|it|they)\b)|(?:^|[.!?,;"-]\s*|\b(?:what|why|how|when|where|and|but|so|or|because|since|well|then|now|if) )(?:is|are|was|were|isn't|aren't|wasn't|weren't|will|has|have) there (?:be |been )?(?:an?|any|some|something|anything|nothing|anyone|anybody|someone|somebody|no|more|another|enough|much|many|really|a lot)\b`, 'var (there is / are)']],
    like: [[rule`\b(?:[a-z]+'d|would|wouldn't) (?:(?:you|he|she|they|i|we|anyone|anybody|really|also|just|very much|still) )*like\b`, 'istemek / hoşuna gitmek (would like)']],
    longer: [
      [rule`\bno longer\b`, 'artık … değil (no longer)'],
      [rule`\b(?:any|much) longer\b`, 'daha fazla (süre)']
    ],
    no: [
      [rule`\bno longer\b`, 'artık … değil (no longer)'],
      [rule`\bno one\b(?! (?:day|night|way|thing|time|person|man|woman)\b)`, 'hiç kimse (no one)']
    ],
    one: [
      [rule`\bno one\b(?! (?:day|night|way|thing|time|person|man|woman)\b)`, 'hiç kimse (no one)'],
      [rule`\b(?:this|that|which|the|every|another|only|other|right|wrong|last|next|first|new|old|big|little|good|bad|loved|these|those|young|lucky|evil) ones?(?:${END}| (?:who|that|with|i|you|he|she|it|we|they|in|on|from|at|about|where|whose|to|is|was|isn't|wasn't|has|had|here|there|over|goes|looks|says|we're|you're|he's|she's|they're|i'm|i've|you've)\b)`, 'olan / kişi / tane (the one)']
    ],
    time: [
      [rule`\bwhat time\b|\btime is it\b|\bthe time\?|\btell (?:me )?the time\b`, 'saat'],
      [rule`\b(?:${NUM}|many|several|few|hundred|thousand) times (?:more|less|better|worse|bigger|smaller|stronger|faster|larger|harder|worth|as|that|the (?:size|price|money|amount|speed|number|man|woman))\b`, 'kat (üç kat)'],
      [rule`(?<!\b(?:at|by|around|about|until|till|before|since) )\b(?:first|second|third|fourth|fifth|last|next|this|that|every|each|another|one more|one) time\b(?! (?:of|off|travel|machine|zone|bomb|limit|frame|capsule|period|slot)\b)|\b(?:two|three|four|five|six|seven|eight|nine|ten|twenty|fifty|\d+|hundred|thousand|million|many|several|few|enough|these|those|countless) times\b(?! (?:square|news)\b)`, 'kez / sefer']
    ],
    wrong: [[rule`\bwhat(?:'s| is| was|'re| are|ever's) (?:so |really )?wrong\b(?! (?:way|turn|number|person|man|place)\b)|(?<!\b(?:do|did|does|done|doing|say|said|saying|make|made|get|got|gets|getting|hear|heard|wrote|be|sign|signed|eat|ate) )(?:something|nothing|anything)(?:'s| is| was)? (?:seriously |terribly |very |really |horribly )?wrong\b`, 'sorun / terslik']],
    touch: [[rule`\b(?:in|out of|lose|lost|losing|keep in|stay in) touch\b`, 'iletişim / temas']],
    chance: [[rule`\b(?:there's|there is|is there|there was|are|what are the) (?:(?:an?|any|no|still|good|slight|small|the|every|even|better|big|slim|fair|decent|about|always) )*chances?\b(?! (?:to|for|encounter)\b)|\bchances are\b`, 'ihtimal / olasılık']],
    neither: [[rule`\bneither (?:do|does|did|am|is|are|was|were|can|could|will|would|have|has|had|should) (?:i|you|we|he|she|they|it)\b|\bme neither\b`, '… de değil (neither do I)']],
    so: [
      [rule`\bso (?:do|does|did|am|is|are|was|were|can|could|will|would|have|has|had|should) (?:i|you|we|he|she|they)${END}`, '… de öyle (so do I)'],
      [rule`\b(?:think|hope|guess|suppose|say|says|said|told ${OBJ}|believe|afraid|if|do|did) so${END}`, 'öyle']
    ],
    keep: [[rule`\b(?:keep|keeps|kept|keeping) (?:on )?(?!(?:something|nothing|anything|everything|king|ring|thing|evening|morning|wedding|building|painting|clothing|darling|earring|string|wing)\b)[a-z]+ing\b`, '-meye devam etmek (keep + -ing)']]
  };
})();

// Kesmeyle başlayan kısaltmalar: "'cause" çünkü demektir, "cause" neden. Kesme kelimeye dahil olmadığı için cümleye bakılır.
const CLIPPED_WORDS = { cause: 'çünkü', bout: 'hakkında, ne dersin', course: 'elbette', kay: 'tamam', round: 'etrafında, civarında', fraid: 'korkarım', cept: 'hariç', nuff: 'yeterince', specially: 'özellikle', less: 'olmadıkça' };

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
// Noktalı kısaltma da tek kelimedir: "a.m.", "U.S."
const DOTTED_LETTERS = `[A-Za-z](?:\\.[A-Za-z])+\\.?(?:['’]s)?(?![0-9${WORD_LETTERS}])`;
const WORD_PATTERN = new RegExp(`${DOTTED_LETTERS}|[${WORD_LETTERS}]+(?:['’-][${WORD_LETTERS}]+)*`, 'g');
// Dikte ve cümle kurma sayıları da kelime sayar.
const TOKEN_PATTERN = new RegExp(`${DOTTED_LETTERS}|[0-9${WORD_LETTERS}]+(?:['’‘\`-][0-9${WORD_LETTERS}]+)*`, 'g');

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

// Cümle ortasında büyük harfle yazılsa da özel isim sayılmayan kelimeler: sayılar, günler, aylar, akrabalar, unvanlar, kurumlar.
const COMMON_CAPITALS = new Set(`
  ${Object.keys(NUMBER_TENS).join(' ')} ${Object.keys(NUMBER_UNITS).join(' ')} ${Object.keys(CLOCK_HOURS).join(' ')} ${Object.keys(ORDINAL_UNITS).join(' ')}
  monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december
  mom mommy mum mummy mama mother dad daddy papa pop pops father grandma grandpa granny gran nana grandmother grandfather son sis bro sister brother aunt auntie uncle cousin
  mister missus miss madam sir doctor doc professor detective officer agent captain lieutenant sergeant colonel general major commander corporal private admiral inspector constable
  sheriff deputy marshal chief judge justice senator governor mayor president minister chancellor secretary ambassador king queen prince princess duke duchess baron count countess
  lord lady emperor reverend pastor rabbi nurse coach boss counselor honor honour majesty highness excellency holiness worship lordship ladyship
  god goddess bible pope devil heaven hell north south east west earth moon sun internet web army navy marine marines congress senate parliament
`.trim().split(/\s+/));
const TITLE_BEFORE = /\b(?:Mr|Mrs|Ms|Dr|Prof|Sgt|Lt|Capt|Col|Gen|Rev|Det|St)\.?$|\b(?:Mister|Missus|Miss|Madame?|Sir|Doctor|Professor|Detective|Officer|Agent|Captain|Lieutenant|Sergeant|Colonel|General|Major|Commander|Corporal|Private|Admiral|Inspector|Constable|Sheriff|Deputy|Marshal|Chief|Judge|Justice|Senator|Governor|Mayor|President|Minister|Chancellor|Secretary|Ambassador|King|Queen|Prince|Princess|Duke|Duchess|Baron|Lord|Lady|Reverend|Father|Sister|Brother|Mother|Pastor|Rabbi|Nurse|Coach|Aunt|Auntie|Uncle|Cousin|Grandma|Grandpa)$/;
// Cümle başındaki adın arkasından gelen fiiller: "Mark is late" bir kişidir, "Mark my words" değil.
const NAME_FOLLOWERS = /^\s+(?:(?:and|or|&)\s+[A-Z]|(?:is|was|isn't|wasn't|has|had|hasn't|will|won't|would|wouldn't|can't|could|couldn't|does|doesn't|did|didn't|said|says|knows|knew|thinks|thought|wants|wanted|needs|needed|loves|loved|likes|liked|told|tells|asked|called|calls|went|goes|came|comes|got|gets|gave|took|made|makes|looks|looked|seems|died|lives|lived|works|worked|found|saw|heard|never|always|just|here)\b)/;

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
    const addBeforeVowelSuffix = (base, keepsE = false) => {
      const withE = `${base}e`;
      // Kısa kök son harfini ikizlemeden ek almaz: "bated" "bat" olamaz. Sondaki -e yalnız -ing önünde kalır: "seeing" olur, "meed" "me" olamaz.
      const allowed = !/^[^aeiouy]*(?:qu)?[aeiouy][^aeiouwxy]$/.test(base) && (keepsE || !base.endsWith('e'));
      // İki yazım da uyuyorsa ("suited": suit/suite, "severed": sever/severe) çekilen kelime fiildir.
      if (allowed && isVerb(base) && !isVerb(withE)) stems.add(base);
      stems.add(withE);
      if (allowed) stems.add(base);
      // İkizlenen harfin önünde tek ünlü olur: "hopp" "hop"tur, "rearr" "rear" değildir. İngiliz yazımı "fuelled" gibi -l'yi hep ikizler.
      const undoubled = base.slice(0, -1);
      if (base.at(-1) === base.at(-2) && /(?:^|[^aeiou]|qu)[aeiouy][^aeiouwxy]$|[aeiou]l$/.test(undoubled)) stems.add(undoubled);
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
        // -es yalnız bu seslerden sonra gelir: "boxes", "heroes", "taxies". "sines" ise "sin" olamaz.
        const base = w.slice(0, -2);
        if (/(?:[sxzo]|[cs]h|[a-z]{3}i)$/.test(base)) stems.add(base);
        if (/([sz])\1$/.test(base)) stems.add(base.slice(0, -1));
      }
    }
    if (w.endsWith('ied') && w.length > 4) stems.add(`${w.slice(0, -3)}y`);
    if (w.endsWith('ed') && w.length > 3) addBeforeVowelSuffix(w.slice(0, -2));
    if (w.endsWith('ying') && w.length >= 5) stems.add(`${w.slice(0, -4)}ie`);
    if (w.endsWith('ing') && w.length > 4) addBeforeVowelSuffix(w.slice(0, -3), true);
    if (w.endsWith('ier') && w.length > 4) stems.add(`${w.slice(0, -3)}y`);
    if (w.endsWith('iest') && w.length > 5) stems.add(`${w.slice(0, -4)}y`);
    if (w.endsWith('er') && w.length > 4) addBeforeVowelSuffix(w.slice(0, -2));
    if (w.endsWith('est') && w.length > 5) addBeforeVowelSuffix(w.slice(0, -3));
    if (w.endsWith('ly') && w.length > 4) {
      if (w.endsWith('ily')) stems.add(`${w.slice(0, -3)}y`);
      // "singly" "sing" değil "single"dır.
      stems.add(`${w.slice(0, -1)}e`);
      stems.add(w.slice(0, -2));
      if (w.endsWith('ically')) stems.add(w.slice(0, -4));
    }
    // Ekten türeyen adın çoğulu: "reviewers" → "reviewer" → "review"
    if (/(?:er|ing)s$/.test(w) && w.length > 5) {
      for (const stem of this.wordStems(w.slice(0, -1))) stems.add(stem);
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
  /**
   * Bazı ekler kökün anlamını değiştirir: "closer" daha yakın, "closest" en yakın, "bravely" cesur bir şekilde,
   * "betrayer" ise ihanet eden kişidir. Öbür çekimlerde kökün anlamı olduğu gibi kalır.
   */
  inflectedMeaning(w, stem, meaning) {
    const suffix = /(?:ers?|est|ly)$/.exec(w)?.[0].replace('ers', 'er');
    if (!suffix || stem.endsWith(suffix)) return meaning;
    const parts = meaning.split(', ');
    const isVerb = part => /m[ae]k(?![a-zçğıöşü])/.test(part);
    const adjective = globalThis.GRADABLE_ADJECTIVES?.get(stem);
    if (suffix === 'ly') {
      const manner = adjective || parts.filter(part => !isVerb(part));
      return manner.length ? `${manner.join(', ')} (bir şekilde)` : meaning;
    }
    if (adjective && !w.endsWith('s')) return adjective.map(part => `${suffix === 'er' ? 'daha' : 'en'} ${part}`).join(', ');
    const actions = suffix === 'er' ? parts.filter(isVerb) : [];
    return actions.length ? `${actions.join(', ')} (yapan kişi ya da araç)` : meaning;
  },
  /** Kelimenin sözlükte aranacak öteki yazımları: uzatılan harf ("sooo"), düşen "g" ("goin'") ve İngiliz yazımı ("favourite"). */
  spellingVariants(w) {
    const variants = [];
    // Önce çift harf: "goood" "good"dur, "god" değil.
    if (/([a-z])\1\1/.test(w)) variants.push(w.replace(/([a-z])\1{2,}/g, '$1$1'), w.replace(/([a-z])\1{2,}/g, '$1'));
    if (/[a-z]{2}in$/.test(w)) variants.push(`${w}g`);
    const british = globalThis.BRITISH_SPELLINGS || {};
    for (const stem of [w, ...this.wordStems(w)]) if (Object.hasOwn(british, stem)) variants.push(british[stem]);
    for (const [pattern, american] of [
      [/our(?=$|[aefhily]|s$)/, 'or'], // favourite, colours, honourable, neighbourhood
      [/([iy])s(?=e[ds]?$|ing$|ers?$|ations?$)/, '$1z'], // realise, organisation, paralysed
      [/([bt])re(s?)$/, '$1er$2'], // theatre, metres, fibre
      [/ence(s?)$/, 'ense$1'], // defence
      [/ll(?=ed$|ing$|[eo]rs?$|ous)/, 'l'], // counsellor, marvellous
      [/[ao]e(?=[a-z]{3})/, 'e'] // anaesthetic, foetus
    ]) if (pattern.test(w)) variants.push(w.replace(pattern, american));
    return variants.filter(variant => variant !== w);
  },
  dictionaryLookup(word, allowAffix = true) {
    const dict = globalThis.CORE_DICTIONARY;
    if (!word || !(dict instanceof Map) || !dict.size) return null;
    const raw = this.plainWord(word).trim();
    const w = raw.endsWith("'s") && raw.length > 3 ? raw.slice(0, -2) : raw.replace(/'+$/, '');
    // Her kelimeye eklenebilen kısaltmalar: "everything'll", "nobody'd"
    const joined = /^([a-z]+)'(ll|ve|re|d)$/.exec(w);
    if (joined) {
      const entry = this.dictionaryLookup(joined[1], false);
      const ending = { ll: 'will: gelecek zaman', ve: 'have', re: 'are', d: 'would ya da had' }[joined[2]];
      return entry && { ...entry, term: raw, meaning: `${entry.meaning} (+ ${ending})` };
    }
    if (!/^[a-z]+(?:-[a-z]+)?$/.test(w) || globalThis.PERSON_NAMES?.only.has(w)) return null;
    for (const key of [w, ...this.wordStems(w)]) {
      const entry = dict.get(key);
      if (entry) return { term: raw, lemma: key, meaning: key === w ? entry.meaning : this.inflectedMeaning(w, key, entry.meaning), level: entry.level };
    }
    const number = this.hyphenatedNumber(w);
    if (number) return { term: raw, lemma: w, meaning: number, level: 'A1' };
    for (const variant of this.spellingVariants(w)) {
      const entry = this.dictionaryLookup(variant, allowAffix);
      // Büyük harfle başlayan "Marin" çoğu kez addır; "Goin' home?" gibi çok sık fiillerde "g" yine eklenir.
      if (entry && !(variant === `${w}g` && /^[A-Z]/.test(word) && !/^A/.test(entry.level))) return { ...entry, term: raw };
    }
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
        const entry = dict.has(stem) && dict.get(pre + stem);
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
        // -able, -ing gibi eklenir: "lovable" love, "forgettable" forget. Öbürlerinde yalnız "judgment" -e düşürür.
        if (/^[ai]ble$/.test(suf)) stemVariants.push(...this.wordStems(`${stem}ing`));
        else if (suf === 'ment' && !/[aeiou]$/.test(stem)) stemVariants.push(`${stem}e`);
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
        // Bu ekler fiile gelir: "reside" yeniden + yan değildir.
        const fits = !/^(?:re|mis|dis)$/.test(pre) || /m[ae]k(?![a-zçğıöşü])/.test(hit?.meaning || '');
        if (hit && fits) {
          return { term: raw, lemma: hit.lemma, meaning: `${label}${hit.meaning}`, level: hit.level };
        }
      }
    }
    return null;
  },
  /** "US", "a.m." gibi kısaltmanın anlamı, yoksa ''. "us" (bize) gibi kelimesi de olanlarda büyük harf ya da nokta aranır; tümü büyük yazılmış satır bunu göstermez. */
  abbreviationMeaning(word, sentence) {
    const letters = word.replace(/'s$/, '').replace(/\./g, '');
    const key = letters.toLowerCase();
    const meaning = globalThis.ABBREVIATIONS?.get(key);
    if (!meaning) return '';
    if (/^[a-z]\./i.test(word) || (letters === letters.toUpperCase() && /[a-z]{2}/.test(sentence))) return meaning;
    const clock = /^[ap]m$/.test(key) && new RegExp(`\\d ?${word}\\b`).test(sentence);
    return clock || (key.length > 2 && !this.dictionaryLookup(key) && !globalThis.PERSON_NAMES?.only.has(key)) ? meaning : '';
  },
  /**
   * Kişi adı ya da özel isim olan kelimenin karttaki açıklaması, değilse ''. Kelimenin kendi anlamı da yazılır, çünkü
   * büyük harf bazen yalnız yeni bir satırın başıdır.
   */
  nameMeaning(word, sentence) {
    const names = globalThis.PERSON_NAMES;
    const bare = word.replace(/'s?$/, '');
    const key = this.plainWord(bare);
    if (!names || /\s/.test(bare)) return '';
    if (names.only.has(key)) return 'kişi adı';
    if (!/^[A-Z][a-z]/.test(bare)) return '';
    // Bütün aile: "The Parkers are here."
    if (key.endsWith('s') && names.only.has(key.slice(0, -1))) return 'kişi adı';
    const isIdea = names.idea.has(key);
    const isName = isIdea || names.both.has(key);
    const common = COMMON_CAPITALS.has(key);
    if (!isName && (common || GLOSSARY_SKIPS.has(key))) return '';
    const entry = this.dictionaryLookup(key);
    // "English" → "İngilizce": Türkçesi de büyük harfle yazılan kelime zaten doğru çevrilir.
    if (!entry || (!isName && /^\p{Lu}/u.test(entry.meaning))) return '';
    const label = kind => `${kind} (kelime anlamı: ${entry.meaning})`;
    for (const match of sentence.matchAll(WORD_PATTERN)) {
      if (match[0] !== word) continue;
      const before = sentence.slice(0, match.index).trimEnd();
      const after = sentence.slice(match.index + word.length);
      if (/\b(?:your|his|her) *$/i.test(before) && /^(?:grace|honou?r)$/.test(key)) continue;
      const previous = /([A-Z][a-z]+)$/.exec(before)?.[1].toLowerCase();
      if (TITLE_BEFORE.test(before) || (previous && (names.only.has(previous) || (names.both.has(previous) && isName)))) return label('kişi adı');
      const vocative = /^\s*[,!?]/.test(after);
      if (!before || /[.!?…:♪♫#"“”'(\[\-–—*>]$/.test(before)) {
        if (isName && (vocative || (!isIdea && (word.endsWith("'s") || NAME_FOLLOWERS.test(after))))) return label('kişi adı');
      } else if (!common) {
        return label(isName ? 'kişi adı' : 'özel isim');
      } else if (isName && before.endsWith(',') && /^\s*[.!?]/.test(after)) return label('kişi adı');
    }
    return '';
  },
  /** Kelimenin ve olası köklerinin CONTEXT_RULES içindeki adları; kelimenin kendisi önce gelir. */
  contextRuleKeys(w) {
    const candidates = new Set([w]);
    for (const group of globalThis.VERB_FORMS || []) {
      if (group.includes(w)) candidates.add(group[0]);
    }
    if (w === 'had') candidates.add('have'); // VERB_FORMS içinde "I'd better" için ayrı bir gruptur.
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
    return [...candidates].filter(key => Object.hasOwn(CONTEXT_RULES, key));
  },
  /** offset: dokunulan kelimenin cümledeki yeri. Verilirse kurallar yalnız o kelimeye bakar: "I left my left shoe." */
  contextMeaning(word, sentence, offset) {
    if (!word || !sentence) return null;
    const w = this.plainWord(word).trim();
    if (!w) return null;
    const text = sentence.replace(/[’‘`]/g, "'");
    const shown = String(word).trim().replace(/[’‘`]/g, "'");
    if (Object.hasOwn(CLIPPED_WORDS, w) && new RegExp(`(?<![a-z])'${w}\\b(?!')`, 'i').test(text)) return CLIPPED_WORDS[w];
    const special = this.abbreviationMeaning(shown, text) || this.nameMeaning(shown, text);
    if (special) return special;
    const keys = this.contextRuleKeys(w);
    if (!keys.length) return null;
    let scope = text;
    if (Number.isInteger(offset)) {
      for (const { 0: token, index } of text.matchAll(WORD_PATTERN)) {
        if (index === offset || !this.contextRuleKeys(this.plainWord(token)).some(key => keys.includes(key))) continue;
        scope = scope.slice(0, index) + 'x'.repeat(token.length) + scope.slice(index + token.length);
      }
    }
    scope = scope.replace(/\s+/g, ' ');
    for (const key of keys) {
      const matched = CONTEXT_RULES[key].find(([pattern]) => pattern.test(scope))?.[1];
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
      const parts = String(meaning || '').split(/[;,](?![^(]*\))/).map(s => s.trim()).filter(Boolean);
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
      if (this.nameMeaning(raw.replace(/’/g, "'"), sentence.replace(/’/g, "'"))) continue;
      const ctx = this.contextMeaning(raw, sentence, start);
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
        if (baseWord.length >= 2 && /^[a-z]+(?:-[a-z]+)?$/.test(baseWord) && !this.nameMeaning(match[0].replace(/’/g, "'"), text.replace(/’/g, "'"))) {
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
    // "a.m." yerine "am" yazmak da doğrudur.
    const normalize = token => this.plainWord(token).replace(/\./g, '');
    const expectedNorm = expectedDisplay.map(normalize);
    const attemptNorm = attemptDisplay.map(normalize);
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
