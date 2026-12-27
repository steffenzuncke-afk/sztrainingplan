/* Storage: the app's async shape, backed by the browser. If the browser refuses,
   we keep a memory copy so the session works, but flag it so the app can say so. */
(function () {
  var mem = {}, store = null;
  try { localStorage.setItem('__p__','1'); localStorage.removeItem('__p__'); store = localStorage; }
  catch (e) { store = null; }
  window.storage = {
    blocked: !store,
    get: function (k) { return new Promise(function (res, rej) {
      var v; try { v = store ? store.getItem(k) : (k in mem ? mem[k] : null); } catch (e) { return rej(e); }
      if (v === null || v === undefined) rej(new Error('not found')); else res({ key: k, value: v }); }); },
    set: function (k, v) { return new Promise(function (res, rej) {
      try { if (store) store.setItem(k, v); mem[k] = String(v); res({ key: k, value: v }); }
      catch (e) { mem[k] = String(v); rej(e); } }); },
    remove: function (k) { return new Promise(function (res) {
      try { if (store) store.removeItem(k); } catch (e) {} delete mem[k]; res({ key: k, deleted: true }); }); },
    list: function (p) { return new Promise(function (res) {
      var out = [], i, k;
      try { if (store) { for (i = 0; i < store.length; i++) { k = store.key(i);
        if (!p || k.indexOf(p) === 0) out.push(k); } } } catch (e) {}
      for (k in mem) if ((!p || k.indexOf(p) === 0) && out.indexOf(k) === -1) out.push(k);
      res({ keys: out }); }); }
  };
})();
try { if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persisted().then(function (p) { if (!p) navigator.storage.persist(); }); } } catch (e) {}


(function () {
  var STORE = 'training-entries-v2';
  var INTENT = 'training-intent-v3';
  var SEEDED = 'training-seeded-v2';
  var BACKUP = 'training-backup-v2';
  var diag = { state: 'ok', msg: '', keys: [], lastWrite: null, offerSeed: false };

  async function seedNow() {
    entries = SEED.map(function (x, i) { return { id: x.id || ('seed' + i), leaf: x.leaf, date: x.date, v: x.v, at: x.at || i }; });
    await safeSet(STORE, JSON.stringify(entries));
    await safeSet(SEEDED, 'yes');
    diag.state = 'ok'; diag.offerSeed = false;
    diag.msg = 'Started from the history in your climbing doc.';
  }

  var DATA = {
    climbing: {
      name: 'Climbing', colour: 'var(--climb)',
      blocks: [
        { id: 'c1', name: 'Climbing Training', target: 1, kind: 'pick', children: [
          { id: 'wu-dh', name: 'Deadhangs 30/30', metric: 'reps', unit: 'hangs', timer: { work: 30, rest: 30, reps: 8, sets: 1, setRest: 0 } },
          { id: 'wu-fbc', name: 'FB Carry', metric: 'reps', unit: 'carries', timer: { work: 10, rest: 15, reps: 6, sets: 1, setRest: 0 } },
          { id: 'wu-fb', name: 'FB 7on, 33off, 3m Rest', metric: 'reps', unit: 'hangs', timer: { work: 7, rest: 33, reps: 8, sets: 3, setRest: 180 } },
          { id: 'wu-alt', name: 'Alt Arms', metric: 'reps', unit: 'hangs' },
          { id: 'wu-skill', name: 'Skill', metric: 'skill', unit: 'goes', note: 'heel, toe, flag, inside flag — or add your own' }
        ]},
        { id: 'pe', name: 'Power Endurance', target: 1, kind: 'pick', metricLabel: 'count per grade', children: [
          { id: 'pe-e', name: 'Lead', metric: 'mix',
            grades: ['5+', '6a', '6a+', '6b', '6b+', '6c', '6c+'] },
          { id: 'pe-d', name: 'Double Laps, 2-3m Break', metric: 'mix', noun: 'double lap',
            note: 'auto belay \u2014 one dot is two laps at the same grade',
            grades: ['5+', '6a', '6a+', '6b', '6b+', '6c', '6c+'] },
          { id: 'pe-a', name: 'Circuit Board', metric: 'volume', note: 'hard but not max', retired: true },
          { id: 'pe-b', name: 'Traverse, Both Walls', metric: 'volume', retired: true },
          { id: 'pe-c', name: 'Boulders Level 5', metric: 'volume', retired: true }
        ]},
        { id: 'end', name: 'Light Endurance', target: 1, kind: 'pick', metricLabel: 'time on wall', children: [
          { id: 'end-a', name: 'Traverse Wall 3, 2, 1', metric: 'times' },
          { id: 'end-b', name: 'AB Super Light - Rainbow', metric: 'times' }
        ]},
        { id: 'sk', name: 'Max Skill', target: 1, kind: 'pick', metricLabel: 'sent vs tried', children: [
          { id: 'sk-a', name: 'Boulder 6 / 7', metric: 'sends' },
          { id: 'sk-b', name: 'Lead 7a & +', metric: 'sends' },
          { id: 'sk-c', name: 'AB 7a & +', metric: 'sends' }
        ]}
      ]
    },
    gym: {
      name: 'Gym', colour: 'var(--gym)',
      blocks: [
        { id: 'ab', name: 'Ab Flow', target: 2, kind: 'all', children: [
          { id: 'ab2', name: 'Bird Dogs', metric: 'reps', unit: 'reps' },
          { id: 'ab1', name: 'Lying Down Leg Raise', metric: 'hold', note: 'flat back, pelvic tilt — play with leg positions' },
          { id: 'ab4', name: 'Hanging Leg Raise', metric: 'reps', unit: 'reps' },
          { id: 'ab3', name: 'L-sit Hold', metric: 'reps', unit: 'seconds' }
        ]},
        { id: 'gm', name: 'Lower - Good Mornings', target: 1, kind: 'all', children: [
          { id: 'lo3a', name: 'Hip Ins and Outs', metric: 'reps', unit: 'reps', note: 'warmup — cross over, cable, mat or band' },
          { id: 'lo1a', name: 'Single Leg Good Mornings', metric: 'weight', note: 'crux — or deadlift' },
          { id: 'lo1b', name: 'Hip Bench Step Down', metric: 'reps', unit: 'reps', note: 'combo' }
        ]},
        { id: 'ch', name: 'Lower - Cable Ham', target: 1, kind: 'all', children: [
          { id: 'lo2w', name: 'Leg Swings and Wide Splits', metric: 'reps', unit: 'reps', note: 'warmup' },
          { id: 'lo2b', name: 'Cable Hamstring Eccentric', metric: 'weight', note: 'crux' },
          { id: 'lo2c', name: 'Hip Flexor Warrior Pose', metric: 'reps', unit: 'reps', note: 'combo' }
        ]},
        { id: 'sl', name: 'Lower - Single Leg', target: 1, kind: 'all', children: [
          { id: 'lo3c', name: 'Single Leg Airplanes', metric: 'reps', unit: 'reps', note: 'balance' },
          { id: 'lo3b', name: 'Single Leg Stand', metric: 'reps', unit: 'seconds', note: 'balance' },
          { id: 'lo1w', name: 'Single Leg Forward Fold', metric: 'reps', unit: 'reps' }
        ]},
        { id: 'uf1', name: 'Upper - Chest', target: 1, kind: 'all', children: [
          { id: 'up1', name: 'Incline Chest + Hold / Dips + Hold', metric: 'weight' },
          { id: 'up8', name: 'Flys', metric: 'weight' },
          { id: 'up9', name: 'Shoulder Press', metric: 'weight' },
          { id: 'up3', name: 'Lat Bench Overhead', metric: 'weight' },
          { id: 'up2', name: 'Dip Hold', metric: 'reps', unit: 'seconds', retired: true }
        ]},
        { id: 'uf2', name: 'Upper - Climbing Optimiser', target: 1, kind: 'all', children: [
          { id: 'up10', name: 'Reverse Rows', metric: 'reps', unit: 'reps', note: 'on bar' },
          { id: 'up4', name: 'Side Raise Knee Up', metric: 'weight' },
          { id: 'up5', name: 'Wrist Curl Reverse', metric: 'weight' },
          { id: 'up6', name: 'Wrist Curls', metric: 'weight' }
        ]},
        { id: 'uf3', name: 'Upper - Pull', target: 1, kind: 'all', children: [
          { id: 'up11', name: 'Pull Ups / Pull Downs', metric: 'weight', note: 'focus on the negative' },
          { id: 'up7', name: 'Wrist Side Twists', metric: 'reps', unit: 'reps', note: 'long stick' },
          { id: 'up12', name: 'Side Raises Lying on Bench', metric: 'weight' },
          { id: 'up13', name: 'Elastiboy Curls', metric: 'reps' }
        ]}
      ]
    },
    mobility: {
      name: 'Mobility', colour: 'var(--stretch)',
      blocks: [
        { id: 'm1', name: 'Middle & Upper Back', target: 1, kind: 'all', note: 'mobility and tiredness solve', children: [
          { id: 'mb-foam', name: 'Foam Roller Holds', metric: 'hold' },
          { id: 'mb-sphinx', name: 'Sphinx', metric: 'hold', note: 'arms more forward' },
          { id: 'mb-arch', name: 'Arched Back', metric: 'hold', note: 'like bikram yoga' },
          { id: 'mb-wheel', name: 'Wheel Pose', metric: 'hold' },
          { id: 'mb-plow', name: 'Plow Pose', metric: 'hold', note: 'legs over head' },
          { id: 'm1a', name: 'Lower & Middle Back', metric: 'hold', note: 'whole block, before it was split', retired: true }
        ]},
        { id: 'm7', name: 'Side - Back', target: 1, kind: 'all', children: [
          { id: 'sb-side', name: 'Side Stretch', metric: 'hold', note: 'yoga standing, or sitting Z legged' },
          { id: 'sb-arch', name: 'Arched Bikram Side', metric: 'hold' },
          { id: 'mb-twist', name: 'Side Twists', metric: 'hold' }
        ]},
        { id: 'm6', name: 'Chest / Shoulders', target: 1, kind: 'all', children: [
          { id: 'cs-side', name: 'Lying on One Side', metric: 'hold', note: 'upper chest' },
          { id: 'cs-puppy', name: 'Puppy Pose', metric: 'hold' },
          { id: 'cs-pray', name: 'Praying Child Pose', metric: 'hold', note: 'stretched out, raised' },
          { id: 'cs-bolster', name: 'Bolster Stretch / Cactus Pose', metric: 'hold', retired: true },
          { id: 'cs-bench', name: 'Weighted Bench', metric: 'hold', retired: true }
        ]},
        { id: 'm3', name: 'Ham & Lower Back', target: 1, kind: 'all', children: [
          { id: 'hb-straight', name: 'Forward Fold Straight Leg', metric: 'hold' },
          { id: 'hb-bent', name: 'Forward Fold Bent Leg', metric: 'hold' },
          { id: 'hb-sit', name: 'Sitting Forward Fold', metric: 'hold' },
          { id: 'hb-splits', name: 'Splits Single Leg (Forward)', metric: 'hold' },
          { id: 'mb-pancake', name: 'Pancake', metric: 'hold', note: 'sit and hold' },
          { id: 'hm-long', name: 'Forward Fold Long', metric: 'hold', note: 'standing or on floor \u2014 split into the three folds above', retired: true },
          { id: 'hm-single', name: 'Single Leg Forward Fold', metric: 'hold', retired: true },
          { id: 'hm-cork', name: 'Cork Ball', metric: 'hold', retired: true },
          { id: 'hm-jeff', name: 'Jefferson Curl', metric: 'hold', retired: true }
        ]},
        { id: 'm2', name: 'Glutes', target: 1, kind: 'all', children: [
          { id: 'gl-fig4', name: 'Figure 4', metric: 'hold', note: 'against wall' },
          { id: 'gl-pigeon', name: 'Pigeon Pose', metric: 'hold' },
          { id: 'gl-child', name: 'Sitting Yogi Style / Cross Legged Childs Pose', metric: 'hold' },
          { id: 'gl-childhold', name: 'Child Pose', metric: 'hold', note: 'hold, relax back & glutes' },
          { id: 'gl-fig4foam', name: 'Figure 4 + Foam', metric: 'hold', retired: true },
          { id: 'gl-yogi', name: 'Sitting Yogi Style', metric: 'hold', retired: true },
          { id: 'm2a', name: 'Glutes / Arched Back', metric: 'hold', note: 'whole block, before it was split', retired: true }
        ]},
        { id: 'm4', name: 'Inner Thigh', target: 1, kind: 'all', children: [
          { id: 'ih-frog', name: 'Frog', metric: 'hold' },
          { id: 'ih-vwall', name: 'V Against Wall', metric: 'hold', note: 'feet out only' },
          { id: 'hm-wide', name: 'Wide Splits Forward Fold', metric: 'hold' },
          { id: 'ih-baby', name: 'Happy Baby', metric: 'hold' }
        ]},
        { id: 'm5', name: 'Hip Flexor / Quad', target: 1, kind: 'all', children: [
          { id: 'hq-lunge', name: 'Lizard Pose + Quad', metric: 'hold', inSecs: true },
          { id: 'hq-nordic', name: 'Nordic Hip Flexor', metric: 'hold', inSecs: true },
          { id: 'hq-sit', name: 'Sitting on Legs, Leaning Backwards', metric: 'hold', inSecs: true }
        ]}
      ]
    },
    running: {
      name: 'Running', colour: 'var(--run)',
      blocks: [
        { id: 'rn', name: 'Running', target: 1, kind: 'pick', metricLabel: 'pace', children: [
          { id: 'rn-a', name: 'Run', metric: 'run' },
          { id: 'rn-b', name: 'Sprint', metric: 'run' }
        ]}
      ]
    },
    outdoor: {
      name: 'Others', colour: 'var(--outdoor)', untracked: true,
      blocks: [
        { id: 'out', name: 'Others', kind: 'all', children: [
          { id: 'out-f', name: 'Outdoor Climb - Number of Falls', metric: 'reps', unit: 'falls' },
          { id: 'out-log', name: 'Outdoor Climb - Simple Text Log', metric: 'note', note: 'what happened, how it felt' },
          { id: 'fun-hand', name: 'Handstand Practise', metric: 'note', note: 'how it went' },
          { id: 'fun-jaw', name: 'Jaw Work', metric: 'hold' },
          { id: 'fun-breath', name: 'Breath Holds', metric: 'hold' }
        ]}
      ]
    }
  };
  var PROMPTS = {
    climbing: ['Take 10 practice falls', 'Fall once before I feel ready',
      'Climb one route thinking only about feet', 'Place each foot once, no readjusting',
      'Do at least 10 lead climbs', 'Climb for time on wall, not for grade',
      'Climb my session, not my friend\u2019s', 'Stick to the plan when something better appears'],
    gym: ['Leave one rep in the tank', 'Full range over heavy', 'Finish every block I start'],
    stretching: ['Breathe out into each hold', 'Hold past the point it gets boring',
      'Stop before it hurts, not after'],
    running: ['Keep it conversational', 'Finish faster than I started', 'Run by feel, not by pace']
  };

  var SEED = [
    { id: "e1793311565303q3bb", leaf: "rn-a", date: "2026-08-08", v: { distance: "5.56", time: "35.33", desc: "" }, at: 1793311565303 },
    { id: "e1793311540382suy7", leaf: "rn-a", date: "2026-08-16", v: { distance: "7.25", time: "43.52", desc: "" }, at: 1793311540382 },
    { id: "e1793311523273sjb0", leaf: "rn-a", date: "2026-08-27", v: { distance: "4.78", time: "29.25", desc: "" }, at: 1793311523273 },
    { id: "seed0", leaf: "wu-dh", date: "2026-08-29", v: { reps: "8" } },
    { id: "seed1", leaf: "end-a", date: "2026-08-29", v: { times: "8.20, 5.20, 3.30" } },
    { id: "e1793311635331qvh2", leaf: "rn-b", date: "2026-08-29", v: { distance: "3", time: "19.33", desc: "" }, at: 1793311635331 },
    { id: "e17933114798540gzz", leaf: "rn-a", date: "2026-08-30", v: { distance: "5", time: "28.01", desc: "" }, at: 1793311479854 },
    { id: "seed2", leaf: "pe-d", date: "2026-09-02", v: { count: "7", grade: "6b" } },
    { id: "seed3", leaf: "wu-dh", date: "2026-09-04", v: { reps: "8" } },
    { id: "e1793311450782c4d9", leaf: "rn-a", date: "2026-09-05", v: { distance: "5.17", time: "26.18", desc: "" }, at: 1793311450782 },
    { id: "seed4", leaf: "wu-fb", date: "2026-09-07", v: { reps: "3, 8" } },
    { id: "seed5", leaf: "wu-alt", date: "2026-09-07", v: { reps: "16, 16" } },
    { id: "e1793311617775m8s0", leaf: "rn-b", date: "2026-09-08", v: { distance: "3", time: "19.3", desc: "" }, at: 1793311617775 },
    { id: "seed6", leaf: "up1", date: "2026-09-09", v: { weight: "18", reps: "8" } },
    { id: "seed7", leaf: "up5", date: "2026-09-09", v: { weight: "10", reps: "12" } },
    { id: "e1793311603496npxm", leaf: "rn-b", date: "2026-09-13", v: { distance: "4.4", time: "28.06", desc: "" }, at: 1793311603496 },
    { id: "seed8", leaf: "end-a", date: "2026-09-15", v: { times: "13.30, 7.45, 4.45" } },
    { id: "seed9", leaf: "pe-e", date: "2026-09-15", v: { count: "3", grade: "6b+" } },
    { id: "seed10", leaf: "end-b", date: "2026-09-19", v: { times: "11.00, 9.00" } },
    { id: "seed11", leaf: "end-b", date: "2026-09-22", v: { times: "10.00, 10.00, 10.00" } },
    { id: "seed12", leaf: "wu-fb", date: "2026-09-24", v: { reps: "4, 2" } },
    { id: "seed13", leaf: "end-b", date: "2026-09-24", v: { times: "19.00" } },
    { id: "seed14", leaf: "sk-c", date: "2026-09-24", v: { sent: "0", tried: "2", grade: "7a", note: "topped both, one fall" } },
    { id: "seed15", leaf: "wu-fb", date: "2026-09-29", v: { reps: "3, 4" } },
    { id: "seed16", leaf: "end-a", date: "2026-09-29", v: { times: "7.50" } },
    { id: "seed17", leaf: "sk-b", date: "2026-09-29", v: { sent: "0", tried: "1", grade: "7a", note: "topped with 5 takes" } },
    { id: "seed18", leaf: "out-log", date: "2026-10-04", v: { text: "Outdoor 5+, could not do it clean. First climb, forgive yourself. 5+ clean after. 6a on top rope, nice." } },
    { id: "seed19", leaf: "out-log", date: "2026-10-05", v: { text: "Started scared, took on an easy route. Decided to practise falls instead. Then used an ohm and did a 6a+ feeling chill. Happy." } },
    { id: "seed20", leaf: "pe-e", date: "2026-10-09", v: { count: "2", grade: "6b" } },
    { id: "seed21", leaf: "out-log", date: "2026-10-09", v: { text: "Slow day at Itchy, taught a lot including cleaning. Much better the second time on the 6b." } },
    { id: "seed22", leaf: "sk-b", date: "2026-10-10", v: { sent: "0", tried: "3", grade: "7a" } },
    { id: "seed23", leaf: "out-log", date: "2026-10-10", v: { text: "Morning at Seismico, 5+ with falls, 6a, tried 6c. Then Itchchu for the 7a, nowhere near. Should have stuck on the 6b and worked perfection on a medium-hard route." } },
    { id: "seed24", leaf: "out-log", date: "2026-10-15", v: { text: "Tallat, roig, Emo. Got lost, did not read the instructions properly. Eventually got a climb and practised falling high on a 5c. Good route." } },
    { id: "e17922370951789gkp", leaf: "out-f", date: "2026-10-15", v: { reps: "4" }, at: 1792237095178 },
    { id: "seed25", leaf: "out-log", date: "2026-10-16", v: { text: "Tallat, roig, Dalma. Aim was to fall 10x and work a 6b/+ three or four times really clean. The 6b after the warm up was impossible. Three hours on the first three clips, did not have it in me to finish." } },
    { id: "e1792237085555grsn", leaf: "out-f", date: "2026-10-16", v: { reps: "10" }, at: 1792237085555 },
    { id: "e1792259855549l5g0", leaf: "out-f", date: "2026-10-17", v: { reps: "3" }, at: 1792259855549 },
    { id: "e1792259913175nzc2", leaf: "out-log", date: "2026-10-17", v: { text: "Dws. First freestyle low grade heart rate high, then commited to it and was good although tense. Then tried the harder section but the down climbing was hard so just had fun and fell/ jumped" }, at: 1792259913175 },
    { id: "e1792521411333otdv", leaf: "lo1a", date: "2026-10-20", v: { weight: "20", reps: "15,15" }, at: 1792521411333 },
    { id: "e1792521419109kcz5", leaf: "lo3a", date: "2026-10-20", v: { reps: "15,15" }, at: 1792521419109 },
    { id: "e1792521422956y2e3", leaf: "lo1b", date: "2026-10-20", v: { reps: "15,15" }, at: 1792521422956 },
    { id: "e179252187812597nw", leaf: "m1a", date: "2026-10-20", v: { mins: "5" }, at: 1792521878125 },
    { id: "e179252212369223ya", leaf: "m2a", date: "2026-10-20", v: { mins: "2.5" }, at: 1792522123692 },
    { id: "e1792522217819tlwn", leaf: "wu-dh", date: "2026-10-20", v: { reps: "6" }, at: 1792522217819 },
    { id: "e17925636732366n7l", leaf: "gl-fig4foam", date: "2026-10-20", v: { mins: "2.5" }, at: 1792563673238 },
    { id: "e1792563704226x1om", leaf: "mb-foam", date: "2026-10-20", v: { mins: "5" }, at: 1792563704226 },
    { id: "e17925673267679p1h", leaf: "hm-long", date: "2026-10-21", v: { mins: "7" }, at: 1792567326767 },
    { id: "e1792567606986ce1s", leaf: "gl-child", date: "2026-10-21", v: { mins: "3.3" }, at: 1792567606986 },
    { id: "e1792567967593bts4", leaf: "ih-baby", date: "2026-10-21", v: { mins: "2.5" }, at: 1792567967594 },
    { id: "e1792567986562qqg0", leaf: "gl-fig4", date: "2026-10-21", v: { mins: "2.5" }, at: 1792567986562 },
    { id: "e1792572819239kuzj", leaf: "rn-a", date: "2026-10-21", v: { distance: "3.75", time: "21.29", desc: "" }, at: 1792572819239 },
    { id: "e179260326031230e8", leaf: "wu-fb", date: "2026-10-21", v: { reps: "4,3" }, at: 1792603260312 },
    { id: "e1792928663777si9k", leaf: "hm-cork", date: "2026-10-24", v: { mins: "1" }, at: 1792928663777 },
    { id: "e1792925678439keiu", leaf: "up1", date: "2026-10-25", v: { weight: "18", reps: "10,10,10" }, at: 1792925678439 },
    { id: "e1792925687096s4uf", leaf: "up8", date: "2026-10-25", v: { weight: "6", reps: "10,10,10" }, at: 1792925687096 },
    { id: "e1792926474197t7sj", leaf: "up9", date: "2026-10-25", v: { weight: "12", reps: "12,12,12" }, at: 1792926474197 },
    { id: "e17929264916260dri", leaf: "up3", date: "2026-10-25", v: { weight: "12", reps: "8,10,8" }, at: 1792926491626 },
    { id: "e1792926910045ktz4", leaf: "lo2w", date: "2026-10-25", v: { reps: "20,16" }, at: 1792926910045 },
    { id: "e1792927407262b9e3", leaf: "lo2b", date: "2026-10-25", v: { weight: "6.75", reps: "15,15,15" }, at: 1792927407262 },
    { id: "e17929274149078smp", leaf: "lo2c", date: "2026-10-25", v: { reps: "10,10,10" }, at: 1792927414907 },
    { id: "e17929275864625wq8", leaf: "ab4", date: "2026-10-25", v: { reps: "5,5,5" }, at: 1792927586462 },
    { id: "e1792927889386x01q", leaf: "ab1", date: "2026-10-25", v: { reps: "2.5" }, at: 1792927889386 },
    { id: "e179292796153990qs", leaf: "ab2", date: "2026-10-25", v: { reps: "20" }, at: 1792927961539 },
    { id: "e17929286529170at7", leaf: "hm-single", date: "2026-10-25", v: { mins: "2.5" }, at: 1792928652917 },
    { id: "e1792929145155b2e3", leaf: "mb-foam", date: "2026-10-25", v: { mins: "7" }, at: 1792929145155 },
    { id: "e1793126769731ij8f", leaf: "lo1w", date: "2026-10-27", v: { reps: "6" }, at: 1793126769731 },
    { id: "e1793127294063ep9v", leaf: "lo3b", date: "2026-10-27", v: { reps: "60,60,60,60" }, at: 1793127294063 },
    { id: "e1793127651493w2pw", leaf: "lo3c", date: "2026-10-27", v: { reps: "15,15" }, at: 1793127651493 },
    { id: "e179312861350887u7", leaf: "up11", date: "2026-10-27", v: { reps: "32,8,8,8" }, at: 1793128613508 },
    { id: "e1793128622551uoc8", leaf: "up7", date: "2026-10-27", v: { reps: "10,10,10" }, at: 1793128622551 },
    { id: "e1793129516087lovz", leaf: "up12", date: "2026-10-27", v: { weight: "6", reps: "10,10,10" }, at: 1793129516087 },
    { id: "e1793129658026cjvk", leaf: "up10", date: "2026-10-27", v: { reps: "8" }, at: 1793129658026 },
    { id: "e17931297621900gde", leaf: "up4", date: "2026-10-27", v: { weight: "6", reps: "6" }, at: 1793129762190 },
    { id: "e1793130288939mr37", leaf: "up5", date: "2026-10-27", v: { weight: "2", reps: "40" }, at: 1793130288939 },
    { id: "e1793130293894006z", leaf: "up6", date: "2026-10-27", v: { weight: "6", reps: "40" }, at: 1793130293894 },
    { id: "e1793177851954v0my", leaf: "gl-child", date: "2026-10-28", v: { mins: "5" }, at: 1793177851954 },
    { id: "e179317813433166di", leaf: "gl-fig4", date: "2026-10-28", v: { mins: "4" }, at: 1793178134331 },
    { id: "e1793297046751hjc7", leaf: "rn-a", date: "2026-10-28", v: { distance: "5", time: "29.01", desc: "" }, at: 1793297046751 },
    { id: "e1793298544218sotk", leaf: "ab2", date: "2026-10-29", v: { reps: "26,26,26" }, at: 1793298544218 },
    { id: "e1793298683070wqbe", leaf: "ab1", date: "2026-10-29", v: { mins: "1,1" }, at: 1793298683070 },
    { id: "e1793298789019hnxt", leaf: "ab3", date: "2026-10-29", v: { reps: "3,4,3" }, at: 1793298789019 },
    { id: "e1793299308744k760", leaf: "up1", date: "2026-10-29", v: { weight: "20", reps: "8,10,8" }, at: 1793299308744 },
    { id: "e17932993157598jta", leaf: "up8", date: "2026-10-29", v: { weight: "8", reps: "10,10,10" }, at: 1793299315759 },
    { id: "e1793299846161swdd", leaf: "up9", date: "2026-10-29", v: { weight: "12", reps: "13,13,14" }, at: 1793299846161 },
    { id: "e1793299852605q3lt", leaf: "up3", date: "2026-10-29", v: { weight: "12", reps: "11,11,12" }, at: 1793299852605 },
    { id: "e1793302483433vzfb", leaf: "lo3a", date: "2026-10-29", v: { reps: "10,10,10" }, at: 1793302483435 },
    { id: "e1793302491608ckrd", leaf: "lo1b", date: "2026-10-29", v: { reps: "15,15,15" }, at: 1793302491608 },
    { id: "e17933025028429n2v", leaf: "lo1a", date: "2026-10-29", v: { weight: "30", reps: "12,12,12,12" }, at: 1793302502842 },
    { id: "e17933030748039l85", leaf: "gl-fig4", date: "2026-10-29", v: { mins: "6" }, at: 1793303074803 },
    { id: "e1793303325375kj89", leaf: "hq-nordic", date: "2026-10-29", v: { mins: "45,30" }, at: 1793303325375 },
    { id: "e1793303540729y411", leaf: "mb-pancake", date: "2026-10-29", v: { mins: "3" }, at: 1793303540729 },
    { id: "e1793311361921b1hw", leaf: "rn-b", date: "2026-10-29", v: { distance: "3.4", time: "22.3", desc: "" }, at: 1793311361921 },
    { id: "e1793436832801wziy", leaf: "cs-side", date: "2026-10-31", v: { mins: "2" }, at: 1793436832801 },
    { id: "e1793437414010mqjh", leaf: "hm-wide", date: "2026-10-31", v: { mins: "6.45" }, at: 1793437414010 },
    { id: "e1793462489607iqga", leaf: "rn-a", date: "2026-10-31", v: { distance: "5", time: "29.1", desc: "" }, at: 1793462489607 },
    { id: "e1793541678811g79s", leaf: "wu-fbc", date: "2026-11-01", v: { reps: "10" }, at: 1793541678812 },
    { id: "e1793606577337y61a", leaf: "up11", date: "2026-11-02", v: { reps: "36.6,10,10,10" }, at: 1793606577337 },
    { id: "e1793606992309fem9", leaf: "up7", date: "2026-11-02", v: { reps: "10,10" }, at: 1793606992309 },
    { id: "e17936075293371oj0", leaf: "up12", date: "2026-11-02", v: { weight: "6", reps: "12,12,12,12" }, at: 1793607529337 },
    { id: "e1793607544708div1", leaf: "up6", date: "2026-11-02", v: { weight: "6", reps: "12,12,12,12" }, at: 1793607544708 },
    { id: "e1793608157629b9xi", leaf: "up5", date: "2026-11-02", v: { weight: "2", reps: "12,12,12,15" }, at: 1793608157629 },
    { id: "e1793608172050gm17", leaf: "up4", date: "2026-11-02", v: { weight: "6", reps: "10,10,10,10" }, at: 1793608172050 },
    { id: "e17936086508457gqy", leaf: "up10", date: "2026-11-02", v: { reps: "5,5,5" }, at: 1793608650845 },
    { id: "e1793608972288t3ju", leaf: "mb-foam", date: "2026-11-02", v: { mins: "4" }, at: 1793608972288 },
    { id: "e1793608997489vf93", leaf: "mb-pancake", date: "2026-11-02", v: { mins: "2,2" }, at: 1793608997489 },
    { id: "e1793609323245or5f", leaf: "ih-frog", date: "2026-11-02", v: { mins: "3" }, at: 1793609323245 },
    { id: "e1793698473863nrs2", leaf: "hm-long", date: "2026-11-03", v: { mins: "3" }, at: 1793698473866 },
    { id: "e1793702058097ztbo", leaf: "rn-a", date: "2026-11-03", v: { distance: "7.5", time: "46.53", desc: "" }, at: 1793702058097 },
    { id: "e1793885219517idoc", leaf: "ab3", date: "2026-11-05", v: { reps: "240" }, at: 1793885219520 },
    { id: "e179388539373618sq", leaf: "ab2", date: "2026-11-05", v: { reps: "30,30" }, at: 1793885393736 },
    { id: "e1793885455753l1mb", leaf: "ab3", date: "2026-11-05", v: { reps: "5,4,2" }, at: 1793885455753 },
    { id: "e1793885476680o3ey", leaf: "ab1", date: "2026-11-05", v: { mins: "1,1,1," }, at: 1793885476680 },
    { id: "e1793885752366j69f", leaf: "up9", date: "2026-11-05", v: { weight: "14", reps: "12" }, at: 1793885752366 },
    { id: "e17938862525983nz8", leaf: "up9", date: "2026-11-05", v: { weight: "14", reps: "12,12,15" }, at: 1793886252598 },
    { id: "e17938868680620vri", leaf: "lo2w", date: "2026-11-05", v: { reps: "20,10" }, at: 1793886868062 },
    { id: "e1793886887358id2z", leaf: "lo2b", date: "2026-11-05", v: { weight: "9,14,14", reps: "15,15,15" }, at: 1793886887358 },
    { id: "e1793887072306z0mm", leaf: "lo2c", date: "2026-11-05", v: { reps: "12,12,12" }, at: 1793887072309 },
    { id: "e1793887456273srp5", leaf: "up1", date: "2026-11-05", v: { weight: "20", reps: "9,9,10" }, at: 1793887456274 },
    { id: "e1793887465498r6sv", leaf: "up8", date: "2026-11-05", v: { weight: "8", reps: "10,10,12" }, at: 1793887465498 },
    { id: "e17938876370121gtf", leaf: "up3", date: "2026-11-05", v: { weight: "14", reps: "10,10,10" }, at: 1793887637012 },
    { id: "e1793952993765lqui", leaf: "hm-long", date: "2026-11-06", v: { mins: "7.5" }, at: 1793952993765 },
    { id: "e1793953641214iq7a", leaf: "gl-childhold", date: "2026-11-06", v: { mins: "10" }, at: 1793953641214 },
    { id: "e179395378219764sj", leaf: "hq-sit", date: "2026-11-06", v: { mins: "1.25" }, at: 1793953782197 },
    { id: "e17939539207237jrg", leaf: "hq-lunge", date: "2026-11-06", v: { mins: "2" }, at: 1793953920724 },
    { id: "e1794478953849ibix", leaf: "mb-arch", date: "2026-11-12", v: { mins: "1,1,1" }, at: 1794478953849 },
    { id: "e1794479214478ncuh", leaf: "hm-long", date: "2026-11-12", v: { mins: "3" }, at: 1794479214478 },
    { id: "e1794479429564mvx5", leaf: "mb-pancake", date: "2026-11-12", v: { mins: "2" }, at: 1794479429564 },
    { id: "e1794912499462wtig", leaf: "mb-sphinx", date: "2026-11-17", v: { mins: "4" }, at: 1794912499462 },
    { id: "e17949127439773iqo", leaf: "mb-arch", date: "2026-11-17", v: { mins: "1,1,1" }, at: 1794912743977 },
    { id: "e1794913375517qcyl", leaf: "gl-fig4", date: "2026-11-17", v: { mins: "1,1,3,3" }, at: 1794913375517 },
    { id: "e17949142160408gtd", leaf: "hm-long", date: "2026-11-17", v: { mins: "7" }, at: 1794914216040 },
    { id: "e1794914461304t8wp", leaf: "ih-frog", date: "2026-11-17", v: { mins: "3.25" }, at: 1794914461304 },
    { id: "e17949146269370ie2", leaf: "cs-side", date: "2026-11-17", v: { mins: "2" }, at: 1794914626937 },
    { id: "e1795164045338byq9", leaf: "up10", date: "2026-11-20", v: { reps: "10,10,10" }, at: 1795164045338 },
    { id: "e1795164053894r6qq", leaf: "up4", date: "2026-11-20", v: { weight: "6", reps: "15,15,15" }, at: 1795164053894 },
    { id: "e1795164063217m9n4", leaf: "up5", date: "2026-11-20", v: { weight: "2", reps: "12,12,12,12" }, at: 1795164063217 },
    { id: "e1795164070120ccxi", leaf: "up6", date: "2026-11-20", v: { weight: "6", reps: "15,15,15,15" }, at: 1795164070120 },
    { id: "e1795164952520xs0c", leaf: "up1", date: "2026-11-20", v: { weight: "20", reps: "10,10,10" }, at: 1795164952520 },
    { id: "e1795164959089tbqw", leaf: "up8", date: "2026-11-20", v: { weight: "6", reps: "12,12,10" }, at: 1795164959089 },
    { id: "e1795165594455yic9", leaf: "up9", date: "2026-11-20", v: { weight: "14", reps: "10,7" }, at: 1795165594455 },
    { id: "e1795165599386lg1d", leaf: "up3", date: "2026-11-20", v: { weight: "14", reps: "10,7" }, at: 1795165599386 },
    { id: "e1795165833792towq", leaf: "gl-child", date: "2026-11-20", v: { mins: "3" }, at: 1795165833792 },
    { id: "e1795166140677lo6n", leaf: "gl-pigeon", date: "2026-11-20", v: { mins: "1,1,1,1," }, at: 1795166140677 },
    { id: "e1795166297634fz6u", leaf: "hq-nordic", date: "2026-11-20", v: { mins: "0.5,0.5,0.35,0.35" }, at: 1795166297634 },
    { id: "e17952682313425yrf", leaf: "cs-puppy", date: "2026-11-21", v: { mins: "1" }, at: 1795268231342 },
    { id: "e1795338010401she2", leaf: "up12", date: "2026-11-22", v: { weight: "6", reps: "15,15,15" }, at: 1795338010401 },
    { id: "e1795339127303c589", leaf: "up7", date: "2026-11-22", v: { reps: "20,20,20" }, at: 1795339127303 },
    { id: "e1795339136236lb1r", leaf: "up11", date: "2026-11-22", v: { weight: "39", reps: "10,10,10" }, at: 1795339136236 },
    { id: "e1795339143569p33r", leaf: "ab2", date: "2026-11-22", v: { reps: "30,30" }, at: 1795339143569 },
    { id: "e1795339150104uvxy", leaf: "ab4", date: "2026-11-22", v: { reps: "5,5" }, at: 1795339150104 },
    { id: "e1795339562493j0en", leaf: "lo3b", date: "2026-11-22", v: { reps: "120,120,62,62," }, at: 1795339562493 },
    { id: "e1795339980713y3gw", leaf: "ab1", date: "2026-11-22", v: { mins: "1,1,1,1" }, at: 1795339980714 },
    { id: "e17953404298267qlq", leaf: "lo3c", date: "2026-11-22", v: { reps: "10,6" }, at: 1795340429826 },
    { id: "e1795340438979zv44", leaf: "lo1w", date: "2026-11-22", v: { reps: "1,1,1,1" }, at: 1795340438979 },
    { id: "e1795340455179vndu", leaf: "mb-twist", date: "2026-11-22", v: { mins: "10,10" }, at: 1795340455179 },
    { id: "e179536366080008c2", leaf: "rn-a", date: "2026-11-22", v: { distance: "4.52", time: "27.36", desc: "" }, at: 1795363660800 },
    { id: "e1795532959067eowi", leaf: "lo3a", date: "2026-11-24", v: { reps: "10,10" }, at: 1795532959067 },
    { id: "e1795533508976095f", leaf: "lo1a", date: "2026-11-24", v: { weight: "20,30,30,40", reps: "10,10,10,10" }, at: 1795533508976 },
    { id: "e1795533527872wccj", leaf: "lo2w", date: "2026-11-24", v: { reps: "20,20" }, at: 1795533527872 },
    { id: "e17955335355669uzw", leaf: "lo2c", date: "2026-11-24", v: { reps: "10,10,10" }, at: 1795533535566 },
    { id: "e1795533869901fwbx", leaf: "wu-dh", date: "2026-11-24", v: { reps: "2" }, at: 1795533869901 },
    { id: "e1795534666033zx4m", leaf: "lo2b", date: "2026-11-24", v: { weight: "7.9,10.2,12.5,14.7", reps: "10,10,10,14" }, at: 1795534666033 },
    { id: "e1795534677240qoko", leaf: "lo1b", date: "2026-11-24", v: { reps: "10,10,14" }, at: 1795534677240 },
    { id: "e17955351611410upw", leaf: "hb-sit", date: "2026-11-24", v: { mins: "5" }, at: 1795535161141 },
    { id: "e1795535528358zgff", leaf: "cs-pray", date: "2026-11-24", v: { mins: "1" }, at: 1795535528358 },
    { id: "e1795535534451hbkk", leaf: "cs-puppy", date: "2026-11-24", v: { mins: "1" }, at: 1795535534451 },
    { id: "e1795535687389rfcw", leaf: "hq-lunge", date: "2026-11-24", v: { mins: "1,1" }, at: 1795535687389 },
    { id: "e1795535863757lkb5", leaf: "mb-wheel", date: "2026-11-24", v: { mins: "0.1" }, at: 1795535863757 },
    { id: "e1795719018053fuf1", leaf: "rn-b", date: "2026-11-26", v: { distance: "2.65", time: "16", desc: "" }, at: 1795719018053 },
    { id: "e1795766754199s1mh", leaf: "ab4", date: "2026-11-27", v: { reps: "5,4" }, at: 1795766754199 },
    { id: "e1795766967888pfi4", leaf: "ab2", date: "2026-11-27", v: { reps: "30,30,20" }, at: 1795766967888 },
    { id: "e179576721625797tc", leaf: "ab1", date: "2026-11-27", v: { mins: "1,1" }, at: 1795767216257 },
    { id: "e1795768161899o0dh", leaf: "ih-vwall", date: "2026-11-27", v: { mins: "4" }, at: 1795768161899 },
    { id: "e1795768392397ihrr", leaf: "gl-childhold", date: "2026-11-27", v: { mins: "3.5" }, at: 1795768392397 },
    { id: "e1795768538445xlbm", leaf: "gl-fig4", date: "2026-11-27", v: { mins: "1,1" }, at: 1795768538445 },
    { id: "e1795868480497tw4l", leaf: "rn-a", date: "2026-11-28", v: { distance: "6.52", time: "38.34", desc: "" }, at: 1795868480497 },
    { id: "e1795962967136ejpf", leaf: "wu-skill", date: "2026-11-29", v: { skill: "Falling practise", reps: "4" }, at: 1795962967136 },
    { id: "e1795967860546k4de", leaf: "up1", date: "2026-11-29", v: { weight: "18", reps: "12,12,12,12" }, at: 1795967860547 },
    { id: "e17959678690863gw2", leaf: "up8", date: "2026-11-29", v: { weight: "8", reps: "10,10,10,10" }, at: 1795967869086 },
    { id: "e1795968568262edga", leaf: "up9", date: "2026-11-29", v: { weight: "16", reps: "10,10,15" }, at: 1795968568262 }
  ];

  var entries = [];
  var state = { view: 'home', disc: null, block: null, leaf: null, toast: null, cal: false };
  var intents = {};
  var timer = null;

  var LEAF = {}, DISC = {}, BLOCK = {};
  Object.keys(DATA).forEach(function (d) {
    DATA[d].blocks.forEach(function (b) {
      BLOCK[b.id] = b;
      b.children.forEach(function (c) { LEAF[c.id] = c; DISC[c.id] = d; c.blockId = b.id; });
    });
  });
  function leafById(id) { return LEAF[id] || null; }
  function blockById(id) { return BLOCK[id] || null; }

  function today() { return new Date(); }
  function intentKey(d) { return dstr(today()) + '|' + d; }
  function getIntent(d) { return intents[intentKey(d)] || ''; }
  async function setIntent(d, text) {
    if (text) intents[intentKey(d)] = text; else delete intents[intentKey(d)];
    await safeSet(INTENT, JSON.stringify(intents));
  }
  function dstr(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function daysSince(iso) {
    if (!iso) return null;
    var a = new Date(iso + 'T00:00:00');
    var b = new Date(dstr(today()) + 'T00:00:00');
    return Math.round((b - a) / 86400000);
  }

  function entriesFor(leafId) {
    var out = [];
    entries.forEach(function (e, i) { if (e.leaf === leafId) out.push({ e: e, i: i }); });
    out.sort(function (x, y) {
      if (x.e.date !== y.e.date) return x.e.date < y.e.date ? 1 : -1;
      return y.i - x.i;
    });
    return out.map(function (o) { return o.e; });
  }
  function lastDate(leafId) { var e = entriesFor(leafId); return e.length ? e[0].date : null; }
  function liveKids(block) {
    return block.children.filter(function (c) { return !c.retired; });
  }
  function blockLastDate(block) {
    var best = null;
    liveKids(block).forEach(function (c) {
      var d = lastDate(c.id);
      if (d && (!best || d > best)) best = d;
    });
    return best;
  }
  function urgency(days, target) {
    if (!target) return -1;              // unscheduled: never competes for attention
    if (days === null) return 1e6;
    return days / (7 / target);
  }

  function skillOptions() {
    var base = ['Heel', 'Toe', 'Inside Flag', 'Flag'];
    entries.forEach(function (e) {
      if (e.v && e.v.skill && base.indexOf(e.v.skill) === -1) base.push(e.v.skill);
    });
    return base;
  }

  // split a comma list, dropping blanks left by a trailing or doubled comma
  function parts(s) {
    return String(s === undefined || s === null ? '' : s).split(',')
      .map(function (x) { return x.trim(); })
      .filter(function (x) { return x !== ''; });
  }
  // A session is counts per grade — "6a:1,6b:3" — plus how many of those were falls.
  // An older entry is one count at one grade; it reads as a session of one grade.
  var GRADES_DEFAULT = ['5+', '6a', '6a+', '6b', '6b+', '6c', '6c+'];
  function gradesOf(leaf) { return leaf.grades || GRADES_DEFAULT; }
  function countMap(str) {
    var got = {};
    String(str || '').split(',').forEach(function (part) {
      var bit = part.split(':');
      if (bit.length === 2) { var n = parseInt(bit[1], 10); if (n > 0) got[bit[0].trim()] = n; }
    });
    return got;
  }
  function mapStr(got, order) {
    return order.filter(function (g) { return got[g] > 0; })
      .map(function (g) { return g + ':' + got[g]; }).join(',');
  }
  function mixOf(leaf, v) {
    var got = countMap(v && v.mix), fell = countMap(v && v.fell);
    if (!v || (!v.mix && v.count && v.grade)) {        // the old one-grade shape
      var legacy = parseInt(v && v.count, 10);
      if (legacy > 0) got[String(v.grade).trim()] = legacy;
    }
    var known = gradesOf(leaf);
    var extra = Object.keys(got).filter(function (g) { return known.indexOf(g) < 0; });
    return known.concat(extra).map(function (g) {
      var n = got[g] || 0, f = Math.min(n, fell[g] || 0);
      return { g: g, n: n, fell: f, clean: n - f };
    });
  }
  // what one dot stands for: a climb, or a double lap
  function mixNoun(leaf) { return leaf.noun || 'climb'; }
  function mixCount(leaf, n) { return n + ' ' + mixNoun(leaf) + (n === 1 ? '' : 's'); }
  function mixTotal(leaf, v) {
    return mixOf(leaf, v).reduce(function (a, x) { return a + x.n; }, 0);
  }
  function mixFalls(leaf, v) {
    return mixOf(leaf, v).reduce(function (a, x) { return a + x.fell; }, 0);
  }
  function mixTop(leaf, v) {
    var hit = mixOf(leaf, v).filter(function (x) { return x.n; });
    return hit.length ? hit[hit.length - 1].g : null;
  }
  function mixColour(leaf, g) {
    var all = gradesOf(leaf), i = all.indexOf(g);
    if (i < 0) i = all.length - 1;
    var step = all.length < 2 ? 7 : 1 + Math.round(i * 6 / (all.length - 1));
    return 'var(--g' + Math.max(1, Math.min(7, step)) + ')';
  }
  function nums(s) {
    return String(s || '').split(',').map(function (x) { return parseFloat(x.trim()); })
      .filter(function (n) { return !isNaN(n); });
  }
  function secs(t) {
    var p = String(t).trim().split('.');
    var m = parseInt(p[0], 10) || 0;
    var s = p.length > 1 ? parseInt(String(p[1]).padEnd(2, '0').slice(0, 2), 10) || 0 : 0;
    return m * 60 + s;
  }
  function fmtMin(total) {
    var m = Math.floor(total / 60), s = Math.round(total % 60);
    return m + ':' + String(s).padStart(2, '0');
  }

  function totalOf(leaf, v) {
    if (leaf.metric === 'reps' || leaf.metric === 'skill') {
      var n = nums(v.reps);
      if (!n.length) return null;
      return n.reduce(function (a, b) { return a + b; }, 0) + ' ' + (leaf.unit || 'total');
    }
    if (leaf.metric === 'times') {
      var parts = String(v.times || '').split(',').filter(function (x) { return x.trim(); });
      if (!parts.length) return null;
      return fmtMin(parts.reduce(function (a, x) { return a + secs(x); }, 0)) + ' on wall';
    }
    if (leaf.metric === 'weight') {
      var vl = volumeLoad(v);
      if (vl) return (Math.round(vl * 100) / 100) + ' kg lifted';   // decimal plates, so round
      // bodyweight, or logged before this exercise took a weight
      var rr = nums(v.reps);
      return rr.length ? rr.reduce(function (a, b) { return a + b; }, 0) + ' reps' : null;
    }
    if (leaf.metric === 'hold') {
      if (!nums(heldOf(leaf, v)).length) return null;
      return heldTotal(leaf, v) + (leaf.inSecs ? ' sec held' : ' min held');
    }
    if (leaf.metric === 'volume') { return (nums(v.count)[0] || 0) + ' total'; }
    if (leaf.metric === 'mix') return mixCount(leaf, mixTotal(leaf, v));
    if (leaf.metric === 'sends') { return sentOf(v) + ' of ' + triedOf(v) + ' sent'; }
    if (leaf.metric === 'attempts') { return (nums(v.count)[0] || 0) + ' tries'; }
    return null;
  }

  // a hold entered before Lying leg raise moved to minutes was stored as reps
  function minsOf(v) {
    return (v.mins !== undefined && v.mins !== '') ? v.mins : (v.reps || '');
  }
  // What was held, in the unit the exercise is measured in. Exercises that moved to
  // seconds still have older entries in minutes: those convert, except a figure of 10
  // or more, which was seconds typed into the minutes box.
  function heldOf(leaf, v) {
    if (!leaf.inSecs) return minsOf(v);
    if (v.secs !== undefined && v.secs !== '') return v.secs;
    return nums(minsOf(v)).map(function (x) { return x >= 10 ? x : Math.round(x * 60); }).join(',');
  }
  function heldTotal(leaf, v) {
    return Math.round(nums(heldOf(leaf, v)).reduce(function (a, b) { return a + b; }, 0) * 100) / 100;
  }
  // weight and reps pair up set by set; one weight applies to every set
  function sets(v) {
    var w = nums(v.weight), r = nums(v.reps);
    var n = Math.max(w.length, r.length, 1);
    var out = [];
    for (var i = 0; i < n; i++) {
      out.push({ w: w.length ? (w[i] !== undefined ? w[i] : w[w.length - 1]) : null,
                 r: r.length ? (r[i] !== undefined ? r[i] : null) : null });
    }
    return out;
  }
  function volumeLoad(v) {
    return sets(v).reduce(function (a, s) { return a + ((s.w || 0) * (s.r || 0)); }, 0);
  }

  function sentOf(v) { return nums(v.sent)[0] || 0; }
  function triedOf(v) {
    var t = nums(v.tried)[0];
    if (t === undefined) t = nums(v.count)[0];   // entries logged before sends existed
    return t || 0;
  }

  function raw(leaf, v) {
    if (leaf.metric === 'times') return parts(v.times).join(' / ');
    if (leaf.metric === 'volume') return v.count + ' \u00d7 ' + (v.grade || '\u2014');
    if (leaf.metric === 'mix') {
      var bits = mixOf(leaf, v).filter(function (x) { return x.n; }).reverse()
        .map(function (x) { return x.n + '\u00d7' + x.g; });
      var f = mixFalls(leaf, v);
      return (bits.length ? bits.join(', ') : '\u2014') + (f ? ' \u00b7 ' + f + ' fell' : '');
    }
    if (leaf.metric === 'attempts') return v.count + ' tries';
    if (leaf.metric === 'sends') return sentOf(v) + ' clean / ' + triedOf(v) + ' tried' +
      (v.grade ? ' \u00b7 ' + v.grade : '') + (v.note ? ' \u00b7 ' + v.note : '');
    if (leaf.metric === 'note') return (v.text || '').replace(/\s+/g, ' ').slice(0, 80) +
      ((v.text || '').length > 80 ? '\u2026' : '');
    if (leaf.metric === 'reps') return String(v.reps).replace(/[\s,]+$/, '');   // keep it as typed, bar a trailing comma
    if (leaf.metric === 'skill') return (v.skill || '?') + ' — ' + v.reps;
    if (leaf.metric === 'hold') return parts(heldOf(leaf, v)).map(function (x) { return x + (leaf.inSecs ? 's' : 'm'); }).join(' / ');
    if (leaf.metric === 'weight') {
      if (nums(v.weight).length > 1) {
        return sets(v).map(function (s) {
          return s.w + 'kg' + (s.r ? ' \u00d7 ' + s.r : '');
        }).join(', ');
      }
      return (v.weight ? v.weight + 'kg' : '') + (v.reps ? (v.weight ? ' \u00d7 ' : '') + v.reps : '');
    }
    if (leaf.metric === 'run') {
      var d = parseFloat(v.distance) || 0, t = secs(v.time);
      if (!d || !t) return v.distance + 'km';
      return fmtMin(Math.round(t / d)) + ' /km';
    }
    return '\u2014';
  }

  function brief(leaf, e) {
    if (!e) return null;
    var v = e.v, mt = leaf.metric;
    var sum = function (x) { return nums(x).reduce(function (a, b) { return a + b; }, 0); };
    if (mt === 'times') return fmtMin(String(v.times || '').split(',')
      .reduce(function (a, x) { return x.trim() ? a + secs(x) : a; }, 0));
    if (mt === 'reps') return sum(v.reps) + (leaf.unit ? ' ' + leaf.unit : '');
    if (mt === 'skill') return (v.skill || '?') + ' \u00b7 ' + sum(v.reps);
    if (mt === 'hold') return heldTotal(leaf, v) + (leaf.inSecs ? ' sec' : ' min');
    if (mt === 'volume') return v.count + ' \u00d7 ' + (v.grade || '\u2014');
    if (mt === 'mix') return mixCount(leaf, mixTotal(leaf, v));
    if (mt === 'attempts') return v.count + ' tries';
    if (mt === 'sends') return sentOf(v) + '/' + triedOf(v);
    if (mt === 'note') return 'logged';
    if (mt === 'weight') {
      return totalOf(leaf, v) || raw(leaf, v);
    }
    if (mt === 'run') {
      var dd = parseFloat(v.distance) || 0, tt = secs(v.time);
      return dd && tt ? fmtMin(Math.round(tt / dd)) + ' /km' : (v.distance || '') + 'km';
    }
    return '\u2014';
  }

  function spark(leaf, w, h, valOf) {
    var es = entriesFor(leaf.id).slice(0, 12).reverse();
    if (es.length < 2) return '';
    var f = valOf || function (e) { return score(leaf, e); };
    var vals = es.map(f);
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    var span = (hi - lo) || 1;
    var pts = vals.map(function (v, i) {
      var x = (i / (vals.length - 1)) * (w - 5) + 2.5;
      var y = (h - 3) - ((v - lo) / span) * (h - 6);
      return x.toFixed(1) + ',' + y.toFixed(1);
    });
    var last = pts[pts.length - 1].split(',');
    return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '">' +
      '<polyline points="' + pts.join(' ') + '" fill="none" stroke="currentColor" ' +
      'stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" opacity="0.75"/>' +
      '<circle cx="' + last[0] + '" cy="' + last[1] + '" r="2.6" fill="currentColor"/></svg>';
  }

  function gradeTally(leaf) {
    var tally = {}, order = [];
    entriesFor(leaf.id).forEach(function (e) {
      var g = (e.v.grade || '').trim();
      if (!g) return;
      var n = leaf.metric === 'sends' ? sentOf(e.v) : (nums(e.v.count)[0] || 0);
      if (!tally[g]) { tally[g] = 0; order.push(g); }
      tally[g] += n;
    });
    order.sort();
    return order.map(function (g) { return { grade: g, n: tally[g] }; });
  }

  // one labelled chart: a sparkline, a heading and a line of context
  function chartRow(leaf, label, valOf, caption) {
    var sv = spark(leaf, 260, 46, valOf);
    if (!sv) return '';
    return '<div class="prog-chart">' +
      '<div class="prog-head"><span class="prog-lab">' + esc(label) + '</span>' +
      '<span class="prog-fig">' + esc(caption.big) +
      ' <small>' + esc(caption.small) + '</small></span></div>' +
      '<div class="prog-spark prog-tall">' + sv + '</div></div>';
  }

  function runProgress(leaf) {
    var es = entriesFor(leaf.id);
    var kms = es.map(function (e) { return parseFloat(e.v.distance) || 0; });
    var paces = es.map(function (e) {
      var d = parseFloat(e.v.distance) || 0, t = secs(e.v.time);
      return d && t ? t / d : null;
    }).filter(function (x) { return x !== null; });
    var total = kms.reduce(function (a, b) { return a + b; }, 0);
    var h = '<div class="prog">';
    h += chartRow(leaf, 'Speed', null, {
      big: paces.length ? fmtMin(Math.round(Math.min.apply(null, paces))) + ' /km' : '\u2014',
      small: 'best pace'
    });
    h += chartRow(leaf, 'Distance', function (e) { return parseFloat(e.v.distance) || 0; }, {
      big: (Math.round(Math.max.apply(null, kms) * 100) / 100) + 'km',
      small: 'furthest'
    });
    h += '<div class="prog-line">' + es.length + ' run' + (es.length === 1 ? '' : 's') +
      ' since ' + shortDate(es[es.length - 1].date) + ' \u00b7 <b>' +
      (Math.round(total * 10) / 10) + 'km</b> in all</div>';
    return h + '</div>';
  }

  // What beats last time: one more climb, or the same number done harder.
  function mixTarget(leaf, v) {
    var rows = mixOf(leaf, v), all = gradesOf(leaf);
    var top = mixTop(leaf, v), n = mixTotal(leaf, v);
    if (!n) return 'Anything at all beats a blank.';
    var harder = all[all.indexOf(top) + 1];
    var lowest = rows.filter(function (x) { return x.n; })[0];
    var out = 'One more anywhere beats it on volume.';
    if (harder) out += ' Or the same ' + n + ' with a ' + lowest.g + ' swapped for a ' + harder + '.';
    else out += ' Or the same ' + n + ' with a ' + lowest.g + ' swapped for another ' + top + '.';
    return out;
  }

  // one row of the grid: a dot per climb, hollow if it was a fall
  function mixRow(leaf, v) {
    return gradesOf(leaf).map(function (g) {
      var hit = mixOf(leaf, v).filter(function (x) { return x.g === g; })[0] || { clean: 0, fell: 0 };
      var col = mixColour(leaf, g), out = '';
      for (var i = 0; i < hit.clean; i++) out += '<span class="dgd" style="background:' + col + '"></span>';
      for (var j = 0; j < hit.fell; j++) out += '<span class="dgd hollow" style="color:' + col + '"></span>';
      return '<span class="dgc">' + out + '</span>';
    }).join('');
  }

  function mixProgress(leaf) {
    var es = entriesFor(leaf.id);                 // newest first
    var last = es[0], n = mixTotal(leaf, last.v), top = mixTop(leaf, last.v);
    var cols = gradesOf(leaf).length;
    var style = 'grid-template-columns:46px repeat(' + cols + ',1fr)';
    var shown = state.mixAll ? es : es.slice(0, 5);

    var h = '<div class="prog">';

    // what to aim at, read before anything else
    h += '<div class="mx-aim"><div class="mx-aim-a">Last time: ' + esc(mixCount(leaf, n)) +
      (top ? ', up to ' + esc(top) : '') + '</div>' +
      '<div class="mx-aim-b">' + esc(mixTarget(leaf, last.v)) + '</div></div>';

    // then the grid itself
    h += '<div class="dg"><div class="dgh" style="' + style + '"><span></span>' +
      gradesOf(leaf).map(function (g) { return '<span>' + esc(g) + '</span>'; }).join('') + '</div>';
    h += shown.map(function (e) {
      return '<div class="dgr" style="' + style + '"><span class="dgt">' + esc(shortDate(e.date)) +
        '</span>' + mixRow(leaf, e.v) + '</div>';
    }).join('');
    h += '</div>';

    if (es.length > 5) {
      h += '<button class="mx-more" id="mixmore">' +
        (state.mixAll ? 'Show the last 5 only' : 'Show all ' + es.length + ' sessions') + '</button>';
    }

    h += '<div class="mx-key"><span class="dgd" style="background:var(--g5)"></span>clean' +
      '<span class="dgd hollow" style="color:var(--g5);margin-left:14px"></span>fell or took</div>';

    h += '<div class="prog-line">' + es.length + ' session' + (es.length === 1 ? '' : 's') +
      ' \u00b7 <b>' + es.reduce(function (a, e) { return a + mixTotal(leaf, e.v); }, 0) +
      '</b> ' + esc(mixNoun(leaf)) + 's in all</div>';
    return h + '</div>';
  }

  function progress(leaf) {
    var es = entriesFor(leaf.id);
    if (!es.length) return '';
    if (leaf.metric === 'mix') return mixProgress(leaf);
    if (leaf.metric === 'run' && es.length > 1) return runProgress(leaf);
    var h = '<div class="prog">';
    var sv = spark(leaf, 220, 34);
    if (sv) {
      var first = es[es.length - 1], last = es[0];
      var up = score(leaf, last) - score(leaf, first);
      h += '<div class="prog-top"><div class="prog-spark">' + sv + '</div>' +
        '<div class="prog-n">' + es.length + ' session' + (es.length === 1 ? '' : 's') +
        '<small>since ' + shortDate(first.date) + '</small></div></div>';
      if (leaf.metric !== 'note' && es.length > 1) {
        h += '<div class="prog-line">' + (up > 0 ? '\u2191 up' : up < 0 ? '\u2193 down' : 'level') +
          ' on your first \u00b7 best ' + esc(brief(leaf, bestEntry(leaf.id))) + '</div>';
      }
    }
    var gt = gradeTally(leaf);
    if (gt.length) {
      h += '<div class="prog-line">' + gt.map(function (x) {
        return '<b>' + esc(x.grade) + '</b> \u00d7' + x.n;
      }).join(' &nbsp; ') + '</div>';
    }
    if (leaf.metric === 'sends') {
      var sent = 0, tried = 0;
      es.forEach(function (e) { sent += sentOf(e.v); tried += triedOf(e.v); });
      h += '<div class="prog-line">' + sent + ' clean from ' + tried + ' tries' +
        (tried ? ' \u00b7 ' + Math.round(sent / tried * 100) + '%' : '') + '</div>';
    }
    return h + '</div>';
  }

  function shortDate(iso) {
    var d = new Date(iso + 'T00:00:00');
    return d.getDate() + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()];
  }

  function recap(d) {
    var h = '<div class="recap">';
    DATA[d].blocks.forEach(function (b) {
      var days = daysSince(blockLastDate(b));
      h += '<div class="recap-b"><span>' + esc(b.name) + '</span><span class="recap-d">' +
        (days === null ? 'never' : days === 0 ? 'today' : days === 1 ? '1 day' : days + ' days') +
        '</span></div>';
      var kids = liveKids(b).filter(function (c) { return entriesFor(c.id).length; });
      if (!kids.length) { h += '<div class="recap-r recap-none">nothing logged yet</div>'; return; }
      kids.forEach(function (c) {
        var last = entriesFor(c.id)[0], bst = bestEntry(c.id);
        var isPB = bst && last && bst.id === last.id;
        h += '<div class="recap-r"><span class="recap-n">' + esc(c.name) + '</span>' +
          '<span class="recap-v">' + esc(brief(c, last)) +
          (isPB ? '<em>best</em>' : '<small>best ' + esc(brief(c, bst)) + '</small>') +
          '</span></div>';
      });
    });
    return h + '</div>';
  }

  function describe(leaf, e) {
    if (!e) return null;
    var r = raw(leaf, e.v), t = totalOf(leaf, e.v);
    if (leaf.metric === 'run') {
      var d = parseFloat(e.v.distance) || 0, s = secs(e.v.time);
      return r + (d && s ? ' \u00b7 ' + fmtMin(s) + ' \u00b7 ' + d + 'km' : '');
    }
    if (!t) return r;
    if (leaf.metric === 'mix') {
      var n = mixTotal(leaf, e.v);
      return mixCount(leaf, n) + (r === '\u2014' ? '' : ' \u00b7 ' + r);
    }
    if (leaf.metric === 'volume' || leaf.metric === 'attempts' ||
        leaf.metric === 'sends' || leaf.metric === 'note') return r;
    var multi = (leaf.metric === 'weight' ? (volumeLoad(e.v) ? 2 : sets(e.v).length) :
      leaf.metric === 'reps' || leaf.metric === 'skill' ? nums(e.v.reps).length : leaf.metric === 'hold' ? nums(heldOf(leaf, e.v)).length :
      String(e.v.times || '').split(',').filter(function (x) { return x.trim(); }).length) > 1;
    return multi ? r + ' \u00b7 ' + t : r;
  }

  function score(leaf, e) {
    var v = e.v;
    if (leaf.metric === 'times') return String(v.times || '').split(',').reduce(function (a, x) { return x.trim() ? a + secs(x) : a; }, 0);
    if (leaf.metric === 'volume' || leaf.metric === 'attempts') return nums(v.count)[0] || 0;
    if (leaf.metric === 'mix') {
      var top = mixTop(leaf, v);
      return (top ? gradesOf(leaf).indexOf(top) + 1 : 0) * 1000 + mixTotal(leaf, v);
    }
    if (leaf.metric === 'sends') return sentOf(v) * 1000 + triedOf(v);
    if (leaf.metric === 'note') return 0;
    if (leaf.metric === 'reps' || leaf.metric === 'skill') return nums(v.reps).reduce(function (a, b) { return a + b; }, 0);
    if (leaf.metric === 'hold') return heldTotal(leaf, v);
    if (leaf.metric === 'weight') {
      // most lifted in total wins, weight x reps over every set; with no weight, most reps
      return volumeLoad(v) + nums(v.reps).reduce(function (a, b) { return a + b; }, 0) / 1e6;
    }
    if (leaf.metric === 'run') {
      var d = parseFloat(v.distance) || 0, t = secs(v.time);
      if (!d || !t) return -1e9;
      return -(t / d);
    }
    return 0;
  }
  function bestEntry(leafId) {
    var leaf = leafById(leafId), es = entriesFor(leafId);
    if (!es.length) return null;
    return es.reduce(function (a, b) { return score(leaf, b) > score(leaf, a) ? b : a; });
  }

  async function safeSet(k, v) {
    try { await window.storage.set(k, v); return true; } catch (err) { return false; }
  }
  async function tryGet(k) {
    try { var r = await window.storage.get(k); return r && r.value ? r.value : null; }
    catch (err) { return undefined; }
  }

  async function load() {
    diag.ephemeral = !!(window.storage && window.storage.blocked);
    var keys = null;
    if (window.storage && typeof window.storage.list === 'function') {
      try { var lr = await window.storage.list('training-'); keys = lr && lr.keys ? lr.keys : []; }
      catch (err) { keys = null; }
    }
    diag.keys = keys || [];

    var present = keys === null ? null : keys.indexOf(STORE) !== -1;
    var rawVal = present === false ? null : await tryGet(STORE);
    var parsed = null, unreadable = false;

    if (rawVal === undefined) unreadable = true;
    else if (rawVal !== null) {
      try { parsed = JSON.parse(rawVal); } catch (err) { unreadable = true; }
    }

    if (parsed && parsed.length) {
      entries = parsed;
      diag.state = 'ok';
      diag.msg = entries.length + ' entries loaded.';
    } else if (unreadable || present === null) {
      entries = [];
      diag.state = 'error';
      diag.msg = 'Could not tell whether you have saved data here. NOTHING has been written \u2014 ' +
        'if you have history, reopening may fix it. If this really is a first run, start it off below.';
      diag.offerSeed = true;
      var b = await tryGet(BACKUP);
      if (b) {
        try {
          var bv = JSON.parse(b);
          if (bv && bv.length) {
            entries = bv;
            diag.state = 'recovered';
            diag.msg = 'The main store would not read. Recovered ' + bv.length +
              ' entries from the backup snapshot. Check them, then export a copy.';
          }
        } catch (err2) {}
      }
    } else {
      var seededBefore = await tryGet(SEEDED);
      if (seededBefore) {
        entries = [];
        diag.state = 'ok';
        diag.msg = 'The store is empty, and it has been seeded once already, so it will not be seeded again. ' +
          'If you had entries here, import a backup rather than starting over.';
      } else {
        entries = SEED.map(function (x, i) { return { id: x.id || ('seed' + i), leaf: x.leaf, date: x.date, v: x.v, at: x.at || i }; });
        await safeSet(STORE, JSON.stringify(entries));
        await safeSet(SEEDED, 'yes');
        diag.state = 'ok';
        diag.msg = 'First run. Started from the history in your climbing doc.';
      }
    }

    if ((diag.state === 'ok' || diag.state === 'recovered') && entries.length) {
      safeSet(BACKUP, JSON.stringify(entries));
    }

    var iv = await tryGet(INTENT);
    if (iv) { try { intents = JSON.parse(iv) || {}; } catch (err) { intents = {}; } }
    render();
  }

  function mergeIn(incoming) {
    if (!incoming || !incoming.length) return 0;
    var have = {};
    entries.forEach(function (e) { have[e.id] = true; });
    var added = 0;
    incoming.forEach(function (e) {
      if (e && e.id && e.leaf && e.date && e.v && !have[e.id] && leafById(e.leaf)) {
        entries.push(e); have[e.id] = true; added++;
      }
    });
    return added;
  }
  async function addEntry(leafId, v, date) {
    entries.push({ id: 'e' + Date.now() + Math.random().toString(36).slice(2, 6), leaf: leafId,
      date: date || dstr(today()), v: v, at: Date.now() });
    var wrote = await safeSet(STORE, JSON.stringify(entries));
    diag.lastWrite = wrote ? 'ok' : 'failed';
    return wrote;
  }

  function entryById(id) {
    for (var i = 0; i < entries.length; i++) if (entries[i].id === id) return entries[i];
    return null;
  }
  async function updateEntry(id, v, date) {
    var e = entryById(id);
    if (!e) return false;
    e.v = v;
    if (date) e.date = date;
    var wrote = await safeSet(STORE, JSON.stringify(entries));
    diag.lastWrite = wrote ? 'ok' : 'failed';
    return wrote;
  }
  async function removeEntry(id) {
    var before = entries.length;
    entries = entries.filter(function (e) { return e.id !== id; });
    if (entries.length === before) return false;
    var wrote = await safeSet(STORE, JSON.stringify(entries));
    diag.lastWrite = wrote ? 'ok' : 'failed';
    return wrote;
  }

  // put a logged entry back into the form, so it can be changed
  function fillFields(leaf, v) {
    var set = function (id, val) {
      var el = document.getElementById(id);
      if (el && val !== undefined && val !== null) el.value = val;
    };
    var m = leaf.metric;
    if (m === 'mix') {
      var rows = mixOf(leaf, v);
      document.querySelectorAll('.mix-row').forEach(function (row) {
        var hit = rows.filter(function (x) { return x.g === row.getAttribute('data-grade'); })[0];
        row.setAttribute('data-clean', hit ? hit.clean : 0);
        row.setAttribute('data-fell', hit ? hit.fell : 0);
      });
      return;
    }
    set('f-times', v.times); set('f-count', v.count); set('f-grade', v.grade);
    set('f-sent', v.sent); set('f-tried', v.tried); set('f-note', v.note);
    set('f-text', v.text); set('f-reps', v.reps); set('f-weight', v.weight);
    set('f-mins', heldOf(leaf, v)); set('f-skill', v.skill);
    set('f-distance', v.distance); set('f-time', v.time); set('f-desc', v.desc);
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function daysCell(days) {
    if (days === null) return '<div class="never">not yet<br>logged</div>';
    return '<div class="days">' + days + '<small>' + (days === 1 ? 'day' : 'days') + '</small></div>';
  }

  function pad(n) { return String(n).padStart(2, '0'); }
  function icsHref(hour, min) {
    var now = new Date();
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, min, 0);
    if (d <= now) d = new Date(d.getTime() + 86400000);
    var end = new Date(d.getTime() + 60 * 60000);
    var f = function (x) { return x.getFullYear() + pad(x.getMonth() + 1) + pad(x.getDate()) + 'T' + pad(x.getHours()) + pad(x.getMinutes()) + '00'; };
    var stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    var ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//training//EN', 'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      'UID:' + Date.now() + '@training',
      'DTSTAMP:' + stamp,
      'DTSTART:' + f(d),
      'DTEND:' + f(end),
      'SUMMARY:Counter-session: stretch and gym',
      'DESCRIPTION:After climbing. Antagonist work and the stretch flow.',
      'BEGIN:VALARM', 'TRIGGER:-PT10M', 'ACTION:DISPLAY', 'DESCRIPTION:Counter-session', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'
    ].join('\r\n');
    return { href: 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics), when: d };
  }

  function calPanel() {
    var a = icsHref(13, 30), b = icsHref(14, 0);
    var dayWord = a.when.getDate() === today().getDate() ? 'today' : 'tomorrow';
    return '<div class="cal"><div class="cal-t">Book the counter-session</div>' +
      '<div class="cal-s">An hour of stretch and antagonist work, ' + dayWord + ', with a 10 minute alert. ' +
      'Opens your calendar with it filled in \u2014 you still tap add.</div>' +
      '<div class="cal-btns">' +
      '<a class="btn ghost" href="' + a.href + '" download="counter-session.ics">1:30pm</a>' +
      '<a class="btn ghost" href="' + b.href + '" download="counter-session.ics">2:00pm</a>' +
      '</div></div>';
  }

  function discLastDate(d) {
    var best = null;
    DATA[d].blocks.forEach(function (b) {
      var x = blockLastDate(b);
      if (x && (!best || x > best)) best = x;
    });
    return best;
  }
  function discNextUp(d) {
    var worst = null, worstU = -1;
    DATA[d].blocks.forEach(function (b) {
      var u = urgency(daysSince(blockLastDate(b)), b.target);
      if (u > worstU) { worstU = u; worst = b; }
    });
    return worst;
  }

  function viewHome() {
    var h = '<div class="datestamp">' + today().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + '</div>';
    h += '<div class="h1" style="padding-bottom:20px">Next to do</div>';
    Object.keys(DATA).forEach(function (d) {
      var next = discNextUp(d);
      var days = daysSince(discLastDate(d));
      var urgent = !DATA[d].untracked &&
        (days === null || urgency(daysSince(blockLastDate(next)), next.target) >= 1);
      h += '<button class="row' + (urgent ? ' urgent' : '') + '" data-go="blocks" data-disc="' + d + '">' +
        '<div class="row-main"><div class="row-title">' + DATA[d].name + '</div>' +
        '<div class="row-sub">' + esc(DATA[d].untracked ? 'whenever you get out' : next.name.toLowerCase()) +
        '</div></div>' + daysCell(days) + '</button>';
    });
    h += viewDays();
    h += '<button class="row" data-go="data" style="min-height:52px">' +
      '<div class="row-main"><div class="row-title" style="font-size:15px">Data and backup</div>' +
      '<div class="row-sub">' + entries.length + ' entries \u00b7 export a copy</div></div></button>';
    if (diag.ephemeral) {
      h = '<div class="warnbox bad" style="margin-top:16px"><b>Nothing is being saved.</b> ' +
        'This browser is refusing storage \u2014 private mode, or out of space. Anything you log ' +
        'will vanish when you close the app. Export from Data and backup before you do.</div>' + h;
    }
    if (diag.state === 'error') {
      h = '<div class="warnbox bad" style="margin-top:16px">' + esc(diag.msg) +
        (diag.offerSeed ? '<button class="btn ghost" id="seednow" style="margin-top:12px">Start fresh from my doc history</button>' : '') +
        '</div>' + h;
    }
    return h;
  }

  function viewDays() {
    var byDate = {};
    entries.forEach(function (e) { (byDate[e.date] = byDate[e.date] || []).push(e); });
    var dates = Object.keys(byDate).sort().reverse().slice(0, 12);
    var h = '<div class="section">Day by day</div>';
    if (!dates.length) return h + '<div class="empty">Nothing logged yet. Once you start, each day\u2019s work shows here with your best ever beside it.</div>';
    dates.forEach(function (dt) {
      var d = new Date(dt + 'T00:00:00');
      var ds = daysSince(dt);
      var label = ds === 0 ? 'Today' : ds === 1 ? 'Yesterday' :
        d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
      var list = byDate[dt].slice().sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
      var seq = [], seen = null;
      list.forEach(function (e) {
        var lf = leafById(e.leaf);
        if (!lf) return;
        var bn = blockById(lf.blockId).name;
        if (bn !== seen) { seq.push(bn); seen = bn; }
      });
      h += '<div class="day"><div class="day-h">' + label + (ds > 1 ? ' \u00b7 ' + ds + ' days ago' : '') + '</div>';
      Object.keys(DATA).forEach(function (dk) {
        var it = intents[dt + '|' + dk];
        if (it) h += '<div class="day-intent">' + esc(it) + '</div>';
      });
      if (seq.length > 1) h += '<div class="seq">' + seq.map(esc).join(' \u2192 ') + '</div>';
      list.forEach(function (e) {
        var leaf = leafById(e.leaf);
        if (!leaf) return;
        var best = bestEntry(e.leaf);
        var isBest = best && best.id === e.id;
        var dot = '<div class="dot" style="background:' + DATA[DISC[e.leaf]].colour + '"></div>';
        if (leaf.metric === 'note') {
          h += '<div class="log log-stack">' + dot +
            '<div class="log-body"><div class="log-n">' + esc(leaf.name) + '</div>' +
            '<div class="log-text">' + esc(e.v.text || '') + '</div></div></div>';
          return;
        }
        h += '<div class="log">' + dot +
          '<div class="log-n">' + esc(leaf.name) + '</div>' +
          '<div class="log-v">' + esc(describe(leaf, e)) + '<small>' +
          (isBest ? 'best ever' : 'best ' + esc(describe(leaf, best))) + '</small></div></div>';
      });
      h += '</div>';
    });
    return h;
  }

  function viewData() {
    var days = {};
    entries.forEach(function (e) { days[e.date] = 1; });
    var h = '<div class="h1">Data and backup</div>';
    var cls = diag.state === 'error' ? 'warnbox bad' : diag.state === 'recovered' ? 'warnbox' : 'warnbox good';
    h += '<div class="' + cls + '">' + esc(diag.msg) + '</div>';
    h += '<div class="lb"><div class="lb-cell"><div class="lb-k">Entries held</div><div class="lb-v">' + entries.length + '</div></div>' +
      '<div class="lb-cell"><div class="lb-k">Days logged</div><div class="lb-v">' + Object.keys(days).length + '</div></div></div>';
    h += '<div class="section">Storage keys that exist</div><div class="hist">' +
      (diag.keys.length ? diag.keys.map(esc).join('<br>') : 'none found \u2014 this is the telling bit') + '</div>';
    h += '<div class="section">Export \u2014 keep a copy somewhere that is not this app</div>';
    h += '<textarea id="exp" readonly>' + esc(JSON.stringify(entries)) + '</textarea>';
    h += '<div class="btnrow">' +
      '<button class="btn ghost" id="download">Download file</button>' +
      '<button class="btn ghost" id="copy">Copy it</button></div>';
    h += '<div class="hint">Download gives you a .json file \u2014 use that for a full backup or to ' +
      'send on. Copying puts the same thing on the clipboard, but a long paste can get cut short.</div>';
    h += '<div class="section">Import</div>';
    h += '<textarea id="imp" placeholder="Paste an export here"></textarea>';
    h += '<button class="btn ghost" id="doimport">Merge it in</button>';
    h += '<div class="hint">Importing only adds what is missing, matched on entry id. It never deletes or replaces anything already here, so importing an old copy is always safe.</div>';
    return h;
  }

  function viewIntent() {
    var d = state.disc;
    var h = '<div class="intent-wrap">';
    h += '<div class="intent-kicker">Before you start</div>';
    h += '<div class="intent-h">What is today\u2019s ' + esc(DATA[d].name.toLowerCase()) + ' session for?</div>';
    h += '<div class="intent-sub">Here is where you are. Write today\u2019s intention against it \u2014 you will see it on every screen while you train.</div>';
    h += recap(d);
    h += '<div class="section" style="padding-top:16px">Today\u2019s intention</div>';
    h += '<textarea id="f-intent" rows="5" placeholder="Today I am climbing.&#10;Training, then endurance.&#10;I will commit to 5 boulders.">' +
      esc(getIntent(d)) + '</textarea>';
    var ps = PROMPTS[d] || [];
    if (ps.length) {
      h += '<div class="section" style="padding-top:6px">Or tap one to add it</div><div class="chips">' +
        ps.map(function (t) { return '<button class="chip" data-chip="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') +
        '</div>';
    }
    h += '<button class="btn" id="intent-go" style="margin-top:20px">Start the session</button>';
    h += '<button class="btn ghost" id="intent-skip" style="margin-top:10px">Skip for now</button>';
    h += '</div>';
    return h;
  }

  function intentBanner() {
    if (state.disc !== 'climbing') return '';
    var t = getIntent(state.disc);
    if (!t) return '<button class="banner banner-empty" data-go="intent-edit">' +
      '<div class="banner-k">Today\u2019s intention</div>' +
      '<div class="banner-t">Tap to set one before you start</div></button>';
    return '<button class="banner" data-go="intent-edit"><div class="banner-k">Today\u2019s intention</div>' +
      '<div class="banner-t">' + esc(t) + '</div></button>';
  }

  function viewBlocks() {
    var d = state.disc;
    var h = '<div class="h1">' + DATA[d].name + '</div>';
    h += '<div class="section">Blocks</div>';
    var next = discNextUp(d);
    DATA[d].blocks.forEach(function (b) {
      var days = daysSince(blockLastDate(b));
      var urgent = !DATA[d].untracked && b.id === next.id &&
        (days === null || urgency(days, b.target) >= 1);
      var sub = !b.target ? 'no schedule' :
        b.target > 1 ? 'target ' + b.target + '\u00d7 a week' : 'target weekly';
      if (b.metricLabel) sub = b.metricLabel + ' \u00b7 ' + sub;
      h += '<button class="row' + (urgent ? ' urgent' : '') + '" data-go="list" data-block="' + b.id + '">' +
        '<div class="row-main"><div class="row-title">' + esc(b.name) + '</div>' +
        '<div class="row-sub">' + esc(sub) + '</div></div>' + daysCell(days) + '</button>';
    });
    return h;
  }

  function viewList() {
    var b = blockById(state.block);
    var h = '<div class="h1">' + esc(b.name) + '</div>';
    h += '<div class="section">' + (b.kind === 'pick' ? 'Pick one \u2014 or several, logged separately' : 'Work through these') + '</div>';
    var stalest = null;
    if (b.kind === 'pick') {
      liveKids(b).forEach(function (c) {
        var u = urgency(daysSince(lastDate(c.id)), b.target);
        if (!stalest || u > stalest.u) stalest = { id: c.id, u: u };
      });
    }
    liveKids(b).forEach(function (c) {
      var days = daysSince(lastDate(c.id));
      var urgent = !!(stalest && stalest.id === c.id);
      var last = describe(c, entriesFor(c.id)[0]);
      var best = describe(c, bestEntry(c.id));
      var sub = last ? 'last ' + last + (best && best !== last ? ' \u00b7 best ' + best : '') : (c.note || 'no history yet');
      h += '<button class="row' + (urgent ? ' urgent' : '') + '" data-go="entry" data-leaf="' + c.id + '">' +
        '<div class="row-main"><div class="row-title">' + esc(c.name) + '</div>' +
        '<div class="row-sub">' + esc(sub) + '</div></div>' + daysCell(days) + '</button>';
    });
    var gone = b.children.filter(function (c) { return c.retired; });
    if (gone.length) {
      h += '<div class="section">Retired \u2014 history kept, not in the rotation</div>';
      gone.forEach(function (c) {
        var last = describe(c, entriesFor(c.id)[0]);
        h += '<button class="row" data-go="entry" data-leaf="' + c.id + '" style="opacity:0.55">' +
          '<div class="row-main"><div class="row-title">' + esc(c.name) + '</div>' +
          '<div class="row-sub">' + esc(last ? 'last ' + last : 'never logged') + '</div></div></button>';
      });
    }
    return h;
  }

  function fieldsFor(leaf) {
    var m = leaf.metric;
    if (m === 'times') return '<div class="field"><label>Time on wall, one per lap</label><input id="f-times" inputmode="decimal" placeholder="8.20, 5.20, 3.30"><div class="total" id="live"></div><div class="hint">Minutes and seconds, as you write them in the doc.</div></div>';
    if (m === 'volume') return '<div class="field"><label>How many</label><input id="f-count" inputmode="numeric" placeholder="7"></div>' +
      '<div class="field"><label>Grade</label><input id="f-grade" placeholder="6b+"></div>';
    if (m === 'mix') {
      return '<div class="field"><label>Tap to add a ' + esc(mixNoun(leaf)) + '</label><div class="mix">' +
        gradesOf(leaf).map(function (g) {
          var c = mixColour(leaf, g);
          return '<div class="mix-row" data-grade="' + esc(g) + '" data-clean="0" data-fell="0">' +
            '<span class="mix-g">' + esc(g) + '</span>' +
            '<span class="mix-dots"></span>' +
            '<button type="button" class="mix-add" data-kind="clean" style="color:' + c + '"' +
              ' aria-label="add a clean ' + esc(g) + '"><i style="background:' + c + '"></i></button>' +
            '<button type="button" class="mix-add" data-kind="fell" style="color:' + c + '"' +
              ' aria-label="add a ' + esc(g) + ' you fell on"><i class="hollow"></i></button>' +
            '</div>';
        }).join('') + '</div>' +
        '<div class="hint">Left button for clean, right one if you fell or took' +
        (leaf.noun === 'double lap' ? ' on either lap' : '') + '. ' +
        'Tap a dot to take it off again.</div>' +
        '<div class="total" id="live"></div></div>';
    }
    if (m === 'attempts') return '<div class="field"><label>Good attempts</label><input id="f-count" inputmode="numeric" placeholder="10"></div>';
    if (m === 'sends') return '<div class="pair">' +
      '<div class="field"><label>Sent clean</label><input id="f-sent" inputmode="numeric" placeholder="0"></div>' +
      '<div class="field"><label>Tried</label><input id="f-tried" inputmode="numeric" placeholder="4"></div></div>' +
      '<div class="field"><label>Grade, optional</label><input id="f-grade" placeholder="7a"></div>' +
      '<div class="hint">Clean means no takes and no falls. Topping it with a rest is a try, not a send.</div>' +
      '<div class="field" style="padding-top:14px"><label>Note, optional</label>' +
      '<input id="f-note" placeholder="fell at the third clip"></div>';
    if (m === 'note') return '<div class="field"><label>What happened</label>' +
      '<textarea id="f-text" rows="5" placeholder="Tallat. Worked the first three clips. Fear on the top section."></textarea></div>';
    if (m === 'reps') return '<div class="field"><label>' + (leaf.unit === 'seconds' ? 'Seconds held, per set' : 'Reps or hangs, per set') + '</label>' +
      '<input id="f-reps" inputmode="decimal" placeholder="8   or   16, 16, 16"><div class="total" id="live"></div>' +
      '<div class="hint">Comma-separate sets and they add up for you.</div></div>';
    if (m === 'skill') {
      var opts = skillOptions();
      return '<div class="field"><label>Which skill</label><select id="f-skill">' +
        opts.map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') +
        '<option value="__new">Add a new one\u2026</option></select></div>' +
        '<div class="field" id="newskill" style="display:none"><label>Name it</label>' +
        '<input id="f-newskill" placeholder="drop knee"></div>' +
        '<div class="field"><label>Good goes, per set</label>' +
        '<input id="f-reps" inputmode="decimal" placeholder="6   or   6, 4"><div class="total" id="live"></div></div>';
    }
    if (m === 'hold') return '<div class="field"><label>' + (leaf.inSecs ? 'Seconds held, per set' : 'Minutes held') + '</label><input id="f-mins" inputmode="decimal" placeholder="' + (leaf.inSecs ? '45   or   45, 30' : '5   or   5, 3') + '"><div class="total" id="live"></div></div>';
    if (m === 'weight') return '<div class="pair">' +
      '<div class="field"><label>Weight, kg</label><input id="f-weight" inputmode="decimal" placeholder="18   or   18, 20, 22"></div>' +
      '<div class="field"><label>Reps</label><input id="f-reps" inputmode="decimal" placeholder="10, 10, 10"></div></div>' +
      '<div class="total" id="live"></div>' +
      '<div class="hint">One weight covers every set. Comma-separate the weights too if they changed.</div>';
    if (m === 'run') return '<div class="field"><label>Distance, km</label><input id="f-distance" inputmode="decimal" placeholder="5.2"></div>' +
      '<div class="field"><label>Time</label><input id="f-time" inputmode="decimal" placeholder="27.40"><div class="total" id="live"></div>' +
      '<div class="hint">Minutes and seconds. Pace works itself out.</div></div>' +
      '<div class="field"><label>Notes, optional</label><input id="f-desc" placeholder="felt heavy, headwind"></div>';
    return '<div class="hint" style="padding-bottom:14px">Nothing to measure \u2014 just mark it done.</div>';
  }

  function readFields(leaf) {
    var g = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };
    var m = leaf.metric, v = {};
    if (m === 'times') { v.times = g('f-times'); if (!v.times) return null; }
    else if (m === 'volume') { v.count = g('f-count'); v.grade = g('f-grade'); if (!v.count) return null; }
    else if (m === 'mix') {
      var all = {}, fell = {};
      document.querySelectorAll('.mix-row').forEach(function (row) {
        var g = row.getAttribute('data-grade');
        var c = parseInt(row.getAttribute('data-clean'), 10) || 0;
        var f = parseInt(row.getAttribute('data-fell'), 10) || 0;
        if (c + f > 0) all[g] = c + f;
        if (f > 0) fell[g] = f;
      });
      var order = gradesOf(leaf);
      if (!Object.keys(all).length) return null;
      v.mix = mapStr(all, order);
      if (Object.keys(fell).length) v.fell = mapStr(fell, order);
    }
    else if (m === 'attempts') { v.count = g('f-count'); if (!v.count) return null; }
    else if (m === 'sends') {
      v.sent = g('f-sent') || '0'; v.tried = g('f-tried');
      v.grade = g('f-grade'); v.note = g('f-note');
      if (!v.tried) return null;
    }
    else if (m === 'note') { v.text = g('f-text'); if (!v.text) return null; }
    else if (m === 'reps') { v.reps = g('f-reps'); if (!v.reps) return null; }
    else if (m === 'hold') { var held = g('f-mins'); if (!held) return null; v[leaf.inSecs ? 'secs' : 'mins'] = held; }
    else if (m === 'skill') {
      var sel = g('f-skill');
      v.skill = sel === '__new' ? g('f-newskill') : sel;
      v.reps = g('f-reps');
      if (!v.skill || !v.reps) return null;
    }
    else if (m === 'weight') { v.weight = g('f-weight'); v.reps = g('f-reps'); if (!v.weight && !v.reps) return null; }
    else if (m === 'run') { v.distance = g('f-distance'); v.time = g('f-time'); v.desc = g('f-desc'); if (!v.distance || !v.time) return null; }
    return v;
  }

  function viewEntry() {
    var leaf = leafById(state.leaf);
    var b = blockById(leaf.blockId);
    var last = entriesFor(leaf.id)[0], best = bestEntry(leaf.id);
    var h = '<div class="h1">' + esc(leaf.name) + '</div>';
    h += '<div class="prescription" style="padding-top:8px">' + esc(leaf.note || b.metricLabel || 'Log it as you finish.') + '</div>';
    h += '<div class="lb"><div class="lb-cell"><div class="lb-k">Last</div><div class="lb-v">' +
      (last ? esc(describe(leaf, last)) + '</div><div class="lb-k" style="margin-top:5px">' + daysSince(last.date) + ' days ago' : '\u2014') + '</div></div>';
    h += '<div class="lb-cell"><div class="lb-k">Best</div><div class="lb-v">' + (best ? esc(describe(leaf, best)) : '\u2014') + '</div></div></div>';
    h += progress(leaf);
    h += fieldsFor(leaf);
    h += '<div class="when"><label for="f-date">When</label>' +
      '<input type="date" id="f-date" value="' + dstr(today()) + '" max="' + dstr(today()) + '"></div>';
    if (state.editing) {
      h += '<button class="btn" id="save">Save the change</button>';
      h += '<div class="btnrow" style="padding-top:10px">' +
        '<button class="btn ghost" id="cancel">Cancel</button>' +
        '<button class="btn ghost danger" id="del">Delete it</button></div>';
    } else {
      h += '<button class="btn" id="save">Log it</button>';
    }
    h += '<div id="err" class="hint" style="color:#F0883E"></div>';
    h += timerHTML(leaf);
    var hist = entriesFor(leaf.id).slice(0, 6);
    if (hist.length) {
      h += '<div class="section">Logged so far</div><div class="hist">' + hist.map(function (e) {
        var back = daysSince(e.date);
        var when = back === 0 ? 'today' : back === 1 ? 'yesterday' : back + ' days ago';
        return '<button class="hrow" data-entry="' + esc(e.id) + '">' +
          '<span class="hrow-w">' + when + '</span>' +
          '<span class="hrow-v">' + esc(describe(leaf, e)) + '</span>' +
          '<span class="hrow-e">Edit</span></button>';
      }).join('') + '</div><div class="hint">Tap one to change it or take it off.</div>';
    }
    return h;
  }

  function defaultTimer(leaf) { return leaf.timer || { work: 60, rest: 0, reps: 10, sets: 1, setRest: 0 }; }
  function intervalBody(leaf) {
    var t = defaultTimer(leaf);
    return '<div class="params">' +
      '<div><label>work</label><input id="p-work" inputmode="numeric" value="' + t.work + '"></div>' +
      '<div><label>rest</label><input id="p-rest" inputmode="numeric" value="' + t.rest + '"></div>' +
      '<div><label>reps</label><input id="p-reps" inputmode="numeric" value="' + t.reps + '"></div>' +
      '<div><label>sets</label><input id="p-sets" inputmode="numeric" value="' + t.sets + '"></div>' +
      '<div><label>set rest</label><input id="p-setrest" inputmode="numeric" value="' + t.setRest + '"></div>' +
      '</div>' +
      '<div class="clock" id="clock">' + t.work + '</div>' +
      '<div class="phase" id="phase">Ready \u2014 ' + t.reps + ' reps' + (t.sets > 1 ? ', ' + t.sets + ' sets' : '') + '</div>' +
      '<div class="tctl"><button id="t-go">Start</button><button id="t-add">+30s rest</button>' +
      '<button id="t-reset">Reset</button></div>';
  }
  function timerHTML(leaf) {
    return '<div class="timer">' +
      '<div class="timer-head"><div class="timer-title">Timer</div>' +
      '<div class="switch"><button data-mode="interval" class="on">Intervals</button><button data-mode="stop">Stopwatch</button></div></div>' +
      '<div id="tbody">' + intervalBody(leaf) + '</div>' +
      '<div class="warnbar">The screen stays on while a timer runs. If you hear nothing, turn the media volume up \u2014 the beep plays as media, not as a ringtone.</div>' +
      '</div>';
  }

  var wake = null;
  async function keepAwake(on) {
    try {
      if (on && !wake && navigator.wakeLock) wake = await navigator.wakeLock.request('screen');
      if (!on && wake) { wake.release(); wake = null; }
    } catch (err) {}
  }
  var actx = null;
  var LEVEL = 0.66;               // the one volume, as a share of full scale
  var comp = null;
  function audioOut() {
    // a limiter lets us push close to full scale without the crackle of clipping
    if (!comp) {
      comp = actx.createDynamicsCompressor();
      comp.threshold.value = -8; comp.knee.value = 0;
      comp.ratio.value = 20; comp.attack.value = 0.002; comp.release.value = 0.08;
      comp.connect(actx.destination);
    }
    return comp;
  }
  function beep(freq, dur) {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      var out = audioOut(), t0 = actx.currentTime;
      // fundamental plus an octave: the ear reads the stack as louder than either alone
      [[freq, 0.9], [freq * 2, 0.45]].forEach(function (pair) {
        var o = actx.createOscillator(), g = actx.createGain();
        o.connect(g); g.connect(out);
        o.frequency.value = pair[0];
        o.type = 'square';            // richer in harmonics, so it carries over gym noise
        var peak = pair[1] * LEVEL;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(peak, t0 + 0.004);   // fast attack, no click
        g.gain.setValueAtTime(peak, t0 + dur * 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.start(t0); o.stop(t0 + dur + 0.02);
      });
    } catch (err) {}
  }
  function unlockAudio() {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      // a silent one-sample play: the tap that starts the timer is what buys us sound
      var b = actx.createBuffer(1, 1, 22050), s = actx.createBufferSource();
      s.buffer = b; s.connect(actx.destination); s.start(0);
    } catch (err) {}
  }
  function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (err) {} }
  function stopTimer() {
    if (timer && timer.h) clearInterval(timer.h);
    timer = null;
    keepAwake(false);
  }
  function startInterval() {
    unlockAudio();
    var gv = function (id, d) { var el = document.getElementById(id); var n = parseInt(el ? el.value : '', 10); return isNaN(n) ? d : n; };
    var cfg = { work: gv('p-work', 30), rest: gv('p-rest', 30), reps: gv('p-reps', 8), sets: gv('p-sets', 1), setRest: gv('p-setrest', 0) };
    var seq = [];
    for (var s = 0; s < cfg.sets; s++) {
      for (var r = 0; r < cfg.reps; r++) {
        seq.push({ p: 'work', d: cfg.work, label: 'Work \u2014 rep ' + (r + 1) + ' of ' + cfg.reps + (cfg.sets > 1 ? ', set ' + (s + 1) : '') });
        if (r < cfg.reps - 1 && cfg.rest > 0) seq.push({ p: 'rest', d: cfg.rest, label: 'Rest' });
      }
      if (s < cfg.sets - 1 && cfg.setRest > 0) seq.push({ p: 'rest', d: cfg.setRest, label: 'Set rest' });
    }
    if (!seq.length) return;
    timer = { mode: 'interval', seq: seq, i: 0, end: Date.now() + seq[0].d * 1000, h: null, counted: null };
    keepAwake(true);
    beep(880, 0.22); buzz(140);
    timer.h = setInterval(tickInterval, 100);
    tickInterval();
    document.getElementById('t-go').textContent = 'Stop';
  }
  function tickInterval() {
    if (!timer || timer.mode !== 'interval') return;
    var left = Math.ceil((timer.end - Date.now()) / 1000);
    // count it down: three short ticks at 3, 2, 1 before the phase turns over
    if (left > 0 && left <= 3 && timer.counted !== left) {
      timer.counted = left;
      beep(1180, 0.07);
      buzz(60);
    }
    var clock = document.getElementById('clock'), phase = document.getElementById('phase');
    if (!clock) { stopTimer(); return; }
    if (left <= 0) {
      timer.i++;
      if (timer.i >= timer.seq.length) {
        beep(660, 0.5); buzz([200, 120, 200]);
        clock.textContent = 'Done';
        clock.className = 'clock';
        phase.textContent = 'Finished \u2014 log it above';
        stopTimer();
        var g = document.getElementById('t-go');
        if (g) g.textContent = 'Start';
        return;
      }
      timer.end = Date.now() + timer.seq[timer.i].d * 1000;
      timer.counted = null;
      beep(timer.seq[timer.i].p === 'work' ? 880 : 520, 0.22);
      buzz(timer.seq[timer.i].p === 'work' ? 140 : [60, 60, 60]);
      left = timer.seq[timer.i].d;
    }
    var cur = timer.seq[timer.i];
    clock.textContent = left;
    clock.className = 'clock ' + cur.p;
    phase.textContent = cur.label;
  }
  function startStopwatch() {
    unlockAudio();
    timer = { mode: 'stop', t0: Date.now(), laps: [], h: null };
    keepAwake(true);
    timer.h = setInterval(tickStop, 100);
    document.getElementById('t-go').textContent = 'Lap';
  }
  function tickStop() {
    if (!timer || timer.mode !== 'stop') return;
    var clock = document.getElementById('clock');
    if (!clock) { stopTimer(); return; }
    clock.textContent = fmtMin(Math.floor((Date.now() - timer.t0) / 1000));
    clock.className = 'clock';
  }
  function renderStopwatchBody() {
    document.getElementById('tbody').innerHTML = '<div class="clock" id="clock">0:00</div>' +
      '<div class="phase" id="phase">Time on wall</div>' +
      '<div class="tctl"><button id="t-go">Start</button><button id="t-reset">Reset</button></div>' +
      '<div class="laps" id="laps"></div>';
  }

  function render() {
    stopTimer();
    var el = document.getElementById('app');
    var body = '', crumb = '';
    if (state.view === 'home') body = viewHome();
    else if (state.view === 'blocks') { crumb = 'Home'; body = viewBlocks(); }
    else if (state.view === 'list') {
      crumb = DATA[state.disc].blocks.length === 1 ? 'Home' : DATA[state.disc].name;
      body = viewList();
    }
    else if (state.view === 'entry') { crumb = blockById(state.block).name; body = viewEntry(); }
    else if (state.view === 'data') { crumb = 'Home'; body = viewData(); }
    else if (state.view === 'intent') { crumb = 'Home'; body = viewIntent(); }
    var top = state.view === 'home' ? '' :
      '<div class="topbar"><button class="back" id="back">\u2190 &nbsp;' + esc(crumb) + '</button></div>';
    el.innerHTML = '<div class="wrap">' + top +
      (state.toast ? '<div class="toast">' + esc(state.toast) + '</div>' : '') +
      (state.cal ? calPanel() : '') +
      (state.disc === 'climbing' && ['blocks', 'list', 'entry'].indexOf(state.view) !== -1 ? intentBanner() : '') +
      body + '</div>';
    state.toast = null;
    wire();
  }

  function liveTotal() {
    var leaf = leafById(state.leaf);
    var live = document.getElementById('live');
    if (!live || !leaf) return;
    var v = {}, m = leaf.metric;
    var g = function (id) { var e = document.getElementById(id); return e ? e.value : ''; };
    if (m === 'reps' || m === 'skill') v.reps = g('f-reps');
    else if (m === 'times') v.times = g('f-times');
    else if (m === 'hold') v[leaf.inSecs ? 'secs' : 'mins'] = g('f-mins');
    else if (m === 'weight') { v.weight = g('f-weight'); v.reps = g('f-reps'); }
    else if (m === 'run') {
      var d = parseFloat(g('f-distance')) || 0, t = secs(g('f-time'));
      live.textContent = d && t ? fmtMin(Math.round(t / d)) + ' per km' : '';
      return;
    }
    var t2 = totalOf(leaf, v);
    live.textContent = t2 || '';
  }

  function wire() {
    var el = document.getElementById('app');
    el.querySelectorAll('[data-go]').forEach(function (btn) {
      btn.onclick = function () {
        var go = btn.getAttribute('data-go');
        if (go === 'blocks') {
          state.disc = btn.getAttribute('data-disc');
          var bl = DATA[state.disc].blocks;
          if (bl.length === 1) { state.block = bl[0].id; state.view = 'list'; }
          else state.view = 'blocks';
        }
        else if (go === 'intent-edit') { state.view = 'intent'; }
        else if (go === 'list') { state.block = btn.getAttribute('data-block'); state.view = 'list'; }
        else if (go === 'entry') { state.leaf = btn.getAttribute('data-leaf'); state.cal = false; state.view = 'entry'; state.editing = null; state.delArm = false; }
        else if (go === 'data') { state.view = 'data'; }
        render();
      };
    });
    var back = document.getElementById('back');
    if (back) back.onclick = function () {
      if (state.view === 'data' || state.view === 'intent') state.view = 'home';
      else if (state.view === 'entry') state.view = 'list';
      else if (state.view === 'list') state.view = DATA[state.disc].blocks.length === 1 ? 'home' : 'blocks';
      else state.view = 'home';
      state.cal = false;
      render();
    };
    ['f-reps', 'f-times', 'f-mins', 'f-distance', 'f-time'].forEach(function (id) {
      var e = document.getElementById(id);
      if (e) e.oninput = liveTotal;
    });
    var ta = document.getElementById('f-intent');
    el.querySelectorAll('[data-chip]').forEach(function (c) {
      c.onclick = function () {
        var t = c.getAttribute('data-chip');
        ta.value = ta.value.trim() ? ta.value.replace(/\s*$/, '') + '\n' + t : t;
        ta.focus();
      };
    });
    function leaveIntent() {
      var bl = DATA[state.disc].blocks;
      if (bl.length === 1) { state.block = bl[0].id; state.view = 'list'; }
      else state.view = 'blocks';
      render();
    }
    var ig = document.getElementById('intent-go');
    if (ig) ig.onclick = async function () {
      await setIntent(state.disc, ta.value.trim());
      leaveIntent();
    };
    var isk = document.getElementById('intent-skip');
    if (isk) isk.onclick = function () { leaveIntent(); };

    var sk = document.getElementById('f-skill');
    if (sk) sk.onchange = function () {
      var w = document.getElementById('newskill');
      if (w) w.style.display = sk.value === '__new' ? 'block' : 'none';
    };
    document.querySelectorAll('[data-entry]').forEach(function (row) {
      row.onclick = function () {
        state.editing = row.getAttribute('data-entry');
        state.delArm = false;
        render();
      };
    });
    var cancel = document.getElementById('cancel');
    if (cancel) cancel.onclick = function () {
      state.editing = null; state.delArm = false; render();
    };
    var del = document.getElementById('del');
    if (del) del.onclick = async function () {
      if (!state.delArm) {                       // one tap arms it, the next does it
        state.delArm = true;
        del.textContent = 'Tap again to delete';
        del.className = 'btn ghost danger armed';
        return;
      }
      var leaf = leafById(state.leaf), gone = entryById(state.editing);
      var what = gone ? describe(leaf, gone) : '';
      var wrote = await removeEntry(state.editing);
      state.editing = null; state.delArm = false;
      state.toast = wrote ? 'Deleted \u00b7 ' + what : 'Could not delete \u2014 the write failed';
      render();
    };
    var save = document.getElementById('save');
    if (save) save.onclick = async function () {
      var leaf = leafById(state.leaf);
      var v = leaf.metric === 'done' ? { done: 'yes' } : readFields(leaf);
      var err = document.getElementById('err');
      if (!v) { err.textContent = 'Fill in at least one number first.'; return; }
      err.textContent = '';
      var de = document.getElementById('f-date');
      var when = de && de.value ? de.value : dstr(today());
      if (when > dstr(today())) when = dstr(today());
      var editing = state.editing;
      var wrote = editing ? await updateEntry(editing, v, when) : await addEntry(leaf.id, v, when);
      var back = daysSince(when);
      if (!wrote) {
        err.textContent = 'Saved on screen but the write failed. Do not close this \u2014 go to Data and export a copy first.';
      }
      state.editing = null;
      state.toast = (editing ? 'Changed \u00b7 ' : 'Logged \u00b7 ') +
        describe(leaf, editing ? entryById(editing) : entriesFor(leaf.id)[0]) +
        (back > 0 ? ' \u00b7 ' + (back === 1 ? 'yesterday' : back + ' days ago') : '');
      state.cal = DISC[leaf.id] === 'climbing' && back === 0;
      state.view = 'list';
      render();
    };
    var sn = document.getElementById('seednow');
    if (sn) sn.onclick = async function () { await seedNow(); render(); };
    var copy = document.getElementById('copy');
    if (copy) copy.onclick = function () {
      var ta = document.getElementById('exp');
      ta.removeAttribute('readonly'); ta.select(); ta.setSelectionRange(0, 999999);
      var done = false;
      try { done = document.execCommand('copy'); } catch (err) {}
      ta.setAttribute('readonly', 'readonly');
      if (!done && navigator.clipboard) {
        navigator.clipboard.writeText(ta.value).then(function () {
          copy.textContent = 'Copied';
        }, function () { copy.textContent = 'Select the text above and copy by hand'; });
      } else copy.textContent = done ? 'Copied' : 'Select the text above and copy by hand';
    };
    var dl = document.getElementById('download');
    if (dl) dl.onclick = function () {
      try {
        var blob = new Blob([JSON.stringify(entries)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'training-export-' + dstr(new Date()) + '.json';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
        dl.textContent = 'Saved ' + entries.length + ' entries';
      } catch (err) {
        dl.textContent = 'Could not save a file \u2014 use Copy it instead';
      }
    };
    function paintMix() {
      var all = 0, top = null;
      document.querySelectorAll('.mix-row').forEach(function (row) {
        var c = parseInt(row.getAttribute('data-clean'), 10) || 0;
        var f = parseInt(row.getAttribute('data-fell'), 10) || 0;
        var col = row.querySelector('.mix-add').style.color, out = '';
        for (var i = 0; i < c; i++) out += '<button type="button" class="mix-dot" data-kind="clean"' +
          ' style="background:' + col + '" aria-label="remove a clean one"></button>';
        for (var j = 0; j < f; j++) out += '<button type="button" class="mix-dot hollow" data-kind="fell"' +
          ' style="color:' + col + '" aria-label="remove a fallen one"></button>';
        row.querySelector('.mix-dots').innerHTML = out;
        row.className = 'mix-row' + (c + f ? ' on' : '');
        all += c + f;
        if (c + f) top = row.getAttribute('data-grade');
      });
      var live = document.getElementById('live');
      if (live) live.textContent = all
        ? mixCount(leafById(state.leaf), all) + (top ? ', up to ' + top : '') : '';
    }
    var more = document.getElementById('mixmore');
    if (more) more.onclick = function () { state.mixAll = !state.mixAll; render(); };
    if (state.editing) {
      var ed = entryById(state.editing);
      if (ed) {
        fillFields(leafById(state.leaf), ed.v);
        var dd = document.getElementById('f-date');
        if (dd) dd.value = ed.date;
      } else {
        state.editing = null;
      }
    }
    var mixWrap = document.querySelector('.mix');
    if (mixWrap) {
      mixWrap.onclick = function (ev) {
        var add = ev.target.closest('.mix-add'), dot = ev.target.closest('.mix-dot');
        var hit = add || dot;
        if (!hit) return;
        var row = hit.closest('.mix-row'), key = 'data-' + hit.getAttribute('data-kind');
        var n = parseInt(row.getAttribute(key), 10) || 0;
        row.setAttribute(key, Math.max(0, n + (add ? 1 : -1)));
        buzz(add ? 12 : 8);
        paintMix();
      };
      paintMix();
    }
    var imp = document.getElementById('doimport');
    if (imp) imp.onclick = async function () {
      var ta = document.getElementById('imp');
      var n = 0, bad = false;
      try { n = mergeIn(JSON.parse(ta.value)); } catch (err) { bad = true; }
      if (bad) { imp.textContent = 'That did not parse \u2014 paste the whole export'; return; }
      if (!n) { imp.textContent = 'Nothing new in there'; return; }
      var wrote = await safeSet(STORE, JSON.stringify(entries));
      state.toast = wrote ? 'Merged in ' + n + ' entries' : 'Merged ' + n + ' here, but the save failed \u2014 do not close this';
      state.view = 'data';
      render();
    };
    el.querySelectorAll('[data-mode]').forEach(function (b) {
      b.onclick = function () {
        stopTimer();
        el.querySelectorAll('[data-mode]').forEach(function (x) { x.className = ''; });
        b.className = 'on';
        if (b.getAttribute('data-mode') === 'stop') renderStopwatchBody();
        else document.getElementById('tbody').innerHTML = intervalBody(leafById(state.leaf));
        wireTimer();
      };
    });
    wireTimer();
  }

  function wireTimer() {
    var go = document.getElementById('t-go'), rs = document.getElementById('t-reset');
    if (!go) return;
    go.onclick = function () {
      var sm = document.querySelector('[data-mode="stop"]');
      var isStop = sm && sm.className === 'on';
      if (isStop) {
        if (!timer) startStopwatch();
        else {
          timer.laps.push(fmtMin(Math.floor((Date.now() - timer.t0) / 1000)));
          document.getElementById('laps').innerHTML = timer.laps.map(function (l, i) {
            return 'Lap ' + (i + 1) + ' &nbsp; ' + l;
          }).join('<br>');
        }
      } else {
        if (timer) { stopTimer(); go.textContent = 'Start'; }
        else startInterval();
      }
    };
    var add = document.getElementById('t-add');
    if (add) add.onclick = function () {
      if (!timer || timer.mode !== 'interval') return;
      timer.end += 30000;
      var cur = timer.seq[timer.i];
      if (cur) cur.d += 30;
      tickInterval();
    };
    if (rs) rs.onclick = function () { stopTimer(); render(); };
  }

  load();
})();
