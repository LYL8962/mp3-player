import { Track } from '../src/shared/types';
import { ThresholdSelector } from '../src/shared/selector';

function mkTracks(n: number): Track[] {
  return Array.from({ length: n }, (_, i) => ({
    path: `C:/fake/video${i}.mp4`,
    name: `video${i}.mp4`,
    folderPath: 'C:/fake'
  }));
}

let failures = 0;
function check(name: string, cond: boolean): void {
  if (cond) {
    console.log(`PASS ${name}`);
  } else {
    failures++;
    console.error(`FAIL ${name}`);
  }
}

// 0% threshold: repeats allowed immediately, everything always eligible.
{
  const sel = new ThresholdSelector(mkTracks(4), 0);
  check('0%: all eligible', sel.eligibleCount === 4);
  for (let i = 0; i < 20; i++) {
    const t = sel.next();
    check('0%: returns a track', t !== null);
  }
  check('0%: eligible stays 4', sel.eligibleCount === 4);
}

// 100% threshold: no repeat until full cycle of 10.
{
  const sel = new ThresholdSelector(mkTracks(10), 100);
  const seen: string[] = [];
  for (let i = 0; i < 10; i++) seen.push(sel.next()!.path);
  check('100%: no repeats within one cycle', new Set(seen).size === 10);
  check('100%: eligible 0 after cycle', sel.eligibleCount === 0);
  sel.next(); // fallback pick, no crash
  check('100%: fallback returns track', sel.next() !== null);
}

// 75% of 4 => cooldown ceil(3) = 3.
{
  const sel = new ThresholdSelector(mkTracks(4), 75);
  check('75%x4: required cooldown 3', sel.requiredCooldown === 3);
  const first = sel.next()!.path;
  // After 1 play: cooldown 3 not met by anyone (first has 1, others 1) -> fallback.
  check('75%x4: eligible 0 right after first play', sel.eligibleCount === 0);
  let guard = 0;
  let secondDistinct = false;
  while (guard++ < 50) {
    const t = sel.next();
    if (t && t.path !== first) { secondDistinct = true; break; }
  }
  check('75%x4: eventually a different track plays', secondDistinct);
}

// 75% of 100 => cooldown 75; a played track stays out for 75 plays.
{
  const tracks = mkTracks(100);
  const sel = new ThresholdSelector(tracks, 75);
  const first = sel.next()!;
  check('75%x100: cooldown 75', sel.requiredCooldown === 75);
  // Cooldown is 75 plays. Tracks picked early age out first: a track picked
  // at play k becomes eligible once 75 more plays happen, so by 75 total
  // plays the ~25 earliest-picked tracks are back in the pool.
  for (let i = 0; i < 72; i++) sel.next(); // 73 total plays
  check('75%x100: cooldown is 75', sel.requiredCooldown === 75);
  check('75%x100: nobody eligible at 73 total plays', sel.eligibleCount === 0);
  sel.next(); // 74 total plays
  sel.next(); // 75 total plays -> earliest-picked tracks reach counter 75
  check('75%x100: some tracks eligible again at 75 total plays', sel.eligibleCount > 0 && sel.eligibleCount < 100);
}

// Empty playlist.
{
  const sel = new ThresholdSelector([], 50);
  check('empty: next returns null', sel.next() === null);
  check('empty: eligible 0', sel.eligibleCount === 0);
}

// Threshold change takes effect live.
{
  const sel = new ThresholdSelector(mkTracks(5), 0);
  check('live: eligible 5 at 0% before any play', sel.eligibleCount === 5);
  sel.next();
  sel.setThreshold(100);
  // After 1 play at cooldown 5: the played track has 1, others have 1 -> none eligible.
  check('live: eligible 0 at 100% after one play', sel.eligibleCount === 0);
}

// Fallback picks randomly among least-recently-played tracks, so the very
// first pick of a session is not always the alphabetically-first track.
{
  const tracks = mkTracks(5);
  const seen = new Set<string>();
  for (let trial = 0; trial < 50; trial++) {
    // Deterministic-but-varying random source per trial.
    let seed = trial;
    const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const sel = new ThresholdSelector(tracks, 100, rand);
    seen.add(sel.next()!.path);
  }
  check('fallback first pick varies across sessions', seen.size > 1);
}

// Small playlist fallback (3 songs at 75% -> cooldown 3 > 2 others).
{
  const sel = new ThresholdSelector(mkTracks(3), 75);
  const picked: string[] = [];
  for (let i = 0; i < 9; i++) picked.push(sel.next()!.path);
  check('3@75%: never crashes, always returns', picked.length === 9 && picked.every(p => p.length > 0));
}

if (failures > 0) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
} else {
  console.log('All selector checks passed');
}