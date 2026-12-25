import type { DataFile } from '@/lib/data'

/** How a form value becomes JSON-LD: text, url, date, a typed object, or a list parsed from lines. */
export type FieldKind = 'text' | 'url' | 'urls' | 'date' | 'person' | 'brand' | 'address' | 'place' | 'faq' | 'crumbs'

export interface SchemaField {
  key: string
  /** Output property name when it differs from key. */
  prop?: string
  label: string
  labelId: string
  kind: FieldKind
}

export interface SchemaTypeDef {
  type: string
  label: string
  labelId: string
  fields: SchemaField[]
  /** Field keys that must be filled. Only lists checked against schema.org or Google guidance. */
  required: string[]
}

/**
 * Schema.org types the generator offers. required = the properties this tool insists on.
 * Organization, Article and Product follow the spec; Person and FAQ/Breadcrumb need their
 * main value. LocalBusiness and Event have no required list here until verified.
 */
export const data: DataFile<{ types: SchemaTypeDef[] }> = {
  id: 'network/schema-types',
  asOf: '2026-12-25',
  status: 'draft',
  sources: [
    { title: 'Schema.org types', url: 'https://schema.org/docs/schemas.html', note: 'property names and types' },
    { title: 'Google Search Central, structured data', url: 'https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data', note: 'rich-result requirements change; check before relying on them' },
  ],
  values: {
    types: [
      {
        type: 'Organization', label: 'Organization', labelId: 'Organisasi',
        fields: [
          { key: 'name', label: 'Name', labelId: 'Nama', kind: 'text' },
          { key: 'url', label: 'Website URL', labelId: 'URL situs', kind: 'url' },
          { key: 'logo', label: 'Logo URL', labelId: 'URL logo', kind: 'url' },
          { key: 'description', label: 'Description', labelId: 'Deskripsi', kind: 'text' },
          { key: 'sameAs', label: 'Profile links (one per line)', labelId: 'Tautan profil (satu per baris)', kind: 'urls' },
        ],
        required: ['name', 'url'],
      },
      {
        type: 'Person', label: 'Person', labelId: 'Orang',
        fields: [
          { key: 'name', label: 'Name', labelId: 'Nama', kind: 'text' },
          { key: 'url', label: 'Profile URL', labelId: 'URL profil', kind: 'url' },
          { key: 'jobTitle', label: 'Job title', labelId: 'Jabatan', kind: 'text' },
          { key: 'sameAs', label: 'Other profile links (one per line)', labelId: 'Tautan profil lain (satu per baris)', kind: 'urls' },
        ],
        required: ['name'],
      },
      {
        type: 'Product', label: 'Product', labelId: 'Produk',
        fields: [
          { key: 'name', label: 'Name', labelId: 'Nama', kind: 'text' },
          { key: 'description', label: 'Description', labelId: 'Deskripsi', kind: 'text' },
          { key: 'image', label: 'Image URL', labelId: 'URL gambar', kind: 'url' },
          { key: 'brand', label: 'Brand', labelId: 'Merek', kind: 'brand' },
          { key: 'sku', label: 'SKU', labelId: 'SKU', kind: 'text' },
          { key: 'price', label: 'Price (number only)', labelId: 'Harga (angka saja)', kind: 'text' },
          { key: 'priceCurrency', label: 'Currency code (e.g. IDR)', labelId: 'Kode mata uang (misalnya IDR)', kind: 'text' },
        ],
        required: ['name'],
      },
      {
        type: 'Article', label: 'Article', labelId: 'Artikel',
        fields: [
          { key: 'headline', label: 'Headline', labelId: 'Judul', kind: 'text' },
          { key: 'author', label: 'Author name', labelId: 'Nama penulis', kind: 'person' },
          { key: 'datePublished', label: 'Published (yyyy-mm-dd)', labelId: 'Terbit (yyyy-mm-dd)', kind: 'date' },
          { key: 'dateModified', label: 'Modified (yyyy-mm-dd)', labelId: 'Diubah (yyyy-mm-dd)', kind: 'date' },
          { key: 'image', label: 'Image URL', labelId: 'URL gambar', kind: 'url' },
          { key: 'description', label: 'Description', labelId: 'Deskripsi', kind: 'text' },
          { key: 'url', label: 'Page URL', labelId: 'URL halaman', kind: 'url' },
        ],
        required: ['headline', 'author'],
      },
      {
        type: 'FAQPage', label: 'FAQ page', labelId: 'Halaman FAQ',
        fields: [
          { key: 'faq', prop: 'mainEntity', label: 'Questions: "Question | Answer", one per line', labelId: 'Pertanyaan: "Pertanyaan | Jawaban", satu per baris', kind: 'faq' },
        ],
        required: ['faq'],
      },
      {
        type: 'BreadcrumbList', label: 'Breadcrumb', labelId: 'Breadcrumb',
        fields: [
          { key: 'crumbs', prop: 'itemListElement', label: 'Items: "Name | URL", one per line, top level first', labelId: 'Item: "Nama | URL", satu per baris, level atas dulu', kind: 'crumbs' },
        ],
        required: ['crumbs'],
      },
      {
        type: 'LocalBusiness', label: 'Local business', labelId: 'Usaha lokal',
        fields: [
          { key: 'name', label: 'Name', labelId: 'Nama', kind: 'text' },
          { key: 'address', label: 'Street address', labelId: 'Alamat jalan', kind: 'address' },
          { key: 'telephone', label: 'Telephone', labelId: 'Telepon', kind: 'text' },
          { key: 'url', label: 'Website URL', labelId: 'URL situs', kind: 'url' },
        ],
        required: [],
      },
      {
        type: 'Event', label: 'Event', labelId: 'Acara',
        fields: [
          { key: 'name', label: 'Name', labelId: 'Nama', kind: 'text' },
          { key: 'startDate', label: 'Start date (yyyy-mm-dd)', labelId: 'Tanggal mulai (yyyy-mm-dd)', kind: 'date' },
          { key: 'location', label: 'Location name', labelId: 'Nama lokasi', kind: 'place' },
          { key: 'url', label: 'Event URL', labelId: 'URL acara', kind: 'url' },
        ],
        required: [],
      },
    ],
  },
}
