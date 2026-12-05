import React, { useState } from 'react';
import { FilePicker } from './FilePicker.jsx';

export function CsvImportScreen({ title, introduction, help, request, renderItem, extraFields, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(action) {
    setError('');
    setBusy(true);
    try { await action(); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  return <>
    <h1>{title}</h1>
    <p className="shopping-intro">{introduction}</p>
    <form className="finance-form finance-tool-card" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      setResult(null);
      setPreview(null);
      void run(async () => setPreview(await request('', data)));
    }}>
      <FilePicker label="Selecionar planilha CSV" hint="CSV em UTF-8 de até 512 KB" accept=".csv,text/csv"
        fileName={fileName} disabled={busy} onFileChange={name => { setFileName(name); setPreview(null); setResult(null); }} />
      {extraFields && <div onChange={() => { setPreview(null); setResult(null); }}>{extraFields}</div>}
      <p className="finance-tool-help">{help}</p>
      <button className="calendar-secondary" disabled={busy || !fileName}>Conferir planilha</button>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    {result && <p className="house-notice" role="status">{result.imported} importada(s) · {result.rejected} rejeitada(s) · {result.ignored} ignorada(s)</p>}
    {preview && <section className="finance-tool-card">
      <h2>Prévia da importação</h2>
      <p>{preview.valid} válida(s) · {preview.rejected} rejeitada(s) · {preview.ignored} ignorada(s)</p>
      <ul className="finance-tool-list finance-import-rows">{preview.rows.map(row => <li key={row.line}>
        <div><strong>Linha {row.line}</strong><div>{row.draft?.description || row.item?.name || row.field}</div>
          {row.reason && <small>{row.reason}</small>}</div>
        <div>{row.status}{renderItem(row)}</div>
      </li>)}</ul>
      <button type="button" className="primary" disabled={busy || !preview.valid || Boolean(result)} onClick={() => void run(async () => {
        setResult(await request('/' + preview.id + '/confirm'));
        onChanged();
      })}>Importar linhas válidas</button>
    </section>}
  </>;
}
