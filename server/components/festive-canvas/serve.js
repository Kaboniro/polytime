// The worker's side of FestiveCanvas: passes its messages on to the drawings.
export function serve(start) {
  const drawings = new Map();
  self.onmessage = ({ data: [id, kind, ...v] }) => {
    if (kind === "start") drawings.set(id, start(...v));
    else drawings.get(id)[kind](...v);
    if (kind === "stop") drawings.delete(id);
  };
}
