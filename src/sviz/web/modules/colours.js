// The scales of colours, by name: a few colours between which the others are found. `cyclic` ends where it starts, for angles and phases.

const RAMPS = {
  grey: [[0, 0, 0], [1, 1, 1]],
  viridis: [[.267, .005, .329], [.283, .141, .458], [.254, .265, .530], [.207, .372, .553], [.164, .471, .558], [.128, .567, .551], [.135, .659, .518], [.267, .749, .441], [.478, .821, .318], [.741, .873, .150], [.993, .906, .144]],
  inferno: [[0, 0, .016], [.259, .039, .408], [.576, .149, .404], [.867, .318, .227], [.988, .647, .039], [.988, 1, .643]],
  cyclic: [[.90, .42, .42], [.86, .65, .28], [.55, .74, .35], [.27, .75, .62], [.33, .64, .88], [.62, .53, .90], [.87, .45, .70], [.90, .42, .42]],
  coolwarm: [[.230, .299, .754], [.552, .690, .996], [.865, .865, .865], [.958, .604, .482], [.706, .016, .150]],
};
function rampAt(name, t) { const r = RAMPS[name], x = Math.max(0, Math.min(1, t)) * (r.length - 1), i = Math.min(r.length - 2, Math.floor(x)); return r[i].map((v, k) => v + (x - i) * (r[i + 1][k] - v)); }
const rampStyle = name => `linear-gradient(90deg,${RAMPS[name].map(c => `rgb(${c.map(v => Math.round(255 * v)).join()})`).join()})`;
