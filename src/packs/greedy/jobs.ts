// Job scheduling with deadlines as a trace. Every job takes one time slot
// and pays its profit only if it is done by its deadline. Take the jobs from
// the most profitable down, and put each in the latest free slot at or
// before its deadline, which keeps the early slots open for jobs that need them.

export const MAX_JOBS = 10;
export const MAX_DEADLINE = 8;
export const MAX_PROFIT = 200;

export const jobsPseudocode = [
  'sort the jobs by profit, highest first',
  'make time slots 1 to the latest deadline, all free',
  'for each job in that order',
  '    for t from the job\'s deadline down to 1',
  '        if slot t is free',
  '            put the job in slot t, stop looking',
  '    if no slot was free, skip the job',
  'return the jobs in the slots and their total profit',
];

export interface Job {
  name: string;
  deadline: number;
  profit: number;
}

export type JobState = 'wait' | 'placed' | 'skipped';

export interface JobStep {
  line: number;
  note: string;
  order: number[];
  /** Slot t (1 to the latest deadline) holds a job index, or -1 when free. Index 0 is not used. Empty before the slots are made. */
  slots: number[];
  state: JobState[];
  current?: number;
  /** The slot being looked at. */
  looking?: number;
  profit: number;
}

export interface JobTrace {
  jobs: Job[];
  order: number[];
  slots: number[];
  profit: number;
  steps: JobStep[];
}

export const nameJobs = (deadlines: number[], profits: number[]): Job[] =>
  deadlines.map((deadline, i) => ({ name: String.fromCharCode(65 + i), deadline, profit: profits[i] }));

/** Most profitable first; equal profits keep the input order. */
export const byProfit = (jobs: Job[]) => jobs.map((_, i) => i).sort((a, b) => jobs[b].profit - jobs[a].profit || a - b);

export function runJobs(jobs: Job[]): JobTrace {
  const steps: JobStep[] = [];
  const order = byProfit(jobs);
  const latest = Math.max(...jobs.map((job) => job.deadline));
  let slots: number[] = [];
  const state: JobState[] = jobs.map(() => 'wait');
  let profit = 0;
  const push = (line: number, note: string, current?: number, looking?: number) =>
    steps.push({ line, note, order, slots: [...slots], state: [...state], current, looking, profit });

  push(0, `Sort by profit, highest first: ${order.map((i) => `${jobs[i].name} (${jobs[i].profit})`).join(', ')}. The jobs that pay most get the first pick of the slots.`);
  slots = Array.from({ length: latest + 1 }, () => -1);
  push(1, `The latest deadline is ${latest}, so make ${latest} slot${latest === 1 ? '' : 's'}, one per unit of time. Slot t runs from time t − 1 to time t. All are free.`);

  for (const i of order) {
    const job = jobs[i];
    let placed = false;
    for (let t = job.deadline; t >= 1; t--) {
      if (slots[t] === -1) {
        slots[t] = i;
        state[i] = 'placed';
        profit += job.profit;
        placed = true;
        push(
          5,
          t === job.deadline
            ? `${job.name} pays ${job.profit} and must be done by time ${job.deadline}. Slot ${t}, the latest it can use, is free: put ${job.name} there.${t > 1 ? ' The slots before it stay open for jobs with earlier deadlines.' : ''}`
            : `Slot ${t} is free: put ${job.name} there. It still finishes by its deadline, ${job.deadline}.`,
          i,
          t,
        );
        break;
      }
      push(
        4,
        (t === job.deadline
          ? `${job.name} pays ${job.profit} and must be done by time ${job.deadline}. Slot ${t} already holds ${jobs[slots[t]].name}, which pays at least as much`
          : `Slot ${t} holds ${jobs[slots[t]].name} too`) + (t > 1 ? ', so look one slot earlier.' : ', and there is no slot before it.'),
        i,
        t,
      );
    }
    if (!placed) {
      state[i] = 'skipped';
      const taken = job.deadline === 1 ? 'Slot 1 is taken by a job that pays' : `Every slot from ${job.deadline} down to 1 is taken by a job that pays`;
      push(6, `${taken} at least as much, so ${job.name} cannot be done in time. Skip it and lose its ${job.profit}.`, i);
    }
  }

  const done = order.filter((i) => state[i] === 'placed');
  push(
    7,
    `Done: ${done.length} job${done.length === 1 ? '' : 's'} in the slots, ${slots
      .slice(1)
      .map((j, t) => (j === -1 ? `slot ${t + 1} empty` : `${jobs[j].name} in slot ${t + 1}`))
      .join(', ')}. Total profit ${profit}.`,
  );

  return { jobs, order, slots, profit, steps };
}

/** The best total profit, found by trying every set of jobs. A set can be done in time if, sorted by deadline, the k-th job's deadline is at least k. */
export function bestProfit(jobs: Job[]): number {
  let best = 0;
  for (let mask = 0; mask < 1 << jobs.length; mask++) {
    const set = jobs.filter((_, i) => mask & (1 << i)).sort((a, b) => a.deadline - b.deadline);
    if (set.every((job, k) => job.deadline >= k + 1)) best = Math.max(best, set.reduce((sum, job) => sum + job.profit, 0));
  }
  return best;
}
