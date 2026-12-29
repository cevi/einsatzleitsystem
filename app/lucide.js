/** Lucide-Icon aus public/lucide. Als Maske gezeichnet, damit es jede Farbe annehmen kann. */
export const Icon = ({ name, farbe }) =>
  <span className="icon" aria-hidden="true" style={{ '--icon': `url(/lucide/${name}.svg)`, color: farbe }} />;
