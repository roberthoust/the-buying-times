// Superscript links to entries in the page's source list, e.g. [1][3].
export default function Refs({ ids = [], index }) {
  if (!ids.length) return null;
  return (
    <span className="refs">
      {ids.map((id) => (
        <a key={id} href={`#source-${id}`} aria-label={`Source ${index[id] ?? id}`}>
          [{index[id] ?? id}]
        </a>
      ))}
    </span>
  );
}
