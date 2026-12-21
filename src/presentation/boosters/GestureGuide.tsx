/*
 * Le guide des gestes, au premier scellé (maquette « Gestes ») : comment ouvrir un booster du
 * doigt. Les numéros et leurs couleurs répondent aux tracés lumineux dessinés sur le sachet.
 */
export function GestureGuide() {
  return (
    <section className="guide-gestes" aria-label="Comment ouvrir un booster">
      <p className="guide-gestes__ligne">
        <strong className="guide-gestes__numero guide-gestes__numero--haut">1.</strong>
        <span>Glisse le long du haut du booster pour l’ouvrir.</span>
      </p>
      <p className="guide-gestes__ligne">
        <strong className="guide-gestes__numero guide-gestes__numero--travers">2.</strong>
        <span>Ou arrache-le : trace un trait en travers.</span>
      </p>
      <p className="guide-gestes__ligne">
        <span className="guide-gestes__numero" aria-hidden="true" />
        <span>Ou touche-le : il s’ouvre tout seul.</span>
      </p>
    </section>
  );
}
