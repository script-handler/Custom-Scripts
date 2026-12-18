    // ═══ Keystorm core: text, typing model, metrics, ghost, weak keys, storage. No DOM ═══
    const KS_SECS = 60;
    const KS_TIERS = { easy: { name: 'Easy', mult: 1 }, normal: { name: 'Normal', mult: 1.15 }, hard: { name: 'Hard', mult: 1.3 } };
    const KS_MODES = { text: 'Text', code: 'Code' };
    // Words by frequency; Easy draws the first 200.
    const KS_WORDS = ('the be of and a to in he have it that for they with as not on she at by this we you do but from or which one would all will there say who make when can more if no man out ' +
        'other so what time up go about than into could state only new year some take come these know see use get like then first any work now may such give over think most even find day also after ' +
        'way many must look before great back through long where much should well people down own just because good each those feel seem how high too place little world very still nation hand old life ' +
        'tell write become here show house both between need mean call develop under last right move thing general school never same another begin while number part turn real leave might want point ' +
        'form off child few small since against ask late home interest large person end open public follow during present without again hold around possible head consider word program problem however ' +
        'lead system set order eye plan run keep face fact group play stand increase early course change help line ' +
        'city put close case force meet once water upon war build hear light unite live every country bring center let side try provide continue name certain power pay result question study woman member ' +
        'until far night always service away report something company week church toward start social room figure nature though young less enough almost read include president nothing yet better big boy ' +
        'cost business value second why clear expect family complete act sense mind experience art next near direct car law industry important girl food several matter usual rather per often kind among ' +
        'white reason action return foot care simple within love human along appear doctor believe speak active student month drive concern best door hope example inform body ever least probable ' +
        'understand reach effect different idea whole control condition field pass fall note special talk particular today measure walk teacher low hour type carry rate remain full street easy although ' +
        'record sit determine level local sure receive thus moment spirit train college religion perhaps music grow free cause serve age book board recent sound office cut step class true history position ' +
        'above strong friend necessary add court deal tax support party whether either land material happen education death agree arm mother across quite anything town past view society manage answer break ' +
        'organize half fire lose money stop actual already effort wait department able political learn voice air together shall cover common subject draw short wife treat limit road letter color behind ' +
        'produce send term total university rise century success minute remember purpose test fight watch situation south ago difference stage father table rest bear entire market prepare explain offer plant ' +
        'charge ground west picture hard front lie modern dark surface rule regard dance peace observe future wrong morning ready private produce paper story job period energy design minute clean answer ' +
        'island visit square music shape nearly river garden window simple bright happy bridge travel sudden pretty flower winter summer spring autumn hungry quiet gentle animal letter middle number planet ' +
        'chance silver golden yellow purple orange coffee dinner breakfast kitchen pocket button basket bottle castle forest valley desert ocean harbor rocket engine signal machine puzzle riddle secret ' +
        'promise journey moment memory reason season shadow thunder blanket candle ladder marble mirror needle pencil pepper rabbit saddle tunnel velvet wagon whistle yellow zipper ticket travel trophy ' +
        'office meeting project report schedule budget client update review contract deadline invoice payment balance account claim patient doctor nurse clinic record billing coding insurance policy ' +
        'approve submit reject resolve process manage assign request respond confirm deliver improve measure average simple sample signal steady strong quick brown jumps lazy fox over').split(' ');
    const KS_QUOTES = [
        'Well done is better than well said.', 'An investment in knowledge pays the best interest.', 'Energy and persistence conquer all things.',
        'Whatever you are, be a good one.', 'Knowing is not enough; we must apply. Willing is not enough; we must do.',
        'We are what we repeatedly do. Excellence, then, is not an act, but a habit.', 'Nothing in life is to be feared, it is only to be understood.',
        'He who has a why to live can bear almost any how.', 'The journey of a thousand miles begins with one step.',
        'It does not matter how slowly you go, as long as you do not stop.', 'Do what you can, with what you have, where you are.',
        'In the middle of difficulty lies opportunity.', 'Tell me and I forget; teach me and I remember; involve me and I learn.',
        'The only thing we have to fear is fear itself.', 'Lost time is never found again.', 'Little strokes fell great oaks.',
        'Light from the Sun needs about 8 minutes and 20 seconds to reach Earth.', 'The first commercial typewriter, sold in 1874, already used the QWERTY layout.',
        'Water boils at 100 degrees Celsius, or 212 degrees Fahrenheit, at sea level.', 'There are 86,400 seconds in a day and 604,800 in a week.',
        'Mount Everest stands 8,849 metres above sea level.', 'A marathon covers 42.195 kilometres, roughly 26.2 miles.',
        'The human heart beats about 100,000 times each day.', 'Sound travels at roughly 343 metres per second through dry air.',
        'Honey found in ancient tombs, over 3,000 years old, was still edible.', 'A full-size keyboard has 104 keys; touch typists rest 8 fingers on the home row.',
        'Quality is not an act; it is a habit, built one keystroke at a time.', 'Measure twice, cut once: haste rarely saves the 5 minutes it promises.'
    ];
    // Menu text per mode and tier: what it is, how long a run lasts. Text Easy/Normal are timed; passages are finished.
    const KS_DESC = { text: { easy: ['200 common words', '60 s'], normal: ['1k words, capitals, commas', '60 s'], hard: ['Real quotes, numbers', 'finish 3 quotes'] },
        code: { easy: ['Interview one-liners', 'finish all 4'], normal: ['Classic warm-ups', 'finish the program'], hard: ['Interview algorithms', 'finish the program'] } };
    // Code: [note, src] short interview problems. Easy = one-liners, Normal = classic warm-ups, Hard = algorithms (lines <= 34 cols, 2-space indents, single spaces).
    const KS_CODE = {
        easy: [
            ['Reverse a string', "const reverse = s =>\n  [...s].reverse().join('');"], ['Same string backwards?', "const isPalindrome = s =>\n  s === [...s].reverse().join('');"], ['Sum an array', 'const sum = a =>\n  a.reduce((x, y) => x + y, 0);'], ['Largest number in an array', 'const max = a => Math.max(...a);'],
            ['Drop duplicate values', 'const unique = a =>\n  [...new Set(a)];'], ['Is a number even?', 'const isEven = n => n % 2 === 0;'], ['Factorial, recursively', 'const fact = n =>\n  n <= 1 ? 1 : n * fact(n - 1);'], ['Count how often x appears', 'const countOf = (a, x) =>\n  a.filter(y => y === x).length;'],
            ['Last item of an array', 'const last = a => a[a.length - 1];'], ['Is a letter a vowel?', "const isVowel = c =>\n  'aeiou'.includes(c);"], ['Keep only the even numbers', 'const evens = a =>\n  a.filter(n => n % 2 === 0);'], ['Square every number', 'const squares = a =>\n  a.map(x => x * x);'],
            ['Capitalize the first letter', 'const capitalize = w =>\n  w[0].toUpperCase() + w.slice(1);'], ['Does an array repeat a value?', 'const hasDupes = a =>\n  new Set(a).size !== a.length;'], ['A number in binary', 'const toBinary = n =>\n  n.toString(2);'], ['The numbers 0 to n - 1', 'const range = n =>\n  [...Array(n).keys()];'],
            ['Is n a power of two? (bit trick)', 'const isPow2 = n =>\n  n > 0 && (n & (n - 1)) === 0;'], ['Count the words in a sentence', "const wordCount = s =>\n  s.trim().split(' ').length;"], ['Swap two values', 'const swap = ([a, b]) => [b, a];'], ['Flatten nested arrays', 'const flat = a =>\n  a.flat(Infinity);']],
        normal: [
            ['Palindrome check by reversing', "function isPalindrome(s) {\n  const r = s.split('').reverse();\n  return s === r.join('');\n}"],
            ['Factorial with a base case', 'function factorial(n) {\n  if (n <= 1) return 1;\n  return n * factorial(n - 1);\n}'],
            ['FizzBuzz from 1 to 15', "for (let i = 1; i <= 15; i++) {\n  let out = '';\n  if (i % 3 === 0) out += 'Fizz';\n  if (i % 5 === 0) out += 'Buzz';\n  console.log(out || i);\n}"],
            ['Count vowels with a regex', 'function countVowels(s) {\n  const m = s.match(/[aeiou]/gi);\n  return m ? m.length : 0;\n}'],
            ['Find the largest number', 'function largest(nums) {\n  let max = nums[0];\n  for (const n of nums) {\n    if (n > max) max = n;\n  }\n  return max;\n}'],
            ['Reverse the order of words', "function reverseWords(s) {\n  const w = s.split(' ');\n  return w.reverse().join(' ');\n}"],
            ['Missing number in 1..n', 'function missing(a, n) {\n  let s = n * (n + 1) / 2;\n  for (const x of a) s -= x;\n  return s;\n}'],
            ['Add up the digits of n', 'function digitSum(n) {\n  let s = 0;\n  while (n > 0) {\n    s += n % 10;\n    n = Math.floor(n / 10);\n  }\n  return s;\n}'],
            ['Are two words anagrams?', "const sorted = s =>\n  [...s].sort().join('');\nconst isAnagram = (a, b) =>\n  sorted(a) === sorted(b);"],
            ['Greatest common divisor', 'function gcd(a, b) {\n  while (b !== 0) {\n    [a, b] = [b, a % b];\n  }\n  return a;\n}'],
            ['Nth Fibonacci, iteratively', 'function fib(n) {\n  let a = 0, b = 1;\n  for (let i = 0; i < n; i++) {\n    [a, b] = [b, a + b];\n  }\n  return a;\n}'],
            ['Is a year a leap year?', 'function isLeapYear(y) {\n  if (y % 400 === 0) return true;\n  if (y % 100 === 0) return false;\n  return y % 4 === 0;\n}'],
            ['Average of an array', 'function average(nums) {\n  let s = 0;\n  for (const n of nums) s += n;\n  return s / nums.length;\n}'],
            ['Is n prime? (trial division)', 'function isPrime(n) {\n  if (n < 2) return false;\n  let i = 2;\n  while (i * i <= n) {\n    if (n % i === 0) return false;\n    i++;\n  }\n  return true;\n}']],
        hard: [
            ['Two sum: indices adding to t', 'function twoSum(a, t) {\n  const seen = new Map();\n  let i = 0;\n  for (const n of a) {\n    if (seen.has(t - n)) {\n      return [seen.get(t - n), i];\n    }\n    seen.set(n, i++);\n  }\n  return null;\n}'],
            ['Binary search a sorted array', 'function search(a, x) {\n  let lo = 0, hi = a.length - 1;\n  while (lo <= hi) {\n    const mid = (lo + hi) >> 1;\n    if (a[mid] === x) return mid;\n    if (a[mid] < x) lo = mid + 1;\n    else hi = mid - 1;\n  }\n  return -1;\n}'],
            ['Bubble sort, in place', 'function bubbleSort(a) {\n  let n = a.length;\n  while (n > 1) {\n    for (let i = 1; i < n; i++) {\n      if (a[i - 1] > a[i]) {\n        const t = a[i];\n        a[i] = a[i - 1];\n        a[i - 1] = t;\n      }\n    }\n    n--;\n  }\n  return a;\n}'],
            ['Max subarray sum (Kadane)', 'function maxSubarray(a) {\n  let best = a[0], cur = 0;\n  for (const x of a) {\n    cur = Math.max(x, cur + x);\n    best = Math.max(best, cur);\n  }\n  return best;\n}'],
            ['Are the brackets balanced?', "function balanced(s) {\n  let depth = 0;\n  for (const c of s) {\n    if (c === '(') depth++;\n    if (c === ')') depth--;\n    if (depth < 0) return false;\n  }\n  return depth === 0;\n}"],
            ['First character seen only once', 'function firstUnique(s) {\n  const n = {};\n  for (const c of s) {\n    n[c] = (n[c] || 0) + 1;\n  }\n  for (const c of s) {\n    if (n[c] === 1) return c;\n  }\n  return null;\n}'],
            ['Merge two sorted arrays', 'function merge(a, b) {\n  const out = [];\n  while (a.length && b.length) {\n    out.push(a[0] < b[0]\n      ? a.shift() : b.shift());\n  }\n  return [...out, ...a, ...b];\n}'],
            ['Fibonacci with memoization', 'function fib(n, memo = {}) {\n  if (n < 2) return n;\n  if (memo[n]) return memo[n];\n  memo[n] = fib(n - 1, memo) +\n    fib(n - 2, memo);\n  return memo[n];\n}'],
            ['Best profit from one trade', 'function maxProfit(prices) {\n  let low = Infinity, max = 0;\n  for (const p of prices) {\n    low = Math.min(low, p);\n    max = Math.max(max, p - low);\n  }\n  return max;\n}'],
            ['Deep-flatten nested arrays', 'function flatten(arr) {\n  const out = [];\n  for (const x of arr) {\n    if (Array.isArray(x)) {\n      out.push(...flatten(x));\n    } else out.push(x);\n  }\n  return out;\n}'],
            ['Split an array into chunks', 'function chunk(a, n) {\n  const out = [];\n  for (let i = 0; i < a.length;) {\n    out.push(a.slice(i, i += n));\n  }\n  return out;\n}'],
            ['Rotate an array right by k', 'function rotate(a, k) {\n  k %= a.length;\n  return [\n    ...a.slice(-k),\n    ...a.slice(0, -k)\n  ];\n}'],
            ['Debounce: wait for a quiet gap', 'const debounce = (fn, ms) => {\n  let t;\n  return (...a) => {\n    clearTimeout(t);\n    t = setTimeout(fn, ms, ...a);\n  };\n};'],
            ['Group items by a key', 'function groupBy(a, fn) {\n  const out = {};\n  for (const x of a) {\n    const k = fn(x);\n    (out[k] ||= []).push(x);\n  }\n  return out;\n}']]
    };

    function ksRng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    const ksPick = (a, r) => a[Math.floor(r() * a.length)];
    const ksCodeWords = (src, n) => src.split('\n').flatMap(line => { const s = line.trimStart(), ind = (line.length - s.length) / 2, ws = s.split(' '); return ws.map((t, i) => ({ t, ind, nl: i === ws.length - 1, n })); });

    // Drill weight: words holding the target keys, more of them weighs more.
    function ksDrillPool(keys) { const pool = []; KS_WORDS.forEach(w => { const n = w.split('').filter(c => keys.includes(c)).length; for (let i = 0; i < n * n; i++) pool.push(w); }); return pool.length ? pool : KS_WORDS; }

    // Appends at least n words to the run's text.
    function ksFill(run, n) {
        const r = run.rng, W = run.W, end = W.length + n;
        while (W.length < end) {
            if (run.drill) { W.push({ t: ksPick(run.pool || (run.pool = ksDrillPool(run.drill)), r), ind: 0, nl: false }); continue; }
            if (run.mode === 'code') { const P = KS_CODE[run.tier]; if (!run.bag || !run.bag.length) { run.bag = P.map((x, i) => [r(), i]).sort((x, y) => x[0] - y[0]).map(x => x[1]); if (!W.length && run.p != null) { run.bag.splice(run.bag.indexOf(run.p), 1); run.bag.push(run.p); } } const i = run.bag.pop(); W.push(...ksCodeWords(P[i][1], i)); continue; }
            if (run.tier === 'easy') { W.push({ t: KS_WORDS[Math.floor(r() * 200)], ind: 0, nl: false }); continue; }
            // A passage's quotes step 11 apart (coprime with the count), so none repeats.
            if (run.tier === 'hard') { const k = run.q = (run.q || 0) + 1; (run.p != null ? KS_QUOTES[(run.p + (k - 1) * 11) % KS_QUOTES.length] : ksPick(KS_QUOTES, r)).split(' ').forEach(t => W.push({ t, ind: 0, nl: false })); continue; }
            const len = 6 + Math.floor(r() * 7);
            for (let i = 0; i < len; i++) {
                let t = ksPick(KS_WORDS, r);
                if (i === 0) t = t[0].toUpperCase() + t.slice(1);
                if (i === len - 1) t += '.'; else if (i > 1 && r() < 0.12) t += ',';
                W.push({ t, ind: 0, nl: false });
            }
        }
    }

    // Passages: each tier has a fixed set of texts, and each one keeps its own ghost.
    const ksPassages = (mode, tier) => mode === 'code' ? KS_CODE[tier].length : tier === 'hard' ? KS_QUOTES.length : 24;
    const ksGhostKey = run => run.mode + '|' + run.tier + '|' + run.p;

    function ksNewRun(mode, tier, opts) {
        opts = opts || {};
        const p = opts.p != null ? opts.p : null;
        const run = { mode, tier, p, drill: opts.drill || null, rng: ksRng(p != null ? p * 7919 + 17 : opts.seed != null ? opts.seed : Date.now()), W: [], inp: [''], cur: 0, keys: 0, good: 0,
            t0: 0, el: 0, lastAt: 0, net: [0], raw: [0], errs: [0], rawN: 0, errN: 0, ks: {} };
        // Passages end when typed (end = word count): Code (Easy deals 4), Text Hard (3 quotes), drills (40 words). The rest is a 60 s stream.
        const units = run.drill ? 40 : mode === 'code' ? (tier === 'easy' ? 4 : 1) : tier === 'hard' ? 3 : 0;
        if (!units) ksFill(run, 120);
        else { for (let i = 0; i < units; i++) ksFill(run, 1); run.end = run.W.length; run.chars = run.W.reduce((n, w) => n + w.t.length + 1, -1); }
        return run;
    }
    const ksDone = run => !!run.end && (run.cur >= run.end || run.cur === run.end - 1 && run.inp[run.cur] === run.W[run.cur].t);

    // One keystroke: a character, ' ', 'Enter' or 'Backspace' ('Clear' wipes the word). Returns the words to redraw, or null.
    function ksKey(run, key, now) {
        if (run.end && run.cur >= run.end) return null;
        const w = run.cur, W = run.W[w], inp = run.inp[w], sep = W.nl ? 'Enter' : ' ';
        if (key === 'Backspace' || key === 'Clear') {
            if (inp) { run.inp[w] = key === 'Clear' ? '' : inp.slice(0, -1); return [w]; }
            if (w > 0 && !run.W[w - 1].nl && run.inp[w - 1] !== run.W[w - 1].t) { run.cur--; return [w - 1, w]; }
            return null;
        }
        if (key === 'Enter' && sep !== 'Enter') return null;
        const dt = run.lastAt ? now - run.lastAt : 0;
        run.lastAt = now;
        if (key === sep) {
            if (!inp) return null;
            run.keys++; run.rawN++;
            if (inp === W.t) run.good++; else run.errN++;
            run.cur++;
            if (run.inp.length <= run.cur) run.inp.push('');
            if (!run.end && run.W.length - run.cur < 60) ksFill(run, 60);
            return [w, w + 1];
        }
        if (key.length !== 1 || inp.length >= W.t.length + 8) return null;
        const want = W.t[inp.length], ok = key === want;
        run.keys++; run.rawN++;
        if (ok) run.good++; else run.errN++;
        if (want) { const s = run.ks[want] || (run.ks[want] = [0, 0, 0]); if (ok) { s[0]++; if (dt > 0 && dt < 2000) s[2] += dt; } else s[1]++; }
        run.inp[w] = inp + key;
        return [w];
    }

    // Characters typed right: finished correct words with their separator, plus a clean prefix of the current word.
    function ksNetChars(run) {
        let n = 0;
        for (let i = 0; i < run.cur; i++) if (run.inp[i] === run.W[i].t) n += run.W[i].t.length + 1;
        const c = run.inp[run.cur] || '';
        if (c && run.W[run.cur].t.startsWith(c)) n += c.length;
        return n;
    }
    const ksWpm = (chars, ms) => ms > 0 ? chars / 5 / (ms / 60000) : 0;
    const ksAcc = run => run.keys ? run.good / run.keys : 1;
    const ksScore = (wpm, acc, tier) => Math.round(wpm * acc * acc * 10 * KS_TIERS[tier].mult);
    // Seconds stamp the cumulative net and raw characters, and that second's errors.
    function ksSample(run, sec) { while (run.net.length <= sec) { run.net.push(ksNetChars(run)); run.raw.push(run.rawN); run.errs.push(run.errN - run.errs.reduce((a, b) => a + b, 0)); } }
    // The ghost: a best run's net characters per second, read at t ms.
    function ksGhostAt(curve, ms) { if (!curve || !curve.length) return 0; const s = ms / 1000, i = Math.floor(s); if (i >= curve.length - 1) return curve[curve.length - 1]; return curve[i] + (curve[i + 1] - curve[i]) * (s - i); }

    // Per word: how each displayed character shows. o ok, b wrong (shows the wanted letter), x extra, m missed, '' not yet.
    function ksWordState(run, w) {
        const t = run.W[w].t, inp = run.inp[w] || '', past = w < run.cur, out = [];
        for (let i = 0; i < Math.max(t.length, inp.length); i++) {
            if (i >= t.length) out.push([inp[i] === ' ' ? '·' : inp[i], 'x']);
            else if (i < inp.length) out.push([t[i], inp[i] === t[i] ? 'o' : 'b']);
            else out.push([t[i], past ? 'm' : '']);
        }
        return out;
    }

    function ksSummary(run) {
        let ok = 0, bad = 0, extra = 0, miss = 0;
        for (let w = 0; w <= run.cur && w < run.W.length; w++) ksWordState(run, w).forEach(c => { if (c[1] === 'o') ok++; else if (c[1] === 'b') bad++; else if (c[1] === 'x') extra++; else if (c[1] === 'm') miss++; });
        // A passage counts its own time; consistency skips its last, partial second.
        const ms = run.end ? Math.max(1, run.el) : KS_SECS * 1000, wpm = ksWpm(ksNetChars(run), ms), acc = ksAcc(run), full = run.raw.slice(0, Math.floor(ms / 1000) + 1);
        const per = full.slice(1).map((v, i) => (v - full[i]) * 12), mean = per.reduce((a, b) => a + b, 0) / (per.length || 1);
        const sd = Math.sqrt(per.reduce((a, b) => a + (b - mean) * (b - mean), 0) / (per.length || 1));
        return { wpm: Math.round(wpm), raw: Math.round(ksWpm(run.rawN, ms)), acc: Math.round(acc * 100), cons: mean ? Math.max(0, Math.min(100, Math.round(100 - sd / mean * 100))) : 0,
            score: ksScore(wpm, acc, run.tier), chars: [ok, bad, extra, miss], keys: run.keys, curve: run.net.slice(), errs: run.errs.slice(), ms: Math.round(ms) };
    }

    // Line breaks: code keeps its own lines; text wraps greedily at cpl characters (target widths).
    function ksWrap(W, cpl, from) {
        const starts = [from || 0];
        let col = 0;
        for (let i = from || 0; i < W.length; i++) {
            const len = W[i].t.length + (col ? 1 : W[i].ind * 2);
            if (col && col + len > cpl) { starts.push(i); col = W[i].ind * 2 + W[i].t.length; } else col += len;
            if (W[i].nl && i + 1 < W.length) { starts.push(i + 1); col = 0; }
        }
        return starts;
    }

    // ── Storage: prefs, bests, per-passage ghosts, key stats ──
    const ksBestKey = (mode, tier) => mode + '|' + tier;
    function ksLoad() {
        const d = lsJSON('keystorm', null) || {};
        const st = { v: 2, mode: KS_MODES[d.mode] ? d.mode : 'text', tier: KS_TIERS[d.tier] ? d.tier : 'normal', gh: d.gh !== false, bests: d.bests || {}, gs: d.gs || {}, keys: d.keys || {}, runs: d.runs || 0 };
        // Dropped: old per-tier ghosts (raced any text), and v1 passage ghosts (cut off at 60 s, before passages had an end).
        if (d.v !== 2 && d.gs) Object.keys(st.gs).forEach(k => { if (/^(code|text\|hard)\|/.test(k)) delete st.gs[k]; });
        if (d.curves || d.v !== 2 && d.gs) ksSave(st);
        return st;
    }
    function ksSave(st) { try { localStorage.setItem('keystorm', JSON.stringify(st)); } catch (_) {} }
    // Records a finished run; key stats fade 10% a run so the heatmap follows recent play.
    function ksRecord(st, run, sm) {
        Object.keys(st.keys).forEach(k => { st.keys[k] = st.keys[k].map(v => Math.round(v * 0.9 * 10) / 10); });
        Object.keys(run.ks).forEach(k => { const a = st.keys[k] || [0, 0, 0], b = run.ks[k]; st.keys[k] = [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; });
        st.runs++;
        const key = ksBestKey(run.mode, run.tier), prev = (st.bests[key] || {}).score || 0, valid = !run.drill && sm.keys >= 10 && sm.wpm <= 250;
        const isBest = valid && sm.score > prev;
        if (isBest) st.bests[key] = { score: sm.score, wpm: sm.wpm, acc: sm.acc };
        const g = st.gs[ksGhostKey(run)];
        if (valid && run.p != null && (!g || sm.score > g[0])) st.gs[ksGhostKey(run)] = [sm.score, sm.curve, sm.ms];
        ksSave(st);
        return { prev, isBest, valid };
    }
    // Weakest letters by miss rate, with enough presses to judge.
    function ksWeak(st, n) {
        return Object.keys(st.keys).filter(k => /^[a-z]$/.test(k) && st.keys[k][0] + st.keys[k][1] >= 15)
            .map(k => { const s = st.keys[k]; return { k, rate: s[1] / (s[0] + s[1]), ms: s[0] ? Math.round(s[2] / s[0]) : 0 }; })
            .sort((a, b) => b.rate - a.rate).slice(0, n || 3).filter(x => x.rate > 0);
    }
    const ksMissRate = (st, k) => { const s = st.keys[k]; return s && s[0] + s[1] ? s[1] / (s[0] + s[1]) : 0; };
