import { textDiff } from './engine.mjs';
self.onmessage = ({ data }) => {
  try { self.postMessage({ id: data.id, result: textDiff(data.before, data.after, data.ignoreSpacing) }); }
  catch (error) { self.postMessage({ id: data.id, error: error.message }); }
};
