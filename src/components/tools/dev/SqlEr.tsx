'use client'

/** SQL DDL to Mermaid ER diagram, TypeScript interfaces and a foreign key list. Runs in the browser. */
import { useState } from 'react'
import { Scroll, Column, Section, Btn, CopyBtn, Notice, Empty, TextArea } from '@/components/domain/kit'
import { useInlineText } from '@/lib/i18n/inline'
import { downloadBlob } from '@/lib/image/util'
import { parseDdl, toMermaid, toTypeScript, listFks } from '@/lib/dev/ddl'

const SAMPLE = `CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  nickname TEXT
);

CREATE TABLE orders (
  id INT NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id),
  total NUMERIC(10, 2),
  PRIMARY KEY (id)
);`

export default function SqlEr() {
  const tx = useInlineText()
  const [sql, setSql] = useState(SAMPLE)
  const result = sql.trim() ? parseDdl(sql) : null
  const tables = result?.tables ?? []
  const mermaid = toMermaid(tables)
  const ts = toTypeScript(tables)
  const fks = listFks(tables).join('\n')

  return (
    <Scroll>
      <Column width="lg">
        <p className="text-sm text-d-muted">
          {tx('Reads CREATE TABLE statements and writes a Mermaid erDiagram, TypeScript interfaces and the foreign key list.', 'Membaca pernyataan CREATE TABLE dan menulis erDiagram Mermaid, antarmuka TypeScript, dan daftar foreign key.')}
        </p>
        <p className="text-xs text-d-muted">{tx('It does not connect to a database and does not run the SQL. Views, triggers and indexes are ignored.', 'Tidak terhubung ke database dan tidak menjalankan SQL. View, trigger, dan index diabaikan.')}</p>

        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-4">
          <Section title={tx('Schema', 'Skema')}>
            <TextArea mono rows={16} aria-label={tx('SQL schema', 'Skema SQL')} value={sql} onChange={(e) => setSql(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              <Btn size="sm" onClick={() => setSql(SAMPLE)}>{tx('Try an example', 'Coba contoh')}</Btn>
              <Btn size="sm" variant="quiet" onClick={() => setSql('')}>{tx('Clear', 'Hapus')}</Btn>
            </div>
            {result?.warnings.map((w) => <Notice key={w} tone="error">{w}</Notice>)}
          </Section>

          <div className="flex flex-col gap-4">
            {!tables.length && <Empty title={tx('No tables found', 'Tidak ada tabel')}>{tx('Paste CREATE TABLE statements.', 'Tempel pernyataan CREATE TABLE.')}</Empty>}
            {tables.length > 0 && (
              <>
                <Section title={tx('Mermaid erDiagram', 'erDiagram Mermaid')} actions={<CopyBtn value={mermaid} label={tx('Copy', 'Salin')} />}>
                  <pre className="max-h-64 overflow-auto whitespace-pre rounded-d border border-d-border p-2 font-mono text-xs">{mermaid}</pre>
                  <Btn size="sm" onClick={() => downloadBlob(new Blob([mermaid], { type: 'text/plain' }), 'er.mmd')}>{tx('Download .mmd', 'Unduh .mmd')}</Btn>
                </Section>
                <Section title="TypeScript" actions={<CopyBtn value={ts} label={tx('Copy', 'Salin')} />}>
                  <pre className="max-h-64 overflow-auto whitespace-pre rounded-d border border-d-border p-2 font-mono text-xs">{ts}</pre>
                  <p className="text-xs text-d-muted">{tx('bigint maps to number. Use string for ids above 2^53.', 'bigint dipetakan ke number. Pakai string untuk id di atas 2^53.')}</p>
                </Section>
                <Section title={tx('Foreign keys', 'Foreign key')} actions={<CopyBtn value={fks || '-'} label={tx('Copy', 'Salin')} />}>
                  <pre className="whitespace-pre-wrap font-mono text-xs">{fks || tx('None found.', 'Tidak ditemukan.')}</pre>
                </Section>
              </>
            )}
          </div>
        </div>
      </Column>
    </Scroll>
  )
}
