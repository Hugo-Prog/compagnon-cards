import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <section>
      <h2>Page introuvable</h2>
      <p>
        <Link to="/">Revenir à la liste des extensions</Link>
      </p>
    </section>
  );
}
