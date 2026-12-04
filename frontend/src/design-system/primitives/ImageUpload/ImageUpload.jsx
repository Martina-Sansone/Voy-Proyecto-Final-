import { useRef } from "react";
import { Image, ImagePlus, Upload, X } from "lucide-react";
import styles from "./ImageUpload.module.css";

export default function ImageUpload({
  label,
  hint,
  selected = false,
  disabled = false,
  multiple = false,
  accept = "image/*",
  inputRef,
  onSelect,
  onRemove,
  removeLabel,
}) {
  const localRef = useRef(null);
  const picker = inputRef || localRef;
  const Icon = selected ? Image : ImagePlus;

  function handleChange(event) {
    const input = event.currentTarget;
    const files = Array.from(input.files);
    input.value = "";
    if (files.length) onSelect(files);
  }

  return (
    <div className={styles.control}>
      <input ref={picker} type="file" accept={accept} aria-label={label} hidden
        multiple={multiple} disabled={disabled} onChange={handleChange} />
      <button className={styles.trigger} type="button" disabled={disabled} onClick={() => picker.current?.click()}>
        <span className={styles.icon}><Icon size={21} aria-hidden="true" /></span>
        <span>
          <span className={styles.label}>{label}</span>
          <span className={styles.hint}>{hint || (selected ? "Cambiar imagen" : "Subir imagen")}</span>
        </span>
        <Upload className={styles.hint} size={17} aria-hidden="true" />
      </button>
      {selected && onRemove && (
        <button className={styles.remove} type="button" disabled={disabled} onClick={onRemove}>
          <X size={15} aria-hidden="true" /> {removeLabel || "Quitar imagen"}
        </button>
      )}
    </div>
  );
}
