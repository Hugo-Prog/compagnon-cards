import { useId } from 'react';

/** Importer une image de l'appareil pour le fond d'une extension, ou la retirer. */
export function ImportImage(props: {
  /** Nom de l'extension, rappelé sous les boutons. */
  setName: string;
  /** Ce que l'image habille (« Fond des parties », « Bandeau de l'extension »). */
  use: string;
  hasImage: boolean;
  onChoose: (file: File) => void;
  onReset: () => void;
}) {
  const inputId = useId();
  return (
    <div className="partie__fond">
      <label htmlFor={inputId} className="button-like button-secondary">
        {props.hasImage ? 'Changer d’image' : 'Choisir une image sur l’appareil'}
        <input
          id={inputId}
          className="visually-hidden"
          type="file"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) props.onChoose(file);
            e.target.value = '';
          }}
        />
      </label>
      {props.hasImage && (
        <button type="button" className="button-secondary" onClick={props.onReset}>
          Retirer mon image
        </button>
      )}
      <small>
        {props.use} : {props.setName}. L’image reste sur cet appareil : elle n’est envoyée nulle
        part.
      </small>
    </div>
  );
}
