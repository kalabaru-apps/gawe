# Gawe

Offline-first toolbox for developers, students, and office work — 447 browser tools, no sign-up, no server round-trip. Everything runs client-side; your data never leaves the browser (installable as a PWA, works without a network connection once loaded).

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

[![Deploy on Railway](https://railway.app/button.svg)](https://railway.app/new/template?template=https://github.com/kalabaru-apps/gawe)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/kalabaru-apps/gawe)

## Tools

447 tools in 17 categories. Everything runs in the browser; the table below is generated from [`src/config/tools.ts`](./src/config/tools.ts).

### Developer

**Code and format**

| Tool | Description |
| --- | --- |
| JSON Formatter | Format, validate, and explore JSON as a collapsible tree |
| Base64 | Encode and decode text, files, and images to/from Base64 |
| URL & HTML Encode | URL encode/decode and HTML entity encode/decode |
| Schema Generator | Generate TypeScript interfaces, Zod schemas, and JSON Schema from CSV or JSON |
| Code Beautifier | Beautify and minify SQL, JavaScript, CSS, and HTML |
| Regex Tester | Test regular expressions with live highlighting and explanation |
| Timestamp Converter | Convert Unix timestamps to human dates and back |
| Number Base Converter | Convert numbers between binary, octal, decimal, and hex |
| Fake Data Generator | Generate mock names, emails, addresses, and JSON rows |
| Text Diff | Compare two text blocks or files side-by-side |
| Protobuf & Hex Inspector | Decode protobuf payloads from hex, Base64, or a file — with a synced hex dump and optional .proto schema |
| KTP Mock Generator | Generate fake Indonesian KTP data with structurally valid NIKs for QA and staging tests |
| JSONL / NDJSON Log Explorer | Open a JSONL or NDJSON log, filter lines, pick fields, and export JSON or CSV on your device. |
| JSON to TypeScript, Zod, Go & More | Paste JSON, get TypeScript, Zod, Go, Rust, Python or Kotlin types. Optional fields are inferred. |
| JSONPath, XPath & CSS Selector Tester | Test a JSONPath, XPath or CSS selector and list every match with its path. Nothing leaves the page. |
| JSON Semantic Diff & RFC 6902 Patch | Compare two JSON documents by value; get an RFC 6902 patch and its inverse. Key order is ignored. |
| JSON Tree & Node Viewer | Browse any JSON as a collapsible tree, search keys or values, and copy the JSON path of a node. |
| HTML & SVG to React JSX or Vue | Convert HTML or SVG markup to React JSX or a Vue template. Event handlers are removed and listed. |
| i18n Key Editor & ICU MessageFormat | Compare JSON locale files, find missing keys, check ICU plural and select syntax, export locales. |
| SQL DDL to ER, Mermaid & TypeScript | Turn CREATE TABLE statements into a Mermaid ER diagram, TypeScript types and foreign keys. |
| Source Map & Stack Trace Unminifier | Map minified stack frames and line:column back to original source with a .map file. |
| CSS to Tailwind Converter | Convert CSS rules to Tailwind v4 utility classes; unmapped styles become [prop:value]. |

**DevOps and config**

| Tool | Description |
| --- | --- |
| Cron Builder | Build and parse cron expressions with human-readable output |
| Linux Permissions | Convert chmod octal modes to rwx notation and back, with a checkbox grid |
| Log Parser & Timeline | Parse nginx, syslog and JSON logs into a per-minute timeline, with filters and top paths. |
| Docker Run ↔ Compose & Dockerfile Linter | Convert docker run to compose YAML and back, and lint a Dockerfile for common problems. |
| Env File Inspector & Secret Masker | Find duplicate and empty .env keys, mask secrets, export a masked copy and diff two files. |
| Nginx & Caddy Config Generator | Builds an nginx server block and Caddyfile: HTTPS, redirect, proxy or static root, headers. |
| Kubernetes YAML Builder & Validator | Build Deployment, Service, Ingress and more as YAML, and lint pasted manifests. |

**API and HTTP**

| Tool | Description |
| --- | --- |
| HTTP Reference | HTTP status codes and MIME types quick reference |
| cURL to Code | Convert cURL commands to JavaScript fetch, Axios, Python, Go, and PHP code |
| API Tester | Test HTTP endpoints and webhooks locally — method, headers, body, response viewer |
| OpenAPI Inspector & TypeScript Types | Read an OpenAPI 3 spec, list operations, flag common problems, and write TypeScript schema types. |
| HAR Waterfall & Audit | Waterfall, timings and audit flags for a HAR file. Runs in your browser only. |
| GraphQL Formatter & Query Builder | Format, minify and check GraphQL, and build a query from a pasted schema. |
| LLM Token Counter & Cost Estimator | Estimate tokens, context fit and API cost for a prompt. |

**Git and build**

| Tool | Description |
| --- | --- |
| Git Conflict & 3-Way Merge Resolver | Resolve conflict hunks one by one, or run a 3-way merge of base, ours and theirs. |
| .gitignore & LICENSE Generator | Build a .gitignore for common stacks and write an MIT or Apache-2.0 LICENSE file. |
| Conventional Commits Linter & Changelog | Lint commit messages, compose one, and make a changelog with a semver bump. |
| package.json & Dependency Auditor | Audit package.json for loose ranges, risky scripts and gaps, and test semver ranges. |

**Cheat sheets**

| Tool | Description |
| --- | --- |
| Offline Cheat Sheet Hub | Searchable offline cheat sheets: git, regex, SQL, bash, HTTP codes, cron, Excel formulas. |
| Code Snippet to Image | Turns a code snippet into a PNG with a window bar, line numbers and themes, at 1x or 2x. |

### Network and Sharing

**Device Link**

| Tool | Description |
| --- | --- |
| QR Code Studio | Generate, style and scan QR codes: shapes, gradients, centre badge, SVG and PNG export. |
| Device Link: send files to your devices | Send text and files straight between two of your devices, end-to-end encrypted. No servers. |

**URLs and HTTP**

| Tool | Description |
| --- | --- |
| Subnet Calculator | IPv4 network, broadcast, netmask, wildcard, and usable host range from CIDR or a netmask |
| UTM Campaign URL Builder & Parser | Add utm_source, medium, campaign, term and content to a link, or parse one. Runs locally. |
| URL Parser, Query Editor & Punycode | Parses a URL, edits query parameters, encodes text, converts hostnames to punycode, flags mistakes. |
| CSP Builder & Audit | Build a Content-Security-Policy and flag unsafe-inline, unsafe-eval, wildcards and missing fallbacks |
| HTTP Security Headers Grader | Paste response headers for an A to F grade on HSTS, CSP, framing, referrer and cookie flags |
| Bulk Redirect Rules Generator | Turn a from,to,status CSV into nginx, Apache, Netlify, Vercel and Cloudflare redirect rules |
| CORS & Cache-Control Header Builder | Build CORS and Cache-Control headers for nginx, Express or raw HTTP. Flags invalid combinations. |
| User-Agent & Device Inspector | Parse a User-Agent string into browser, engine, OS and device, and read your browser client hints. |
| Redirect Chain Tracer | Lists each redirect hop from pasted headers: loops, HTTP to HTTPS steps, hop count. Never fetches. |
| Rate-Limit Headers & Backoff Planner | Reads Retry-After and X-RateLimit headers, shows when to retry, and plans jittered backoff. |
| OAuth 2.0 & PKCE URL Lab | Make PKCE values, build an authorize URL, read a callback and draft the token request. |

**SEO and social meta**

| Tool | Description |
| --- | --- |
| OG Card & Banner Generator | Compose social share cards with 6 templates, light or dark theme, a custom logo, and PNG or SVG export |
| SEO Meta, Open Graph & Twitter Cards | Head tags for title, description, Open Graph and Twitter Card, with length checks and previews. |
| robots.txt & sitemap.xml Generator | Builds robots.txt rules per crawler and sitemap.xml with XML escaping, then checks both. |
| Schema.org JSON-LD Generator | Build a JSON-LD script tag for Organization, Person, Product, Article, FAQ; checks required fields |
| Robots.txt Tester | Check if a URL path is allowed by robots.txt rules (RFC 9309). Fetches nothing. |

**DNS and email**

| Tool | Description |
| --- | --- |
| SPF, DKIM & DMARC Record Builder | Build and check SPF, DMARC and DKIM record text, with the 10-lookup SPF limit. No DNS lookups |
| Email Header Analyzer | Read raw email headers: server hop trace with delays, SPF/DKIM/DMARC results, From vs Return-Path |
| DNS Zone File Checker | Checks a BIND-style zone file for CNAME clashes, bad addresses, MX to CNAME and TXT length. |

**IP and routing**

| Tool | Description |
| --- | --- |
| Route Summarisation (CIDR Aggregation) | Merge IPv4 prefixes into the minimal exact CIDR cover and show extra addresses a summary would add. |
| MTU & Tunnel Overhead Calculator | Inner MTU and TCP MSS after WireGuard, VXLAN, GRE, PPPoE or IPsec headers, with working. |
| Port & Service Reference | Searchable list of well-known ports: service names and what they are usually used for. |
| PCAP Packet Summary | Summarises a classic .pcap capture: packet count, time span, protocols and top flows. |
| Bandwidth & Download-Time Calculator | Estimate transfer time, needed speed or data that fits, with bits and bytes kept apart. |
| SLA Uptime & Error-Budget Calculator | Turn uptime percent into downtime, combine components and track an error budget. |

### Security and Crypto

**Hash and sign**

| Tool | Description |
| --- | --- |
| Hash Generator | Generate MD5, SHA-1, SHA-256, SHA-512, and HMAC hashes |
| JWT Decoder | Decode and inspect JWT tokens : header, payload, expiry |
| UUID / ULID Generator | Generate UUIDs (v1, v4, v5) and ULIDs |
| Duplicate File Finder | Find byte-identical files by size, then SHA-256 hash. Reports only, never deletes anything. |
| File Checksum Verifier | Hash a file (SHA-1 to SHA-512) in your browser and compare it with a published checksum. |
| HMAC & Webhook Signature Verifier | Compute HMAC-SHA-256 or SHA-512 and verify webhook signatures in the browser. |
| Luhn, IBAN & ID Checksum Validator | Check Luhn, IBAN, ISBN, EAN, VIN and more with working shown, and add check digits. |

**Passwords and vault**

| Tool | Description |
| --- | --- |
| Password Generator | Generate secure passwords with entropy and strength meter |
| Bcrypt | Hash and verify passwords with bcrypt |
| AES Encrypt/Decrypt | Encrypt and decrypt text with AES |
| TOTP / 2FA Generator | Generate time-based one-time passwords for 2FA for testing and app development purposes. |
| Encrypted Local Vault | Passwords and notes sealed with AES-256-GCM under your passphrase; locks after 5 idle minutes. |
| Password Strength & Entropy Analyzer | Estimate password entropy, common-password and pattern weaknesses, and crack time. Nothing is sent. |
| Local File Encryptor & Decryptor | Encrypt any file with AES-256-GCM and a passphrase into a .gawe file, all on this device. |
| Encrypted Note Link | Write a note and get a link that holds the encrypted note. The key stays in the URL fragment. |
| Shamir Secret Sharing (M-of-N) | Split a text secret into N shares; any M rebuild it. Runs in your browser. |

**Privacy and PII**

| Tool | Description |
| --- | --- |
| PII Scrubber for Text, Logs & Data | Find emails, phones, NIK, NPWP, card numbers, IPs and IBAN in text. Redact, mask or pseudonymize. |
| Office Document Metadata Cleaner | Remove author, edit history, comments and hidden text from Word, Excel and PowerPoint files. |
| Zero-Width & Homoglyph Detector | Find zero-width and bidi characters and mixed-script lookalike words in text. |

**Keys and certs**

| Tool | Description |
| --- | --- |
| RSA, ECDSA & Ed25519 Key Generator | Generate RSA-PSS, ECDSA or Ed25519 keys, export PEM, and sign and verify text. |
| X.509 Certificate & PEM Decoder | Decode a PEM certificate: subject, issuer, validity, names and SHA-256 fingerprint. |
| JWK & PEM Key Converter | Convert RSA or EC keys between JWK (JSON) and PEM, public or private. |
| SSH Fingerprint & known_hosts Inspector | Read an OpenSSH public key's type and SHA256 fingerprint, and list known_hosts entries. |
| Certificate Chain Checker | Checks a PEM certificate bundle: expiry, CA flag, SHA-256, chain order and missing root. |
| CSR Generator & Self-Signed Certificate | Make a key pair, CSR and self-signed certificate in your browser. Nothing is uploaded. |

### Data and Spreadsheets

**JSON and SQL**

| Tool | Description |
| --- | --- |
| Data Converter | Convert between JSON, YAML, TOML, CSV, and XML |
| SQL Formatter | Format and minify SQL queries with keyword highlighting and indentation |
| JSON & CSV to SQL INSERT and DDL | Turn CSV or JSON into CREATE TABLE and INSERT SQL for PostgreSQL, MySQL or SQLite. |

**CSV and Excel**

| Tool | Description |
| --- | --- |
| CSV / Excel Merger | Merge multiple CSV files with matching columns into one download |
| CSV Editor | View and edit CSV files as a lightweight spreadsheet |
| Join & Lookup Two CSVs | Join two tables on key columns (inner, left, right, full) or look up one value per row. |
| Excel (.xlsx) to CSV, JSON & Markdown | Excel or CSV sheet to CSV, JSON or Markdown, and CSV or JSON to .xlsx. Runs on your device. |
| Mini Spreadsheet with Formulas | Type cells and Excel-style formulas, import and export CSV or .xlsx, on your device. |
| Excel Formula Explainer (EN & ID) | Explain an Excel formula step by step and switch function names between English and Indonesian. |

**Cleaning**

| Tool | Description |
| --- | --- |
| CSV Cleaner & Deduplicator | Trim spaces, drop blank rows, de-duplicate by key, filter, change case. CSV in, CSV out. |
| Column Toolkit | Split, merge, regex-replace, fill down, trim, change case of columns. Keep, reorder, rename. |
| Bulk Validator: Email, Phone, NIK, IBAN | Check a column of emails, Indonesian mobile numbers, IBANs, NIKs or NPWPs. Format and checksum only. |
| CSV & JSON Table Diff by Key | Compare two CSV or JSON tables by key: added, removed and changed rows with cell deltas. |
| Dataset Anonymizer | Mask, hash, rename or drop table columns for sharing, keeping the row count. |
| Fuzzy Duplicate & Name Matcher | Find names that are probably the same across two lists or inside one list, with scores. |

### Text and Writing

**Convert and clean**

| Tool | Description |
| --- | --- |
| Case Converter | Convert text between camelCase, snake_case, kebab-case, and more |
| Line Tools | Sort, deduplicate, reverse, and trim lines of text |
| String Tools | Slugify, escape, and unescape strings (JSON, SQL, regex) |
| Morse Code | Encode text to Morse code and decode Morse back to text |
| Lorem Ipsum | Generate lorem ipsum placeholder text by words, sentences, or paragraphs |
| Pastebin | Local pastebin : save and retrieve text snippets by name |
| Text Cleaner | Fix broken text from PDFs and emails: title case, clean spacing, remove junk characters |
| Terbilang & Number to Words | Write whole numbers and rupiah in Indonesian words, plus English. |
| Multi-Rule Find & Replace | Run an ordered list of find and replace rules, with regex, groups and a change preview. |
| Typography Fixer | Fix curly quotes, dashes, ellipses, spaces and hidden characters in text. |
| Transcript & Subtitle Text Cleaner | Turn SRT, VTT and Zoom transcripts into clean paragraphs without timestamps. |
| Text Chunker for RAG | Split text into overlapping chunks by tokens, words or characters with heading paths. |
| Text to Speech Reader | Read text aloud with browser voices, adjustable speed and sentence highlight. |
| List Set Operations | Union, intersection and differences of two lists, with duplicates. |
| Fancy Unicode Text & Emoji Picker | Stylish Unicode text in 20+ styles, plus symbol and emoji picker. |
| Prompt Template & Batch Expander | Fill a prompt template from CSV or JSON rows, one prompt per row. |

**Markdown and HTML**

| Tool | Description |
| --- | --- |
| Markdown Studio | Edit Markdown with live preview, open and save .md files, and convert Markdown to HTML and back. |
| Markdown, ASCII, HTML & LaTeX Table Studio | Spreadsheet-style table editor that exports Markdown, ASCII box, HTML, LaTeX and CSV. |
| Markdown TOC & Heading Auditor | Build a table of contents and audit headings, anchors and links in Markdown. |
| Rich Text & HTML to Markdown | Paste from Word, Docs or the web and get clean Markdown. |

**Analyse**

| Tool | Description |
| --- | --- |
| Word Counter | Count words, characters, sentences, and estimate reading time |
| Readability & Tone Auditor | Score reading ease, find long sentences, passive hints, filler words and tone. |
| Word Frequency & Keyword Density | Count top words and phrases, and check keyword density with stopword filters. |
| Text Extractor | Pull emails, links, phones, dates, amounts, tags and IPs out of any text. |
| Text Similarity & Overlap Checker | Compare two texts: Jaccard, cosine, shared passages and a similarity verdict. |

### Documents and Office

**Letters and CVs**

| Tool | Description |
| --- | --- |
| ATS Resume Builder | Single-column, ATS-safe resume with live preview, ATS check, print and .txt export. |
| ATS Resume vs Job Description Matcher | Score resume keyword coverage, missing JD skills, section hygiene and measurable results. |
| Cover Letter Builder & PDF Exporter | Draft cover letters in three tones and layouts with word count; print or save as PDF. |
| Letter Builder | Write any letter like in a word processor: pick a template, edit each paragraph, export DOCX or PDF. |
| Letterhead & Stationery Designer | Design a letterhead with logo, preview on paper, export PDF or a letter under it. |

**Forms and labels**

| Tool | Description |
| --- | --- |
| CSV Mail Merge Studio | Merge CSV/TSV rows into letters, envelopes or plain text; print or download. |
| Certificate & Batch Diploma Studio | Design landscape certificates in 3 themes; batch-print from a CSV roster. |
| Business Card & Badge Sheet | Design front/back cards or badges with a vCard QR and print crop-mark sheets. |
| ICS Calendar to Printable Planner | Turn .ics files into printable monthly wall calendars and weekly agendas. |
| Label and Envelope Printer | Address labels or DL envelopes from a CSV list. PDF at real size, with test page. |
| Printable Form Designer | Build a blank A4 form: lines, boxes, checkboxes, dates, signature. Export PDF. |
| SOP & Checklist Studio | Build an SOP with numbered steps, run it as a checklist, export PDF, Markdown or JSON. |

**Email and eBook**

| Tool | Description |
| --- | --- |
| Email Signature HTML Generator | Build Gmail/Outlook-safe HTML email signatures with 4 layouts and one-click copy. |
| Email File Viewer (.eml) | Read .eml headers, text and HTML body, and save attachments. |

**Slides and tables**

| Tool | Description |
| --- | --- |
| Markdown Slide Deck Studio | Write slides in Markdown, preview live, present fullscreen, print or export HTML. |
| HTML and Markdown to Print PDF | Turn Markdown or HTML into a clean page. Print or save as PDF, scripts removed. |
| Org Chart Builder | Draw an org chart from names, roles and reporting lines. Export SVG, PNG or CSV. |

**Office letters**

| Tool | Description |
| --- | --- |
| Meeting Minutes & Action Items | Agenda, attendees, decisions and action items. Export DOCX or PDF. |
| Proposal & Quote PDF Maker | Quote or proposal with items, discount, VAT toggle and terms. PDF or DOCX. |

**Office files**

| Tool | Description |
| --- | --- |
| Word (.docx) Viewer & Converter | Read a .docx safely in a sandboxed page, then export Markdown, plain text or HTML. Macros never run. |
| Timesheet and Expense Report | Weekly hours with overtime above a set limit, plus expenses. Export CSV or PDF. |

### PDF

**Convert**

| Tool | Description |
| --- | --- |
| PDF ↔ Images | Convert PDF pages to images or combine images into a PDF |
| PDF Compress | Shrink a PDF by compressing the pictures inside it — fully offline |
| PDF OCR: Searchable PDF from Scans | Make a scanned PDF searchable: keep each page image, add an invisible text layer. |
| PDF to Text & Markdown | Extract text from a PDF page by page into TXT or Markdown, with blank-page warnings. |
| PDF Table Extractor to CSV | Finds tables in a text PDF and exports rows to CSV or XLSX, page by page. Stays on your device. |
| Bank Statement & Invoice PDF to CSV | Turns statement lines into date, debit, credit and balance, flagging rows that do not reconcile. |
| PDF Unlock & Repair | Open a password-protected PDF, or rebuild an encrypted or damaged one as page images |
| PDF Grayscale & Ink Saver | Turn a PDF gray or black and white to save ink. Pages become images. |

**Edit pages**

| Tool | Description |
| --- | --- |
| PDF Formatting | Split, merge, and rotate PDF pages — fully offline |
| PDF Page Organizer | Reorder, rotate, duplicate or delete PDF pages visually, then save a new PDF. |
| PDF N-Up & Booklet Printing | Print 2, 4, 6 or 9 pages per sheet, or build a fold-in-half booklet. |
| PDF Margin Crop & Page Trimmer | Trim PDF margins by dragging edges or auto-detect white space, per page or range. |
| PDF Poster Tiler & Page Resizer | Print a big poster on small sheets, or scale all PDF pages to another paper size. |

**Sign and secure**

| Tool | Description |
| --- | --- |
| PDF Sign | Draw, type, or upload a signature and place it on your PDF — fully offline |
| PDF Redaction & Metadata Sanitizer | Permanently strip PDF metadata and burn opaque redaction boxes, offline. |
| PDF Digital Signature Inspector | Check who signed a PDF and whether it changed after signing. |

**Review and annotate**

| Tool | Description |
| --- | --- |
| PDF Fillable Form Builder & Filler | Fill AcroForm fields, add text, checkbox or dropdown fields, and flatten the PDF. |
| PDF Compare (Side-by-Side & Word Diff) | Compare two PDF versions: word diff per page with side-by-side page images. |
| PDF Watermark, Bates & Page Numbers | Add watermarks, headers, footers, page numbers and Bates stamps with live preview. |
| PDF Highlighter & Ink Annotator | Highlight text and draw ink on PDF pages with a mouse, finger or pen, then save a marked copy. |
| PDF Bookmarks & Outline Editor | View, add, rename and reorder PDF bookmarks as a tree, then save a copy with the new outline. |

### Images and Photo

**Convert and compress**

| Tool | Description |
| --- | --- |
| Image Converter | Convert images between PNG, JPG, WebP, and AVIF formats |
| SVG Tools | Optimize SVGs and generate favicons from SVG or image |
| Image → Base64 | Convert images to Base64 data URIs for embedding in CSS or HTML |
| Compress to Exact File Size | Compress images to under a target size (KB/MB) with the least quality loss. |
| Batch File & EXIF Renamer | Rename many files with rules and EXIF tokens, download as a ZIP with a map |
| Image OCR & Text Extractor | Read printed text from a PNG, JPG or WebP on your device, with word confidence. |
| HEIC to JPG, PNG & WebP | Convert iPhone and Android HEIC/HEIF photos to JPEG, PNG or WebP. Runs offline; nothing uploaded. |

**Edit**

| Tool | Description |
| --- | --- |
| Image Resize | Resize, crop, and compress images in the browser |
| Photo Editor | Crop, rotate, straighten and tune colours of a photo, then export. |
| Background Remover | Remove plain backgrounds by colour, then fix edges with a brush. Not AI. |
| Collage & Before/After Maker | Arrange 1-9 photos in a grid or before/after split and export one image. |
| Image Upscaler & Sharpener | Enlarge 2-4x with Lanczos resampling and sharpening. Not AI: it cannot invent detail. |
| Document Scanner | Straighten a photographed page or whiteboard by its four corners, then clean it up. |
| Color Grader & LUT Export | Grade a photo with sliders and looks, and export the look as a .cube LUT. |
| Image Annotator | Annotate and mark up screenshots and images |
| Watermark Studio | Stamp tiled or corner text watermarks on photos, locally |
| Visual Image Diff | Compare two images pixel by pixel, highlight changes, and report difference metrics |
| RGB Histogram | Show the red, green, blue, and brightness distribution of an image to spot clipping and exposure issues |
| Dither Lab | Dither photos into a few gray steps with Floyd–Steinberg, Bayer, or threshold |
| Image Colour Picker & Palette | Pick exact pixel colours from a photo and extract a 5 to 12 colour palette |
| Long Screenshot Stitcher | Stack screenshots top to bottom and remove the repeated overlap between them |
| GIF Maker & Optimizer | Combine images into a looping GIF with per-frame delay and a 256-colour palette. |
| Image to ASCII Art | Turn a picture into text characters with adjustable width and character sets. |

**Privacy and IDs**

| Tool | Description |
| --- | --- |
| EXIF Remover | Strip EXIF metadata (GPS, camera, dates) from JPEG, PNG, and HEIC/HEVC images before sharing |
| Passport & ID Photo Maker | Crop to passport/ID size at exact pixels, with print sheets for 4x6, A4 and 10x15. |
| Photo Privacy Blur & Pixelate | Redact faces, plates, or text by drawing pixelate or black boxes over a photo |
| Signature Pad & Stamp | Draw a signature with mouse, touch or pen. Export transparent PNG at 1x or 2x, plus a text stamp. |
| ID Copy Sheet with Watermark | Up to 4 ID photos on A4 at real size, with a purpose watermark. Export PDF or PNG. |
| AI Metadata & C2PA Remover | Inspect and strip EXIF, XMP, C2PA and AI prompt data from images. |
| Image Steganography Lab | Hide a text or small file inside a PNG with optional password encryption. |

**Social and web**

| Tool | Description |
| --- | --- |
| Grid Splitter & Carousel Slicer | Slice an image into grid tiles or carousel slides, numbered for posting, as ZIP. |
| Favicon & App Icon Pack | Make favicon.ico, PNGs, manifest and HTML tags from one image, as a ZIP. |
| Circular Avatar Cropper | Frame a portrait in a circle with zoom and pan, then export a transparent PNG avatar |
| Social Image Resizer with Safe Zones | Resize images to social post, story and card sizes with a safe-zone guide. Exports PNG, JPEG or ZIP. |
| Meme & Caption Generator | Add top and bottom captions, a caption bar or text boxes to any image. |
| CSS Sprite Sheet Packer | Pack many small images into one sheet with CSS and a JSON atlas. |
| Camera EXIF Frame & Polaroid Maker | Frame a photo with its camera settings under it, or as a Polaroid. |
| YouTube Thumbnail Maker | Design a 1280x720 thumbnail with big text, stickers and a small-size check. |

### Audio and Video

**Video**

| Tool | Description |
| --- | --- |
| Video Converter (MP4, WebM) | Convert a video to MP4 or WebM and shrink its resolution. Runs in your browser. |
| Video Compressor with Target Size | Shrink a video to a size you choose, such as for email or chat limits. |
| Video Trimmer & Cropper | Cut a video to a start and end time and crop the frame, fast or precise. |
| Video to GIF | Turn a clip of up to 20 seconds into an animated GIF with a quality palette. |
| Media Inspector | See container, codecs, resolution, fps and bitrate of any video or audio file. |
| Video Frame Grabber & Contact Sheet | Save still frames from a video, or build a timestamped contact sheet. |

**Audio**

| Tool | Description |
| --- | --- |
| Video to Audio Extractor | Pull the audio track out of a video as MP3, WAV, M4A or Opus. |
| Audio Converter | Convert between MP3, WAV, OGG, M4A and FLAC with bitrate and sample rate options. |
| Audio Trimmer & WAV Cutter | Cut part of an audio file on a waveform, add fades, save as WAV. |
| Audio Merger & Loudness Meter | Join audio files with gaps or crossfades, measure LUFS, level to a target, export WAV. |
| Audio Pitch & Speed Changer | Change speed without pitch, pitch without speed, or both. Uses an in-browser engine. |
| Silence Remover & Detector | Find silent gaps in a recording, cut or shorten them, list them as CSV, export WAV. |
| Metronome & Tuner | Metronome with tap tempo and time signatures, plus a mic tuner for guitar, ukulele, bass and violin. |
| Ambient Focus Mixer | Mix rain, wind, waves and noise for focus or sleep. Made live, no downloads. |

**Record**

| Tool | Description |
| --- | --- |
| Screen & Tab Recorder | Record your screen, window or browser tab (with mic) and save as WebM. |
| Voice Recorder | Record from your microphone with a level meter; save as WebM or WAV. |
| Teleprompter | Scroll your script at a steady words-per-minute pace, with mirror and fullscreen. |
| Webcam Recorder & Snapshot | Record video or audio from your camera and mic, take snapshots. Stays in your browser. |

**Subtitles**

| Tool | Description |
| --- | --- |
| Subtitle Studio (SRT, VTT, LRC) | Edit, shift, retime, validate and convert SRT, WebVTT and LRC subtitles in your browser. |
| YouTube Chapter & Timestamp Editor | Build YouTube chapters and check them against YouTube's chapter rules. |

### Design and Visual

**CSS and layout**

| Tool | Description |
| --- | --- |
| CSS Generators | Generate CSS box-shadow and gradient values with live preview |
| CSS Grid & Flexbox Builder | Build grid and flexbox layouts visually, then copy clean CSS and HTML. |
| Keyframe Animation & Easing Studio | Timeline keyframes, draggable easing curve, live preview, copyable @keyframes CSS. |
| Mesh Gradient Studio | Drag colour points to make mesh gradients. Copy CSS, download SVG or PNG. |

**Vector and diagrams**

| Tool | Description |
| --- | --- |
| Whiteboard | Freeform drawing and diagramming canvas |
| Mermaid Diagrams | Render Mermaid flowcharts and diagrams from text |
| Monogram Logo Maker | Create a letter monogram badge in a circle, square, rounded, or hexagon shape and export SVG |
| Raster-to-SVG Vector Tracer | Trace logos and flat art into layered, colour-separated SVG paths. |
| ASCII Tree, Flow & Sequence | Turn outlines, step chains and chat logs into text diagrams |
| SVG Studio | Inspect, recolor, edit and export one SVG as SVG, PNG or multi-size ICO |
| Bezier & Clip-Path Studio | Draw SVG paths, shape CSS clip-paths, tune cubic-bezier easing and linear() |
| SVG Waves, Peaks & Blobs | Seeded wave dividers, peak/zigzag/step edges and organic blobs as SVG, PNG or CSS |
| SVG Icon Pack Bundler | Clean many SVGs and export React, Vue, sprite and SVG files as one ZIP |
| Flowchart & Diagrammer | Drag shapes, connect with elbow or straight arrows, auto-layout, export SVG/PNG/JSON. |
| Floor Plan & Room Planner | Draw walls to scale, add doors, windows, furniture, read room areas in m2 or ft2. |
| Isometric & Perspective Sketch | Shaded isometric boxes, axis-snapped pen, one- and two-point perspective guides. |
| SVG Path Visualizer & Transformer | Parse an SVG path d attribute, see anchors and handles, then move, scale, rotate or flip it. |
| Icon Finder | Search over 1,700 lucide icons offline; copy the name, import line, JSX or SVG. |

**Generative**

| Tool | Description |
| --- | --- |
| Spirograph & Guilloche Studio | Layered spirograph, guilloche and seamless-tile curves with animated drawing; SVG/PNG |
| Voronoi & Delaunay Studio | Drag points, exact Voronoi cells, Delaunay, Lloyd relaxation, stained glass; SVG/PNG |
| L-System Botanical & Plotter Studio | Grow plants and fractals from rewrite rules; SVG layers per depth for pen plotters |
| Symmetry Mandala & Kaleidoscope Painter | Paint with N-fold mirrored strokes, neon glow and rainbow; vector SVG/PNG export |
| Lottie Player & Palette Tinter | Play Lottie JSON, recolour fills and strokes, export JSON, PNG frame or PNG ZIP. |
| GLSL Fragment Shader Studio | Write Shadertoy-style fragment shaders with sliders, presets and PNG snapshot. |
| Flow Field Studio | Seeded curl-noise ribbon posters you can bend by dragging; export PNG or SVG. |
| String Art Weaver | Turn a photo or template into a nail-and-thread plan with a pin list. |
| Ebru Marbling Studio | Drop ink, rake it with a comb or swirl it; export PNG or SVG. |
| Flipbook GIF Animator | Draw frame by frame with onion skin; export GIF, spritesheet or ZIP. |
| Seamless Pattern Maker | Make a seamless repeat tile in six styles with colours and rotation; export SVG or PNG. |

**Print**

| Tool | Description |
| --- | --- |
| Aspect, DPI & Pixel Calculator | Aspect ratios, print pixel sizes, effective DPI, screen PPI and @2x/@3x sizes |
| CMYK Soft-Proof & Ink Coverage | Preview CMYK separations, print dullness and over-limit ink on any image |
| Print Bleed & Press Sheet Builder | Add bleed, crop marks and colour bars to artwork and export a true-size PDF |

### UI/UX and Product Design

**Systems and tokens**

| Tool | Description |
| --- | --- |
| Color Converter | Convert colors between HEX, RGB, HSL with contrast checker |
| Color Palette | Color wheel, palette generator, and harmony explorer |
| Color Ramp & Design Tokens | Generate a 50–900 shade scale from one color and export CSS variables, Tailwind v4 theme, or DTCG JSON |
| Type Scale & Font Pairing Lab | Modular type scale and system-font pairings, exported as CSS, Tailwind v4 or JSON. |
| Design Token Studio (W3C DTCG) | Edit W3C DTCG design tokens, check aliases and modes, export CSS, Tailwind, SCSS or Android. |
| OKLCH Colour Lab | Pick an OKLCH colour, check sRGB and Display-P3 gamut, build a 50 to 950 ramp and CSS snippets. |
| Dark Mode Palette Mapper | Map a light palette to dark colours that meet a WCAG contrast target, then export CSS. |
| Spacing, Grid & Breakpoint Planner | Plan a spacing scale, 12-column grid overlay and breakpoints; export CSS variables or Tailwind. |
| Type & Fluid Space Lab | Compute exact clamp() font and space sizes between two viewports, with line length checks. |

**Assets and brand**

| Tool | Description |
| --- | --- |
| Screenshot Frame & Mockup | Pad a screenshot with a gradient background, rounded corners, and shadow, then export PNG |
| Font Inspector & Subsetter | Preview, inspect and subset TTF/OTF/WOFF fonts, with @font-face CSS output |
| Multi-Platform Asset Exporter | Export one SVG or PNG as iOS, Android and web icon sizes in one ZIP. |
| Motion Spring Lab | Tune a spring and copy CSS linear(), Framer Motion and SwiftUI values. |
| Mood Board & Style Tile | Arrange images, extract a palette and a font block into a PNG style tile. |
| Brand Guidelines Sheet | Build a short A4 PDF: logo clear space, minimum size, colours, fonts, do and don'ts. |

**Accessibility and QA**

| Tool | Description |
| --- | --- |
| Colorblind & Contrast Auditor | WCAG contrast matrix and colour-blindness simulation for palettes and images. |
| WCAG 2.2 AA Audit Checklist & Report | Mark WCAG 2.2 A and AA criteria pass, fail or N/A, with notes, screenshots, PDF and CSV export. |
| Heuristic Evaluation Workbench | Log usability findings against Nielsen's 10 heuristics, score 0 to 4, print a report. |
| Pixel Ruler & Redline Spec | Calibrate a screenshot, measure distances, add redlines, export annotated PNG and spec table. |

**Flows and prototypes**

| Tool | Description |
| --- | --- |
| Lo-Fi Wireframe Builder | Stack page blocks into a grayscale sketch; export SVG, PNG or HTML skeleton |
| Hotspot Prototype Maker | Draw link boxes on PNG or JPG screens, play them, and export one offline HTML file. |
| User Flow & Sitemap Builder | Map screens and links as a layered flow or sitemap tree; export SVG, PNG, OPML. |

**Research**

| Tool | Description |
| --- | --- |
| Journey & Empathy Map Builder | Stages, actions, thoughts, emotion curve, pain points, opportunities. Save JSON, export CSV or PNG. |
| Persona Builder | Fictional persona card with goals, frustrations, behaviours and quotes. Print, PDF or JSON. |
| UX Metrics Calculator | SUS, NPS, CSAT, CES, task success with Wilson 95% interval, time on task, Fitts and Hick. |
| Prioritization Lab (RICE, ICE, Kano) | Backlog scoring with RICE and ICE, MoSCoW and Kano tags, sort and CSV export. |
| Card Sorting Lab | Sort labels into groups, import sessions, and cluster which cards people pair together. |
| Survey Builder & Analyzer | Build a survey, preview it, import response CSV and read bars, SUS and NPS. |
| Usability Session Notes | Timestamped observations with tags, a quote bank and Markdown or CSV export per participant. |
| Affinity Wall | Sticky notes to group research findings by theme, then export a picture or a Markdown outline. |

### Education and Science

**Physics and engineering**

| Tool | Description |
| --- | --- |
| Unit Converter | Convert length, weight, temperature, and data sizes |
| Physics Formula Solver | Solve physics formulas for GLBB, momentum, Ohm's law, and more |
| Electronics & Circuits Lab | Resistor colour code, Ohm's law, dividers, RC/RLC with Bode plots |
| Projectile & Kinematics Lab | Trajectories with drag and wind, SUVAT solver, free fall and incline |
| Electric Field & Lorentz Lab | Point-charge field lines, equipotentials, and charged particles in B and E fields |
| Wave Tank, Interference & Optics | Wave superposition, double slit, 2D ripple tank, Snell's law and thin lens |
| N-Body Gravity & Chaos Pendulum | Gravity sandbox with orbit presets, plus double and triple pendulum chaos |
| Beam Shear & Bending Moment | Beam reactions, shear, moment and deflection diagrams with working |
| Orbital Mechanics & Hohmann Transfer | Orbit period, speeds, Hohmann and bi-elliptic transfers, plane change |

**Math**

| Tool | Description |
| --- | --- |
| Quadratic Solver | Solve ax² + bx + c = 0 with step-by-step working |
| Matrix Calculator | Add, multiply, determinant, inverse, and transpose matrices |
| Scientific Calculator | Full scientific calculator with trig, log, and constants |
| Fraction Calculator | Add, subtract, multiply, and divide fractions with automatic reduction |
| Function Grapher | Plot up to 6 functions, parametric and polar curves; roots, peaks, crossings, trace. |
| Symbolic Calculus & Root Solver | Derivatives, integrals, limits, Taylor series and Newton/bisection/secant roots with plots. |
| ODE & Slope Field Lab | Slope fields, phase portraits and Euler/Heun/RK4 accuracy against exact solutions. |
| Linear Programming & Simplex Lab | Two-phase simplex with tableaus, shadow prices, exact fractions and a 2-variable region plot. |
| Graph & Network Analyzer | Edit graphs as text or on canvas; metrics, shortest path, MST, topo sort, cycles. |
| Number Theory & BigInt Lab | Primality, factoring, gcd, modular arithmetic, CRT and sequences on big integers. |
| Boolean Logic & Truth Table Lab | Truth tables, minimal SOP/POS, Karnaugh map, equivalence and gate diagrams. |
| Fourier Epicycle Drawer | Draw a shape and watch spinning circles redraw it with a Fourier series |
| Fractal Explorer: Mandelbrot, Julia & Newton | Explore Mandelbrot, Julia, Burning Ship, Tricorn and Newton fractals on the GPU |
| Strange Attractors & Chaos | Orbit 3D chaotic systems like Lorenz and Rossler and see sensitive dependence |
| Geometry & Vector Lab | Shapes, solids, triangles, vectors, coordinate geometry and the unit circle |
| LaTeX & Math Editor | Type LaTeX math, preview it live with KaTeX, copy as LaTeX, MathML or HTML. |

**Statistics**

| Tool | Description |
| --- | --- |
| Statistics Calculator | Mean, median, mode, variance, standard deviation and more |
| Distributions & Hypothesis Tests | Normal/t/chi2/F/binomial/Poisson probabilities, 8 hypothesis tests, confidence intervals |
| Curve Fitting & Regression | Fit linear, polynomial, exponential, logistic or custom models; R², residuals, AIC |
| A/B Test Calculator | Z-test, Bayesian P(B>A), expected loss and sample size for conversion experiments |
| Time Series Forecasting | Moving average, exponential smoothing, Holt-Winters with prediction bands and holdout |
| Bayes & Diagnostic Test Updater | Positive predictive value, likelihood ratios, sequential evidence and Beta-binomial updating |
| Chart & Graph Builder | Paste or load a table, get bar, line, area, scatter, pie, histogram or box charts as SVG/PNG. |
| CSV Pivot Table & Aggregator | Group a CSV by rows and columns; sum, average, count, median, min, max. |
| K-Means Clustering & PCA Explorer | Cluster numeric data, see elbow, silhouette and a PCA scatter. |
| ROC Curve, PR & Confusion Matrix Lab | Scores and labels in: ROC/PR curves, AUC, and metrics at any threshold. |
| Markov Chain & Monte Carlo | Stationary distribution, classes, hitting times, absorption, n-step and simulation. |
| Queueing Theory & Erlang Lab | M/M/1, M/M/c, finite capacity, M/G/1, Erlang B/C and staffing. |

**Chemistry and biology**

| Tool | Description |
| --- | --- |
| Molar Mass Calculator | Calculate molar mass from a chemical formula like H₂SO₄ |
| Periodic Table & Chemistry Lab | 118 elements with properties, plus dilution, gas, molar mass and pH calculators |
| Chemical Equation Balancer & Stoichiometry | Balance equations exactly, then get moles, grams, limiting reagent and yield |
| DNA, RNA & Protein Lab | Analyse sequences: GC%, Tm, 6-frame translation, ORFs, restriction sites, protein mass |

**Study**

| Tool | Description |
| --- | --- |
| GPA Calculator | Calculate GPA / IPK using the Indonesian SKS credit system |
| Flashcards & Spaced Repetition | Make decks and study with SM-2 spaced repetition, quizzes and stats |
| Citation & BibTeX Manager | Add references from a DOI, ISBN, URL or arXiv ID and format them in APA, MLA, Chicago, IEEE and BibTeX. |
| Quiz Builder & Runner | Build quizzes, take them with scoring, export JSON or an offline HTML quiz. |
| Exam & Study Planner | Build a day-by-day study schedule from exam dates, free hours and weak subjects. |
| Mind Map Canvas | Draw, drag, colour and export mind maps with an outline editor; saved in your browser. |
| Typing Trainer | Practise typing in English or Indonesian with live WPM, accuracy and problem-key stats. |

**Simulation**

| Tool | Description |
| --- | --- |
| Cellular Automata & Game of Life | Life-like 2D rules, Brian's Brain and Wolfram 1D rules with RLE import/export. |
| Sun, Moon & Sky Calculator | Sunrise, sunset, twilight, sun path and moon phase for any place and date |
| Epidemic SIR/SEIR & Vaccination Lab | SIR, SEIR and SEIRD curves with vaccination, lockdowns and a spatial grid |
| Population Dynamics & Ecosystem Lab | Growth, predator-prey, competition and a grid ecosystem |
| Algorithm Visualizer | Step through sorting, searching and graph algorithms with pseudocode and counters. |

### Finance and Business

**Tax (Indonesia)**

| Tool | Description |
| --- | --- |
| Income Tax Calculator (PPh 21) | Calculate Indonesian income tax, BPJS Kesehatan, and BPJS Ketenagakerjaan from gross salary or take-home pay |
| VAT Calculator (PPN) | Calculate Indonesian VAT (PPN) on purchases, both inclusive and exclusive of tax |
| Withholding Tax Calculator | Gross to net or net to gross for PPh 23, 26 and 4(2) UMKM, with draft rates. |

**Loans and interest**

| Tool | Description |
| --- | --- |
| Loan Calculator | Fixed-rate loan monthly payment, total interest, and full amortization schedule |
| KPR Mortgage Calculator | Mortgage installments, interest and balance by month; fixed or floating rate, extra payments. |

**Business**

| Tool | Description |
| --- | --- |
| Bill Splitter | Add tip to a bill and split the total evenly between people |
| Invoice & Receipt Editor | Itemized invoices and receipts with tax, discount, PAID stamp, A4/Letter print. |
| Margin, Markup & Discount Calculator | Cost, price, markup, margin, discount and PPN, plus the price for a target margin. |
| Compound Interest & Savings Goal | Future value of savings with monthly deposits, and the monthly amount needed for a goal. |
| ROI, NPV, IRR & CAGR | NPV, IRR, CAGR and ROI from a list of cash flows, or from a start and end value. |
| Freelance Rate & Quote Builder | Hourly rate from target income and costs, plus a quote with line items, PPN and TXT export. |
| Break-Even & Unit Economics | Break-even units and revenue from fixed cost, price and variable cost per unit. |
| Budget & Cashflow Planner | Monthly budget by category and a 12-month cashflow projection. Nothing is stored. |
| Depreciation Schedule | Year-by-year depreciation with straight-line, declining, SYD and units methods. |

**Labour**

| Tool | Description |
| --- | --- |
| THR & Severance Calculator | THR, pesangon, years-of-service pay and rights money for a regular layoff (PP 35/2021, PP 36/2021). |

**Faith and zakat**

| Tool | Description |
| --- | --- |
| Zakat Maal & Profesi Calculator | Zakat on wealth (maal) and monthly income (profesi): nisab 85 g gold, rate 2.5%. |

### Legal and Compliance

**Deadlines**

| Tool | Description |
| --- | --- |
| Legal Deadline & Court-Day Calculator | Add days or months to a date, skipping weekends and listed public holidays. |

**Identity**

| Tool | Description |
| --- | --- |
| NIK & NPWP Validator | Checks NIK and NPWP format, and reads region, birth date and gender from NIK. |

**Stamps and fees**

| Tool | Description |
| --- | --- |
| e-Meterai Threshold Helper | Tells whether a civil document needs an e-Meterai stamp, and the fee, from its value. |

**Evidence**

| Tool | Description |
| --- | --- |
| Evidence Log & Hash Register | Hash files with SHA-256 on your device and log source, date and custodian. |
| Matter Chronology Builder | Sort dated facts with sources into a timeline, then export CSV or print it. |
| Exhibit Stamper & Index | Stamp P-1, P-2 labels on PDFs and build one bundle with an index page |

**Billing**

| Tool | Description |
| --- | --- |
| Billable Hours & Legal Invoice | Total time entries at an hourly rate, add PPN, export invoice lines. |

**Conflicts**

| Tool | Description |
| --- | --- |
| Conflict-of-Interest Name Check | Rank a name against your party list by spelling similarity to flag possible conflicts. |

**Citation**

| Tool | Description |
| --- | --- |
| Indonesian Statute Citation Formatter | Format Indonesian regulation citations with pasal, ayat and huruf, full and short. |

**Policies**

| Tool | Description |
| --- | --- |
| Privacy Policy & Terms Generator | Draft an Indonesian privacy policy and terms skeleton under UU PDP. Not legal advice. |

**Property**

| Tool | Description |
| --- | --- |
| Property Transfer Fee Estimator | Estimate BPHTB, seller PPh final and notary fee for a property sale. |

**Interest**

| Tool | Description |
| --- | --- |
| Late Payment Interest Calculator | Work out late-payment interest from due and paid dates, simple or compound, with working shown. |

**Inheritance**

| Tool | Description |
| --- | --- |
| Faraidh & Inheritance Calculator | Sunni inheritance shares for common heirs, with awl and radd and every step shown. |

**Agreements**

| Tool | Description |
| --- | --- |
| Fixed-term employment contract (PKWT) | Fixed-term contract for a defined job under Indonesian labour law, with wage, term and termination. |
| Permanent employment contract (PKWTT) | Open-ended employment contract with probation, wage and termination terms under Indonesian law. |
| Property lease agreement | Lease of a property for a fixed period with rent, deposit, renewal and default terms, as a draft. |
| Loan agreement (utang-piutang) | Simple private loan with repayment schedule, optional interest, collateral and default terms. |
| Sale and purchase agreement | Draft sale and purchase agreement for goods: price, delivery, warranty, default, disputes. |
| Non-disclosure agreement | Draft mutual or one-way NDA: confidential information, purpose, duration, return and remedies. |
| Master service agreement | Draft master service agreement: scope, fees, IP ownership, confidentiality, termination. |
| Service level agreement | Draft SLA with uptime and response targets as blanks, plus service credits. |

### Marketing and Content

**Social**

| Tool | Description |
| --- | --- |
| Content Calendar & Social Planner | Plan posts by day across platforms, export to ICS or CSV. Nothing is posted. |
| Social Caption Counter & Limits | Count characters and hashtags per platform, and see where the feed cuts the text. |
| Link Preview Simulator | See how a link title, description and image look as chat and social cards. |
| Hashtag Set Manager | Save named hashtag sets, validate, combine and copy them ready to post. |

**Landing and links**

| Tool | Description |
| --- | --- |
| Link-in-Bio Page Generator | Build one self-contained HTML page with your name, bio and link buttons. |

**SEO and search**

| Tool | Description |
| --- | --- |
| Headline Analyzer & SERP Preview | Measure title width in pixels, check description length and power words in EN and ID. |
| hreflang & Canonical Tag Builder | Build hreflang tags for HTML, headers and sitemaps, plus a canonical tag and lint. |
| Keyword Clusterer | Group a keyword list into topic clusters and guess the search intent of each. |

**Ads**

| Tool | Description |
| --- | --- |
| Ad Copy Limits & Variations | Check responsive search ad headlines and descriptions against limits, count slot orderings. |

**Campaign maths**

| Tool | Description |
| --- | --- |
| Marketing Metrics Calculator | CTR, CPC, CPM, CPA, ROAS, CAC, LTV, LTV:CAC and break-even ROAS, with formulas. |
| Promo Code & Voucher Batch | Generate a batch of unique random promo codes, with prefix, and export CSV. |
| Product Photo Studio | Centre a product photo on a plain background with padding and a ground shadow, batch to ZIP. |
| Influencer Engagement & Rate Calculator | Compare creators by engagement rate, cost per engagement, rate card and ROI. |
| Campaign Brief Builder | Fill a guided form and export a one-page campaign brief as PDF, Markdown or text. |

**Email**

| Tool | Description |
| --- | --- |
| Email Subject & Size Checker | Check subject length, spam-trigger words in EN and ID, and Gmail clipping size. |

**WhatsApp**

| Tool | Description |
| --- | --- |
| WhatsApp Broadcast Link Sheet | Paste contacts, get one wa.me link per person with your message filled in. You send each one. |
| WhatsApp Click-to-Chat Link & QR | Build a wa.me chat link with a prefilled message and a QR code as SVG. |

### Time and Productivity

**Timers**

| Tool | Description |
| --- | --- |
| Pomodoro | Pomodoro timer and stopwatch for focused work sessions |
| Timezone Converter | Convert times across timezones and view a live world clock |
| Session Timer | Multi-timer stopwatch for tracking billable hours across projects |
| Speech Timer | Estimate speaking time for scripts and presentations by word count and pace |
| Multi-Event Countdown | Count down to many dates at once, with yearly repeats and business days |

**Planning**

| Tool | Description |
| --- | --- |
| Date Calculator | Calculate days between dates and add/subtract business days |
| Meeting Cost | Calculate the real cost of a meeting based on attendees and salaries |
| Working Hours Calculator | Calculate total hours worked from start/end times with break deductions and overtime |
| Random Picker | Draw one or more random options from a list, fair and offline |
| Indonesian Holidays & Working Days | Indonesian public holidays and a working-day counter with ICS export. |
| Eisenhower Matrix | Sort tasks by importance and urgency into four quadrants, with drag or buttons |
| OKR Tracker | Track objectives, key results, check-ins, scores and confidence per quarter |
| Daily Time-Block Planner | Plan your day in draggable time blocks, spot overlaps, export ICS or PNG |
| Decision Matrix | Score options against weighted criteria and test if the winner survives weight changes |
| Shift Schedule Planner | Build a staff shift grid and check rest hours, long runs and coverage |

**Notes and tasks**

| Tool | Description |
| --- | --- |
| Scratchpad | Local notes and quick to-do list, persisted in browser storage |
| Task Tracker | Offline Kanban board : columns, cards, labels, checklists and due dates |

### Lifestyle and Indonesia

**Home and health**

| Tool | Description |
| --- | --- |
| HIIT Timer, Hydration & Pace | Interval workout timer, water tracker, and running pace math. |
| Nutrition Lab | BMR, TDEE, BMI, macro split, hydration, race splits, plus a macro-based grocery list. |
| Strength 1RM, Barbell Plates & Log | Estimate 1-rep max, load barbell plates per side, and log PR lifts. |
| 90m Sleep Cycle & Caffeine Curve | Plan wake and bed times on 90-minute cycles and plot caffeine decay. |
| V60 Coffee Ratio & Bakers Hydration | Scale pour-over bloom and pours by ratio, or compute sourdough hydration %. |
| Habit Streak Tracker | Daily habit check-ins with streak tracking and 12-week activity heatmaps. |
| Off-Grid Solar & Battery Sizer | Size PV wattage, MPPT current, inverter VA & battery bank from loads. |
| Appliance Electricity Cost & EV Charge Calc | Appliance kWh bills, CO2 footprint, and EV battery charge time and cost. |
| 3D Print Spool & Cost Lab | Spool tracker, filament job cost estimator, and volumetric flow meter. |
| DoF, Hyperfocal & ND Optics | Depth of field, hyperfocal distance, and ND stop long-exposure calculator. |
| Vehicle Fuel MPG / Wh/km & Service Log | Log fuel economy (MPG, L/100km, EV Wh/km) and get due service alerts. |
| Home Inventory, Serials & Warranty Tracker | Track home assets, serials, insurance totals & warranty expiries with CSV export. |
| Raised Bed Soil & Companion Planting Guide | Raised-bed soil volume and bags, square-foot crop counts, and companion checks. |
| Daily Journal & Log | Private mood-tagged daily reflection entries with instant Markdown export. |
| Recipe Scaler & Grocery Vault | Save recipes, scale kitchen fractions, and merge grocery lists. |
| Grade-1 Braille, 6-Dot Cell & NATO Phonetic | Encode and decode Grade-1 Braille with a 6-dot cell and NATO phonetics. |
| Pet Age, Daily Calories (RER/DER) & Safety | Dog and cat human age, daily kcal and kibble cups, plus chocolate toxicity estimate. |
| Tabletop RPG Dice Roller & Odds Sim | Roll NdX+M and keep-highest expressions, with probability histograms. |
| Tournament Knockout & Swiss Standings | Build elimination brackets, round-robin fixtures, and Swiss Buchholz standings. |
| Emergency Preparedness & CR80 Wallet PDF | Size household water and kcal supplies and print CR80 emergency wallet cards. |
| International Shoe, Clothing & Ring Converter | Convert US, UK, EU and cm shoe, top and ring sizes. Rough guide. |

**Travel**

| Tool | Description |
| --- | --- |
| Trip Packing | Packing checklists by trip and climate, gear weight planner, plug, voltage and emergency guide. |
| Schengen 90/180 Rolling & Passport Check | Check Schengen 90/180-day rolling windows across trips, plus passport validity. |
| Vehicle Plate Region Decoder | Read an Indonesian plate format and find the region of its area code |

**Faith and culture**

| Tool | Description |
| --- | --- |
| Prayer Times & Qibla | Five daily prayer times and qibla bearing for any place from its coordinates. |
| Hijri & Gregorian Converter | Convert Gregorian and Hijri (Islamic) dates with the tabular calendar. |
| Weton & Javanese Calendar | Javanese day name, pasaran and neptu for any date. |

## Tech stack

Next.js 16 (App Router, standalone output) · React 19 · TypeScript · Tailwind CSS 4 · Zustand · IndexedDB (`idb`) for local history/persistence · PWA via `@ducanh2912/next-pwa`.

## Getting started

Requirements: Node 20+, [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
pnpm build   # production build
pnpm start   # run the production build
pnpm lint    # eslint
```

## Docker

A multi-stage `Dockerfile` (standalone Next.js output) is included:

```bash
docker build -t gawe-app .
docker run -p 3000:3000 gawe-app
```

## Deploy to Railway

Click the button above, or manually:

1. Push/fork this repo to your own GitHub account.
2. On [Railway](https://railway.app), create a new project → **Deploy from GitHub repo**.
3. Railway detects the `Dockerfile` automatically — no build config needed.
4. No environment variables are required to run. Optionally set `NEXT_PUBLIC_UMAMI_WEBSITE_ID` (and `NEXT_PUBLIC_UMAMI_URL` if self-hosting) to enable Umami analytics — see [`.env.example`](./.env.example).

## Deploy to Vercel

Click the button above, or manually:

1. Push/fork this repo to your own GitHub account.
2. On [Vercel](https://vercel.com/new), import the repo — it's auto-detected as Next.js, no config needed (the `Dockerfile` is ignored; Vercel uses its own build pipeline).
3. No environment variables are required. Optionally set `NEXT_PUBLIC_UMAMI_WEBSITE_ID` (and `NEXT_PUBLIC_UMAMI_URL` if self-hosting) for Umami analytics — see [`.env.example`](./.env.example).

Note: the PWA service worker (`@ducanh2912/next-pwa`) and `sharp`-based image tools both work fine on Vercel's serverless runtime — no changes needed from the Railway/Docker setup.

## Contributing

Contributions welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md) for the dev setup, project conventions, and how to add a new tool.

## License

MIT — see [LICENSE](./LICENSE).

## Third-party notices

The whiteboard tool uses [tldraw](https://tldraw.dev), which ships under its own license (free tier requires a "Made with tldraw" watermark; a paid business license removes it). This is separate from this repo's MIT license and only applies to that dependency.

## AI-assisted development

Parts of this codebase were written with AI coding assistants (Claude). All AI-generated code is human-reviewed before merge; contributions using AI tools are welcome under the same review standard — see [CONTRIBUTING.md](./CONTRIBUTING.md#ai-assisted-contributions).
