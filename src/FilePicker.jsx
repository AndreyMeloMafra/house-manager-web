import React from 'react';
import './file-picker.css';

export function FilePicker({ label, hint, accept, fileName, onFileChange, disabled }) {
  return <label className="file-picker">
    <input name="file" type="file" required accept={accept} aria-label={label} disabled={disabled}
      onChange={event => onFileChange(event.target.files[0]?.name ?? '')} />
    <strong>{fileName ? 'Trocar arquivo' : label}</strong>
    <span aria-live="polite">{fileName || hint}</span>
  </label>;
}
