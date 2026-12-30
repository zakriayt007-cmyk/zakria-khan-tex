// Data rakhne ka hissa. Baad mein apne computer/server par le jana ho
// to sirf is file ka load() aur save() badalna hai (baqi app waisi rahegi).
const Storage = (() => {
  const KEY = 'khantex.v1';
  const empty = () => ({ items: [], customers: [], suppliers: [], moves: [], payments: [], banks: [], lastBill: 0 });
  return {
    empty,
    async load() {
      const raw = localStorage.getItem(KEY);
      // Kharab data par error do, taake us ke upar khali data save na ho.
      return raw ? Object.assign(empty(), JSON.parse(raw)) : empty();
    },
    async save(data) {
      localStorage.setItem(KEY, JSON.stringify(data));
    }
  };
})();
