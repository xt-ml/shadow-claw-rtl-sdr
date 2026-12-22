export function createRdsStation() {
  return Object.freeze({
    pi: null,
    ps: "",
    rt: "",
    pty: null,
    ta: null,
    tp: null,
  });
}

export function parseRdsGroup(station, group) {
  return Object.freeze({
    pi: group.pi ?? station.pi,
    ps: group.ps !== undefined ? String(group.ps).trim() : station.ps,
    rt: group.rt !== undefined ? String(group.rt) : station.rt,
    pty: group.pty ?? station.pty,
    ta: group.ta ?? station.ta,
    tp: group.tp ?? station.tp,
  });
}
